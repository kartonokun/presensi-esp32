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

        $timezone = \App\Models\Setting::get('timezone', 'Asia/Jakarta');
        $todayStr = Carbon::today($timezone)->format('Y-m-d');
        $selectedDate = $request->input('date') ?: $todayStr;
        $force = $request->boolean('force') || $request->has('force');

        if (!$force) {
            $recentList = AiRecommendation::where('recommendation', 'not like', '⚠️%')
                ->orderBy('generated_at', 'desc')
                ->take(30)
                ->get();

            $matched = $recentList->first(function ($item) use ($selectedDate, $timezone) {
                $itemDate = $item->raw_data['date'] ?? $item->generated_at->timezone($timezone)->format('Y-m-d');
                return $itemDate === $selectedDate;
            });

            if ($matched && ($selectedDate !== $todayStr || $matched->generated_at->diffInMinutes(Carbon::now()) < 15)) {
                return response()->json([
                    'status'         => 'success',
                    'date'           => $selectedDate,
                    'recommendation' => $matched->recommendation,
                    'insights'       => $matched->raw_data['insights'] ?? [],
                    'generated_at'   => $matched->generated_at?->toIso8601String(),
                    'cached'         => true,
                ]);
            }
        }

        if ($force) {
            cache()->forget('ai_recommendation_data_' . $selectedDate);
            cache()->forget('ai_recommendation_data');
            cache()->forget('dashboard_stats_overall');
            cache()->forget('dashboard_stats_date_' . $selectedDate);
        }

        // Run AI analysis with 60s cache to prevent rapid refresh bombardment
        return response()->json(cache()->remember('ai_recommendation_data_' . $selectedDate, 60, function () use ($selectedDate, $timezone) {
            $todayStats = DashboardController::computeTodayStats($selectedDate);
            $totalStudents = $todayStats['total_students'];
            $presentToday = $todayStats['present_today'];
            $lateToday = $todayStats['late_today'];
            $excusedSickToday = $todayStats['excused_sick_today'];
            $notAttendedToday = $todayStats['not_attended_today'];
            $avgRate = $todayStats['attendance_rate'];

            $targetDate = Carbon::parse($selectedDate, $timezone);
            $targetEnd = $targetDate->copy()->endOfDay();
            $calendarService = app(\App\Services\SchoolCalendarService::class);
            $dateDetails = $calendarService->getCalendarEvents($targetDate);
            $isTodayHoliday = (bool) ($dateDetails['is_holiday'] ?? false);
            $holidayNames = collect($dateDetails['special_holidays'] ?? [])->pluck('name')->filter()->values()->all();
            if (empty($holidayNames) && !empty($dateDetails['weekly_holiday_name'])) {
                $holidayNames = [$dateDetails['weekly_holiday_name']];
            }
            $holidayName = $isTodayHoliday ? (implode(', ', $holidayNames) ?: 'Hari Libur') : null;

            // Compute per-student risk using consistent present statuses & deduplicated dates up to selectedDate
            $presentStatuses = ['present', 'late', 'early_leave', 'school_duty', 'remote_learning', 'policy_exempt'];
            $students = Student::limit(100)->get(['id', 'name', 'class_name']);
            $studentsAtRisk = [];

            foreach ($students as $student) {
                $atts = Attendance::where('student_id', $student->id)
                    ->where('type', 'in')
                    ->where('scanned_at', '<=', $targetEnd)
                    ->get(['status', 'scanned_at']);

                $byDate = [];
                foreach ($atts as $att) {
                    $d = Carbon::parse($att->scanned_at)->timezone($timezone)->format('Y-m-d');
                    $byDate[$d] = $att->status;
                }

                $totalDays = count($byDate);
                $presentDays = count(array_filter($byDate, fn ($st) => in_array($st, $presentStatuses, true)));
                $rate = $totalDays > 0 ? round(($presentDays / $totalDays) * 100, 1) : 100;
                $lateCount = count(array_filter($byDate, fn ($st) => $st === 'late'));

                if ($rate < 81 || $lateCount > 2) {
                    $studentsAtRisk[] = [
                        'name'            => $student->name,
                        'class_name'      => $student->class_name,
                        'attendance_rate' => $rate,
                        'late_count'      => $lateCount,
                    ];
                }
            }

            $payload = [
                'date'               => $selectedDate,
                'total_students'     => $totalStudents,
                'present_today'      => $presentToday,
                'late_today'         => $lateToday,
                'excused_sick_today' => $excusedSickToday,
                'not_attended_today' => $notAttendedToday,
                'is_today_holiday'   => $isTodayHoliday,
                'holiday_name'       => $holidayName,
                'attendance_rate'    => $avgRate,
                'students_at_risk'   => $studentsAtRisk,
            ];

            $recommendation = $this->generateRecommendationForPayload($payload);

            // Only persist valid AI recommendations (never cache error/disabled notices)
            if (!str_starts_with($recommendation, '⚠️')) {
                AiRecommendation::create([
                    'category'       => 'attendance_analysis',
                    'recommendation' => $recommendation,
                    'raw_data'       => [
                        'date'     => $selectedDate,
                        'payload'  => $payload,
                        'insights' => [
                            'low_attendance'  => count(array_filter($studentsAtRisk, fn($s) => $s['attendance_rate'] < 81)),
                            'frequently_late' => count(array_filter($studentsAtRisk, fn($s) => $s['late_count'] > 2)),
                            'needs_attention' => count($studentsAtRisk),
                        ],
                    ],
                    'generated_at'   => Carbon::now(),
                ]);
            }

            return [
                'status'         => 'success',
                'date'           => $selectedDate,
                'recommendation' => $recommendation,
                'insights' => [
                    'low_attendance' => count(array_filter($studentsAtRisk, fn($s) => $s['attendance_rate'] < 81)),
                    'frequently_late' => count(array_filter($studentsAtRisk, fn($s) => $s['late_count'] > 2)),
                    'needs_attention' => count($studentsAtRisk),
                ],
                'generated_at' => Carbon::now()->toIso8601String(),
                'cached' => false
            ];
        }));
    }

    private function generateRecommendationForPayload(array $payload)
    {
        return $this->geminiService->generateRecommendation($payload);
    }
}
