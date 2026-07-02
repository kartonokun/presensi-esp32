<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Student;
use App\Models\Device;
use App\Models\Attendance;
use Illuminate\Http\Request;
use Carbon\Carbon;

class DashboardController extends Controller
{
    public function stats()
    {
        $totalStudents = Student::count();
        $today = Carbon::today();
        
        $presentToday = Attendance::whereDate('scanned_at', $today)->where('type', 'in')->where('status', 'present')->count();
        $lateToday = Attendance::whereDate('scanned_at', $today)->where('type', 'in')->where('status', 'late')->count();
        
        $attendanceRate = 100;
        $totalScans = Attendance::where('type', 'in')->count();
        $totalPresents = Attendance::where('type', 'in')->where('status', 'present')->count();
        
        if ($totalScans > 0) {
            $attendanceRate = round(($totalPresents / $totalScans) * 100);
        }

        return response()->json([
            'total_students' => $totalStudents,
            'present_today' => $presentToday,
            'late_today' => $lateToday,
            'attendance_rate' => $attendanceRate,
        ]);
    }

    public function today()
    {
        $today = Carbon::today();
        $attendance = Attendance::with(['student', 'device'])
            ->whereDate('scanned_at', $today)
            ->orderBy('scanned_at', 'desc')
            ->paginate(50);

        return response()->json($attendance);
    }

    public function attendance(Request $request)
    {
        $query = Attendance::with(['student', 'device'])->orderBy('scanned_at', 'desc');

        if ($request->filled('date')) {
            $query->whereDate('scanned_at', $request->date);
        }

        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->whereHas('student', function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('nisn', 'like', "%{$search}%");
            });
        }

        return response()->json($query->paginate(50));
    }

    public function students(Request $request)
    {
        $query = Student::orderBy('name', 'asc');

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where('name', 'like', "%{$search}%")
                  ->orWhere('nisn', 'like', "%{$search}%")
                  ->orWhere('class_name', 'like', "%{$search}%");
        }

        return response()->json($query->paginate(50));
    }

    public function deleteStudent(int $id)
    {
        $student = Student::findOrFail($id);
        $student->delete();
        return response()->json(['status' => 'success']);
    }
}
