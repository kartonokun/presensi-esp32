<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Device;
use App\Models\Student;
use App\Models\Attendance;
use App\Events\AttendanceScanned;
use App\Jobs\SendAttendanceNotification;
use App\Services\FaceRecognitionService;
use Illuminate\Http\Request;
use Carbon\Carbon;

class AttendanceController extends Controller
{
    public function scan(Request $request)
    {
        $request->validate(['rfid_uid' => 'required|string']);
        
        $device = $request->attributes->get('device');
        
        // Caching for Polling (No WebSocket dependency)
        \Illuminate\Support\Facades\Cache::put("last_scanned_rfid_{$device->id}", $request->rfid_uid, 30);
        \Illuminate\Support\Facades\Cache::put('last_scanned_rfid', $request->rfid_uid, 30);
        
        // ... (rest of the logic)
        
        
        // Broadcast card scanned immediately for UUID auto-fill in Add Student modal
        try {
            broadcast(new \App\Events\UnregisteredCardScanned(
                $request->rfid_uid,
                $device->id,
                $device->name,
            ));
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::warning('Broadcasting UnregisteredCardScanned failed', ['error' => $e->getMessage()]);
        }
        
        $student = \App\Models\Student::where('rfid_uid', $request->rfid_uid)->first();
        
        if (!$student) {
            return response()->json(['status' => 'failed', 'message' => 'Kartu tidak terdaftar'], 404);
        }
        
        // Determine type (in/out) and status (present/late)
        $timezone = \App\Models\Setting::get('timezone', 'Asia/Jakarta');
        $now = Carbon::now($timezone);
        $today = Carbon::today($timezone);
        $timeIn = Carbon::createFromFormat('H:i', \App\Models\Setting::get('time_in', '07:00'), $timezone);
        $timeOut = Carbon::createFromFormat('H:i', \App\Models\Setting::get('time_out', '15:00'), $timezone);
        $lateTolerance = (int) \App\Models\Setting::get('late_tolerance', 15);

        // Determine if In or Out (default In)
        $type = $now->greaterThanOrEqualTo($timeOut) ? 'out' : 'in';

        // Log for debugging
        \Illuminate\Support\Facades\Log::info("Scan attempt", ['now' => $now->toTimeString(), 'type' => $type, 'timeOut' => $timeOut->toTimeString()]);

        // Determine Status (present/late) only for 'in'
        $status = 'present';
        if ($type === 'in' && $now->greaterThan($timeIn->copy()->addMinutes($lateTolerance))) {
            $status = 'late';
        }

        // **ANTI-DUPLIKASI: Cek apakah sudah absen hari ini dengan tipe yang sama**
        // Check for existing attendance today
        $existingAttendance = Attendance::where('student_id', $student->id)
            ->where('type', $type)
            ->whereDate('scanned_at', $today)
            ->first();

        if ($existingAttendance) {
            // Sudah absen dengan tipe yang sama hari ini
            $message = $type === 'in' ? 'Sudah absen pagi' : 'Sudah absen sore';
            return response()->json([
                'status' => 'duplicate',
                'message' => $message,
                'student' => $student->name,
                'type' => $type,
                'scanned_at' => $now->toTimeString()
            ], 200); // Return 200 agar ESP32 tidak error
        }

        // **CEK LOGIKA MASUK/PULANG**
        // Jika ada IN tapi belum jam pulang (13:00) → cegah
        if ($type === 'out') {
            $hasIN = Attendance::where('student_id', $student->id)
                ->where('type', 'in')
                ->whereDate('scanned_at', $today)
                ->exists();
            
            if (!$hasIN) {
                return response()->json([
                    'status' => 'warning',
                    'message' => 'Belum masuk hari ini',
                    'student' => $student->name,
                    'type' => $type,
                    'scanned_at' => $now->toTimeString()
                ], 200);
            }
        }

        // Handle optional photo upload from ESP32-CAM (Base64 or multipart/form-data)
        $photoPath = null;
        if ($request->hasFile('photo')) {
            $photoPath = $request->file('photo')->store('attendances', 'public');
        } elseif ($request->filled('photo_base64')) {
            $imageParts = explode(";base64,", $request->photo_base64);
            $imageTypeAux = explode("image/", $imageParts[0]);
            $imageType = $imageTypeAux[1] ?? 'jpg';
            $imageBase64 = base64_decode($imageParts[1] ?? $imageParts[0]);
            
            $fileName = 'attendances/' . uniqid() . '.' . $imageType;
            \Illuminate\Support\Facades\Storage::disk('public')->put($fileName, $imageBase64);
            $photoPath = $fileName;
        }

        $device->update(['last_seen_at' => now()]);

        // ── Face Recognition ───────────────────────────────────────────────────
        if ($photoPath) {
            $faceService = app(FaceRecognitionService::class);
            if ($faceService->shouldVerify($student->reference_photo_path)) {
                $faceResult = $faceService->compare($photoPath, $student->reference_photo_path);

                if (!$faceResult['match']) {
                    // Hapus foto yang sudah di-upload agar tidak memakan storage
                    \Illuminate\Support\Facades\Storage::disk('public')->delete($photoPath);

                    return response()->json([
                        'status'     => 'face_mismatch',
                        'message'    => 'Wajah tidak cocok dengan data siswa',
                        'student'    => $student->name,
                        'confidence' => $faceResult['confidence'],
                    ], 422);
                }

                if ($faceResult['error']) {
                    // Fallback: catat warning tapi tetap proses absensi
                    \Illuminate\Support\Facades\Log::warning('[FaceRecognition] Fallback aktif', [
                        'student' => $student->name,
                        'reason'  => $faceResult['error'],
                    ]);
                }
            }
        }
        // ──────────────────────────────────────────────────────────────────────

        $attendance = Attendance::create([
            'student_id' => $student->id,
            'device_id' => $device->id,
            'type' => $type,
            'status' => $status,
            'scanned_at' => $now, // $now sudah menggunakan $timezone dari perubahan sebelumnya
            'photo_path' => $photoPath,
        ]);

        $attendance->load('student'); // Ensure student relationship is loaded for broadcast

        // Broadcast to WebSocket clients (React dashboard & public display)
        try {
            broadcast(new AttendanceScanned($attendance))->toOthers();
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::warning('Broadcasting AttendanceScanned failed', ['error' => $e->getMessage()]);
        }

        // Queue notification to parents via WhatsApp & Telegram
        SendAttendanceNotification::dispatch($attendance);

        return response()->json([
            'status' => 'success',
            'message' => $type === 'in' ? 'Absen masuk berhasil' : 'Absen pulang berhasil',
            'student' => $student->name,
            'type' => $type,
            'scanned_at' => $now->toTimeString(),
            'photo_url' => $attendance->photo_url
        ], 200);
    }

    /**
     * Get latest attendances for the public display initial load
     */
    public function publicLatest(Request $request)
    {
        $query = Attendance::with('student')->orderBy('scanned_at', 'desc');
        
        if ($request->has('device_id') && $request->device_id) {
            $query->where('device_id', $request->device_id);
        }

        $attendances = $query->take(5)->get();
        return response()->json($attendances);
    }
            
    /**
     * Get latest scanned RFID UID for frontend polling.
     */
    /**
     * Get latest scanned RFID UID for frontend polling.
     */
    public function getLatestRfid(Request $request)
    {
        $deviceId = $request->query('device_id');
        $cacheKey = $deviceId ? "last_scanned_rfid_{$deviceId}" : "last_scanned_rfid";
        $rfidUid = \Illuminate\Support\Facades\Cache::get($cacheKey);

        // Filter: Hanya return jika kartu belum terdaftar sebagai siswa
        if ($rfidUid && \App\Models\Student::where('rfid_uid', $rfidUid)->exists()) {
            return response()->json(['rfid_uid' => null]);
        }
        
        return response()->json([
            'rfid_uid' => $rfidUid
        ]);
    }
}
