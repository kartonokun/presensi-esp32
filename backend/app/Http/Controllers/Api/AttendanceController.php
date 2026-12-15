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

        // ── Mode Enroll Wajah: simpan foto ke cache & jangan catat absen ─────
        if (\Illuminate\Support\Facades\Cache::get("enroll_capture_mode_{$device->id}")
            && ($request->hasFile('photo') || $request->filled('photo_base64'))) {
            $enrollTempPath = $this->storeIncomingPhoto($request, 'enroll_temp');
            if ($enrollTempPath) {
                \Illuminate\Support\Facades\Cache::put("last_cam_capture_{$device->id}", [
                    'path'        => $enrollTempPath,
                    'url'         => asset('storage/' . $enrollTempPath),
                    'captured_at' => now()->toIso8601String(),
                ], 120);
                \Illuminate\Support\Facades\Cache::forget("enroll_capture_mode_{$device->id}");
                return response()->json(['status' => 'enroll_success', 'message' => 'Foto enroll berhasil diambil']);
            }
        }

        // ── Cache RFID terbaru untuk polling dashboard ────────────────────────
        \Illuminate\Support\Facades\Cache::put("last_scanned_rfid_{$device->id}", $request->rfid_uid, 30);
        \Illuminate\Support\Facades\Cache::put('last_scanned_rfid', $request->rfid_uid, 30);

        // ── Broadcast unregistered-card event (auto-fill modal tambah siswa) ──
        try {
            broadcast(new \App\Events\UnregisteredCardScanned(
                $request->rfid_uid, $device->id, $device->name,
            ));
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::warning('Broadcast UnregisteredCardScanned gagal', ['error' => $e->getMessage()]);
        }

        // ── Cari siswa — satu query dengan kolom yang dibutuhkan saja ─────────
        // Gunakan select() agar tidak tarik kolom besar (reference_photos JSON)
        // di sini; nanti diload lagi jika perlu face recognition.
        $student = \App\Models\Student::where('rfid_uid', $request->rfid_uid)->first();

        // ── Mode Daftar Kartu dari Form Tambah/Edit Siswa ─────────────────────
        if (\Illuminate\Support\Facades\Cache::get("register_card_mode_{$device->id}")) {
            \Illuminate\Support\Facades\Cache::forget("register_card_mode_{$device->id}");
            if ($student) {
                return response()->json([
                    'status'   => 'card_exists',
                    'message'  => 'Kartu sudah terdaftar atas nama ' . $student->name,
                    'student'  => $student->name,
                    'rfid_uid' => $request->rfid_uid,
                ], 200);
            }
            return response()->json([
                'status'   => 'card_captured',
                'message'  => 'Kartu berhasil dibaca untuk pendaftaran',
                'rfid_uid' => $request->rfid_uid,
            ], 200);
        }

        if (!$student) {
            return response()->json(['status' => 'failed', 'message' => 'Kartu tidak terdaftar'], 404);
        }

        // ── Ambil semua settings sekali pakai Cache::many() (1 round trip) ───
        $settings = \Illuminate\Support\Facades\Cache::remember('app_settings_scan', 60, function () {
            $rows = \App\Models\Setting::whereIn('key', [
                'timezone', 'time_in', 'time_out', 'late_tolerance',
            ])->pluck('value', 'key');
            return [
                'timezone'       => $rows->get('timezone', 'Asia/Jakarta'),
                'time_in'        => $rows->get('time_in', '07:00'),
                'time_out'       => $rows->get('time_out', '15:00'),
                'late_tolerance' => (int) $rows->get('late_tolerance', 15),
            ];
        });

        $timezone      = $settings['timezone'];
        $now           = Carbon::now($timezone);
        $today         = Carbon::today($timezone);
        $timeInStr     = substr(trim((string) $settings['time_in']), 0, 5) ?: '07:00';
        $timeOutStr    = substr(trim((string) $settings['time_out']), 0, 5) ?: '15:00';
        $timeIn        = Carbon::createFromFormat('H:i', $timeInStr, $timezone);
        $timeOut       = Carbon::createFromFormat('H:i', $timeOutStr, $timezone);
        $lateTolerance = $settings['late_tolerance'];

        // ── Tentukan tipe (in/out) ────────────────────────────────────────────
        $type = $now->greaterThanOrEqualTo($timeOut) ? 'out' : 'in';

        // ── Tentukan status (present/late) ────────────────────────────────────
        $status = 'present';
        if ($type === 'in' && $now->greaterThan($timeIn->copy()->addMinutes($lateTolerance))) {
            $status = 'late';
        }

        // ── Anti-duplikasi & cek logika masuk/pulang — 1 query saja ──────────
        // Ambil absensi hari ini untuk siswa ini (maks 2 baris: in + out)
        $todayAttendances = Attendance::where('student_id', $student->id)
            ->whereDate('scanned_at', $today)
            ->get(['id', 'type', 'status', 'source']);

        $existingSameType = $todayAttendances->where('type', $type)->first();
        $upgradingAutoAbsent = ($type === 'in' && $existingSameType && $existingSameType->status === 'absent');

        if ($existingSameType && !$upgradingAutoAbsent) {
            return response()->json([
                'status'     => 'duplicate',
                'message'    => $type === 'in' ? 'Sudah presensi pagi' : 'Sudah presensi sore',
                'student'    => $student->name,
                'type'       => $type,
                'scanned_at' => $now->toTimeString(),
            ]);
        }

        $hasValidCheckIn = $todayAttendances->where('type', 'in')->where('status', '!=', 'absent')->isNotEmpty();
        if ($type === 'out' && !$hasValidCheckIn) {
            return response()->json([
                'status'     => 'warning',
                'message'    => 'Belum presensi',
                'student'    => $student->name,
                'type'       => $type,
                'scanned_at' => $now->toTimeString(),
            ]);
        }

        // ── Simpan foto hanya jika perangkat adalah ESP32-CAM ─────────────────
        $photoPath = $device->type === 'esp32_cam'
            ? $this->storeIncomingPhoto($request, 'attendances')
            : null;

        // Update last_seen_at device tanpa reload seluruh model
        $device->timestamps = false;
        $device->last_seen_at = now();
        $device->save();

        // ── Face Recognition (hanya jika diaktifkan & ada foto & ada referensi) ─
        if ($photoPath) {
            $faceService = app(FaceRecognitionService::class);
            $refPhotos   = $student->getReferencePhotosList();

            if ($faceService->shouldVerifyAny($refPhotos)) {
                $faceResult = $faceService->compareAgainstSamples($photoPath, $refPhotos);

                if (!$faceResult['match']) {
                    \Illuminate\Support\Facades\Storage::disk('public')->delete($photoPath);
                    return response()->json([
                        'status'     => 'face_mismatch',
                        'message'    => 'Wajah tidak cocok dengan data siswa',
                        'student'    => $student->name,
                        'confidence' => $faceResult['confidence'],
                    ], 422);
                }

                if ($faceResult['error']) {
                    \Illuminate\Support\Facades\Log::warning('[FaceRecognition] Fallback aktif', [
                        'student' => $student->name,
                        'reason'  => $faceResult['error'],
                    ]);
                }
            }
        }

        // ── Catat absensi ─────────────────────────────────────────────────────
        if ($upgradingAutoAbsent) {
            $existingSameType->update([
                'device_id'    => $device->id,
                'status'       => $status,
                'source'       => 'iot',
                'officer_name' => null,
                'notes'        => null,
                'scanned_at'   => $now,
                'photo_path'   => $photoPath,
            ]);
            $attendance = $existingSameType->fresh();
        } else {
            $attendance = Attendance::create([
                'student_id' => $student->id,
                'device_id'  => $device->id,
                'type'       => $type,
                'status'     => $status,
                'source'     => 'iot',
                'scanned_at' => $now,
                'photo_path' => $photoPath,
            ]);
        }

        // Sudah punya $student & $device di memori — set relasi manual agar tidak query ulang
        $attendance->setRelation('student', $student);
        $attendance->setRelation('device', $device);

        // Invalidate dashboard & live feed caches immediately
        \Illuminate\Support\Facades\Cache::forget('attendance_today_' . $now->format('Y-m-d'));
        \Illuminate\Support\Facades\Cache::forget('dashboard_stats_overall');
        \Illuminate\Support\Facades\Cache::increment('attendance_cache_version');

        // ── Broadcast ke dashboard ────────────────────────────────────────────
        try {
            broadcast(new AttendanceScanned($attendance))->toOthers();
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::warning('Broadcast AttendanceScanned gagal', ['error' => $e->getMessage()]);
        }

        // ── Kirim notifikasi WA/Telegram ke orang tua setelah respon HTTP dikirim ─
        SendAttendanceNotification::dispatchAfterResponse($attendance);

        return response()->json([
            'status'     => 'success',
            'message'    => $type === 'in' ? 'Presensi masuk berhasil' : 'Presensi pulang berhasil',
            'student'    => $student->name,
            'type'       => $type,
            'scanned_at' => $now->toTimeString(),
            'photo_url'  => $attendance->photo_url,
        ]);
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

    private function storeIncomingPhoto(Request $request, string $directory): ?string
    {
        if ($request->hasFile('photo')) {
            return $request->file('photo')->store($directory, 'public');
        }

        if ($request->filled('photo_base64')) {
            $imageParts   = explode(';base64,', $request->photo_base64);
            $imageTypeAux = explode('image/', $imageParts[0]);
            $imageType    = $imageTypeAux[1] ?? 'jpg';
            $imageBase64  = base64_decode($imageParts[1] ?? $imageParts[0]);
            $fileName     = $directory . '/' . uniqid() . '.' . $imageType;
            \Illuminate\Support\Facades\Storage::disk('public')->put($fileName, $imageBase64);
            return $fileName;
        }

        return null;
    }
}
