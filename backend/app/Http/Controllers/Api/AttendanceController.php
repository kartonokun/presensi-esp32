<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Device;
use App\Models\Student;
use App\Models\Attendance;
use Illuminate\Http\Request;
use Carbon\Carbon;

class AttendanceController extends Controller
{
    public function scan(Request $request)
    {
        $request->validate(['rfid_uid' => 'required|string']);
        
        $token = $request->header('X-Device-Token');
        $device = Device::where('device_token', $token)->first();
        
        $student = Student::where('rfid_uid', $request->rfid_uid)->first();
        
        if (!$student) {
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

        $attendance = Attendance::create([
            'student_id' => $student->id,
            'device_id' => $device->id,
            'type' => $type,
            'status' => $status,
            'scanned_at' => $now,
        ]);

        return response()->json([
            'status' => 'success',
            'student' => $student->name,
            'type' => $type,
            'scanned_at' => $now->toTimeString()
        ], 200);
    }
}
