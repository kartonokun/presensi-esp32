<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Device;
use App\Models\Student;
use App\Models\Attendance;
use App\Events\AttendanceScanned;
use App\Jobs\SendAttendanceNotification;
use Illuminate\Http\Request;
use Carbon\Carbon;

class AttendanceController extends Controller
{
    public function scan(Request $request)
    {
        $request->validate(['rfid_uid' => 'required|string']);

        // Device already resolved and validated by VerifyDeviceToken middleware — no extra DB query needed
        $device = $request->attributes->get('device');
        
        $student = Student::where('rfid_uid', $request->rfid_uid)->first();
        
        if (!$student) {
            broadcast(new \App\Events\UnregisteredCardScanned(
                $request->rfid_uid,
                $device->id,
                $device->name,
            ))->toOthers();
            return response()->json(['status' => 'failed', 'message' => 'Kartu tidak terdaftar'], 404);
        }
        
        // Determine type (in/out) and status (present/late)
        $now = Carbon::now();
        $type = 'in';
        $status = 'present';
        
        if ($now->hour >= 13) {
            $type = 'out';
        } else if ($now->hour >= 7) {
            $status = 'late';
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

        $attendance = Attendance::create([
            'student_id' => $student->id,
            'device_id' => $device->id,
            'type' => $type,
            'status' => $status,
            'scanned_at' => $now,
            'photo_path' => $photoPath,
        ]);

        $attendance->load('student'); // Ensure student relationship is loaded for broadcast

        // Broadcast to WebSocket clients (React dashboard & public display)
        broadcast(new AttendanceScanned($attendance))->toOthers();

        // Queue notification to parents via WhatsApp & Telegram
        SendAttendanceNotification::dispatch($attendance);

        return response()->json([
            'status' => 'success',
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
}
