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
        if (\App\Models\Setting::get('ai_enabled', '0') !== '1') {
            return response()->json([
                'status'         => 'disabled',
                'recommendation' => 'Analisis AI sedang dinonaktifkan. Aktifkan di menu Pengaturan > Umum.',
                'insights'       => [
                    'low_attendance'  => 0,
                    'frequently_late' => 0,
                    'needs_attention' => 0,
                ],
                'cached' => false,
            ]);
        }

        // Try to get cached valid recommendation created in the last 15 minutes
        $latest = AiRecommendation::where('recommendation', 'not like', '⚠️%')
            ->orderBy('generated_at', 'desc')
            ->first();

        if ($latest && $latest->generated_at->diffInMinutes(Carbon::now()) < 15 && !$request->has('force')) {
            return response()->json([
                'status'         => 'success',
                'recommendation' => $latest->recommendation,
                'insights'       => $latest->raw_data['insights'] ?? [],
                'cached'         => true,
            ]);
        }

        // Run AI analysis with 60s cache to prevent rapid refresh bombardment
        return response()->json(cache()->remember('ai_recommendation_data', 60, function () use ($request) {
            $totalStudents = Student::count();
            $timezone = \App\Models\Setting::get('timezone', 'Asia/Jakarta');
            $today = Carbon::today($timezone);
            $calendarService = app(\App\Services\SchoolCalendarService::class);
            $isTodayHoliday = $calendarService->isSchoolHoliday($today);
            
            $presentToday = Attendance::whereDate('scanned_at', $today)->where('status', 'present')->count();
            $lateToday = Attendance::whereDate('scanned_at', $today)->where('status', 'late')->count();
            $totalToday = Attendance::whereDate('scanned_at', $today)->count();
            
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
                'total_today' => $totalToday,
                'attendance_rate' => $avgRate,
                'students_at_risk' => $studentsAtRisk
            ];

            $recommendation = $this->generateRecommendationForPayload($payload);

            // Only persist valid AI recommendations (never cache error/disabled notices)
            if (!str_starts_with($recommendation, '⚠️')) {
                AiRecommendation::create([
                    'category'       => 'attendance_analysis',
                    'recommendation' => $recommendation,
                    'raw_data'       => [
                        'payload'  => $payload,
                        'insights' => [
                            'low_attendance'  => count(array_filter($studentsAtRisk, fn($s) => $s['attendance_rate'] < 85)),
                            'frequently_late' => count(array_filter($studentsAtRisk, fn($s) => $s['late_count'] > 2)),
                            'needs_attention' => count($studentsAtRisk),
                        ],
                    ],
                    'generated_at'   => Carbon::now(),
                ]);
            }

            return [
                'status'         => 'success',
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
