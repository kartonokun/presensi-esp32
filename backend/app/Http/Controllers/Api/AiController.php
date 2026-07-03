<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Student;
use App\Models\Attendance;
use App\Models\AiRecommendation;
use App\Services\GeminiService;
use Illuminate\Http\Request;
use Carbon\Carbon;

class AiController extends Controller
{
    public function __construct(protected GeminiService $geminiService) {}

    public function getRecommendation(Request $request)
    {
        // Try to get cached recommendation created in the last 15 minutes
        $latest = AiRecommendation::orderBy('generated_at', 'desc')->first();
        
        if ($latest && $latest->generated_at->diffInMinutes(Carbon::now()) < 15 && !$request->has('force')) {
            return response()->json([
                'status' => 'success',
                'recommendation' => $latest->recommendation,
                'insights' => $latest->raw_data['insights'] ?? [],
                'cached' => true
            ]);
        }

        // Cache for 1 hour to prevent heavy recalculations
        return response()->json(cache()->remember('ai_recommendation_data', 3600, function () {
            $totalStudents = Student::count();
            $today = Carbon::today();
            
            $presentToday = Attendance::whereDate('scanned_at', $today)->where('status', 'present')->count();
            $lateToday = Attendance::whereDate('scanned_at', $today)->where('status', 'late')->count();
            
            // Limit processing to last 100 students if too many to prevent hang
            $students = Student::limit(100)->get();
            $studentsAtRisk = [];
            
            foreach ($students as $student) {
                $totalDays = Attendance::where('student_id', $student->id)->where('type', 'in')->count();
                $presentDays = Attendance::where('student_id', $student->id)->where('type', 'in')->where('status', 'present')->count();
                
                $rate = $totalDays > 0 ? round(($presentDays / $totalDays) * 100) : 100;
                $lateCount = Attendance::where('student_id', $student->id)->where('status', 'late')->count();
                
                if ($rate < 85 || $lateCount > 2) {
                    $studentsAtRisk[] = [
                        'name' => $student->name,
                        'class_name' => $student->class_name,
                        'attendance_rate' => $rate,
                        'late_count' => $lateCount
                    ];
                }
            }

            $avgRate = 95;
            if ($totalStudents > 0) {
                $totalScans = Attendance::where('type', 'in')->count();
                $totalPresents = Attendance::where('type', 'in')->where('status', 'present')->count();
                if ($totalScans > 0) {
                    $avgRate = round(($totalPresents / $totalScans) * 100);
                }
            }
            $payload = [
                'total_students' => $totalStudents,
                'present_today' => $presentToday,
                'late_today' => $lateToday,
                'attendance_rate' => $avgRate,
                'students_at_risk' => $studentsAtRisk
            ];

            $recommendation = $this->generateRecommendationForPayload($payload);

            // Save recommendation to database
            AiRecommendation::create([
                'category' => 'attendance_analysis',
                'recommendation' => $recommendation,
                'raw_data' => [
                    'payload' => $payload,
                    'insights' => [
                        'low_attendance' => count(array_filter($studentsAtRisk, fn($s) => $s['attendance_rate'] < 85)),
                        'frequently_late' => count(array_filter($studentsAtRisk, fn($s) => $s['late_count'] > 2)),
                        'needs_attention' => count($studentsAtRisk),
                    ]
                ],
                'generated_at' => Carbon::now(),
            ]);

            return [
                'recommendation' => $recommendation,
                'insights' => [
                    'low_attendance' => count(array_filter($studentsAtRisk, fn($s) => $s['attendance_rate'] < 85)),
                    'frequently_late' => count(array_filter($studentsAtRisk, fn($s) => $s['late_count'] > 2)),
                    'needs_attention' => count($studentsAtRisk),
                ],
                'cached' => false
            ];
        }));
    }

    private function generateRecommendationForPayload(array $payload)
    {
        return $this->geminiService->generateRecommendation($payload);
    }
}
