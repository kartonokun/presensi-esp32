<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\AttendanceFollowUp;
use App\Models\Holiday;
use App\Models\Setting;
use App\Models\Student;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;

class AttendanceEvaluationService
{
    public const DEFAULT_QUARTERS = [
        1 => ['label' => 'Triwulan I (Jul - Sep)', 'months' => [7, 8, 9]],
        2 => ['label' => 'Triwulan II (Okt - Des)', 'months' => [10, 11, 12]],
        3 => ['label' => 'Triwulan III (Jan - Mar)', 'months' => [1, 2, 3]],
        4 => ['label' => 'Triwulan IV (Apr - Jun)', 'months' => [4, 5, 6]],
    ];

    public const MONTH_NAMES = [
        1 => 'Januari', 2 => 'Februari', 3 => 'Maret', 4 => 'April',
        5 => 'Mei', 6 => 'Juni', 7 => 'Juli', 8 => 'Agustus',
        9 => 'September', 10 => 'Oktober', 11 => 'November', 12 => 'Desember',
    ];

    public function getConfig(): array
    {
        $quartersRaw = Setting::get('eval_quarters_config');
        $quarters = $quartersRaw ? json_decode($quartersRaw, true) : null;
        if (!is_array($quarters) || count($quarters) !== 4) {
            $quarters = self::DEFAULT_QUARTERS;
        }

        return [
            'thresholds' => [
                'sangat_baik' => (float) Setting::get('eval_threshold_sangat_baik', '90'),
                'baik'        => (float) Setting::get('eval_threshold_baik', '81'),
                'cukup'       => (float) Setting::get('eval_threshold_cukup', '75'),
            ],
            'formula' => [
                'sick_rule'        => Setting::get('eval_sick_rule', 'absent_in_denominator'),
                'excused_rule'     => Setting::get('eval_excused_rule', 'absent_in_denominator'),
                'school_duty_rule' => Setting::get('eval_school_duty_rule', 'count_as_present'),
                'pjj_rule'         => Setting::get('eval_pjj_rule', 'count_as_present'),
                'active_days'      => Setting::get('eval_active_days', 'mon_fri'),
            ],
            'quarters'       => $quarters,
            'academic_years' => $this->getAcademicYears(),
        ];
    }

    public function getAcademicYears(): array
    {
        $cur = $this->currentAcademicYear();
        [$curStart] = explode('/', $cur);
        $curStartInt = (int) $curStart;
        $defaults = [
            ($curStartInt - 1) . '/' . $curStartInt,
            $cur,
            ($curStartInt + 1) . '/' . ($curStartInt + 2),
        ];

        $savedRaw = Setting::get('eval_academic_years');
        $saved = $savedRaw ? json_decode($savedRaw, true) : [];
        if (!is_array($saved)) {
            $saved = [];
        }

        $merged = array_values(array_unique(array_merge($defaults, array_filter($saved, fn ($y) => is_string($y) && preg_match('/^\d{4}\/\d{4}$/', $y)))));
        sort($merged);
        return $merged;
    }

    public function currentAcademicYear(): string
    {
        $tz = Setting::get('timezone', 'Asia/Jakarta');
        $now = Carbon::now($tz);
        $startYear = $now->month >= 7 ? $now->year : $now->year - 1;
        return "{$startYear}/" . ($startYear + 1);
    }

    public function parseAcademicYear(?string $academicYear): array
    {
        if ($academicYear && preg_match('/^(\d{4})\/(\d{4})$/', trim($academicYear), $m)) {
            return [(int) $m[1], (int) $m[2]];
        }
        $default = $this->currentAcademicYear();
        [$y1, $y2] = explode('/', $default);
        return [(int) $y1, (int) $y2];
    }

    public function resolvePeriodRange(array $params, array $config): array
    {
        $tz = Setting::get('timezone', 'Asia/Jakarta');
        $periodType = $params['period_type'] ?? 'monthly';
        [$startYear, $endYear] = $this->parseAcademicYear($params['academic_year'] ?? null);
        $academicYear = "{$startYear}/{$endYear}";

        if ($periodType === 'monthly') {
            $month = (int) ($params['month'] ?? Carbon::now($tz)->month);
            $month = max(1, min(12, $month));
            $year = $month >= 7 ? $startYear : $endYear;
            $start = Carbon::create($year, $month, 1, 0, 0, 0, $tz)->startOfMonth();
            $end = $start->copy()->endOfMonth();
            $label = (self::MONTH_NAMES[$month] ?? $month) . " {$year}";
            $months = [['year' => $year, 'month' => $month, 'label' => self::MONTH_NAMES[$month]]];
        } elseif ($periodType === 'quarterly') {
            $curMonth = Carbon::now($tz)->month;
            $defaultQuarter = $curMonth >= 7 && $curMonth <= 9 ? 1 : ($curMonth >= 10 ? 2 : ($curMonth <= 3 ? 3 : 4));
            $quarter = (int) ($params['quarter'] ?? $defaultQuarter);
            $quarter = max(1, min(4, $quarter));
            $qCfg = $config['quarters'][$quarter] ?? self::DEFAULT_QUARTERS[$quarter];
            $qMonths = array_values(array_map('intval', $qCfg['months'] ?? [7, 8, 9]));
            $months = [];
            foreach ($qMonths as $m) {
                $y = $m >= 7 ? $startYear : $endYear;
                $months[] = ['year' => $y, 'month' => $m, 'label' => self::MONTH_NAMES[$m] ?? (string) $m];
            }
            $first = $months[0];
            $last = $months[count($months) - 1];
            $start = Carbon::create($first['year'], $first['month'], 1, 0, 0, 0, $tz)->startOfMonth();
            $end = Carbon::create($last['year'], $last['month'], 1, 0, 0, 0, $tz)->endOfMonth();
            $label = ($qCfg['label'] ?? "Triwulan {$quarter}") . " ({$academicYear})";
        } elseif ($periodType === 'semester') {
            $semester = strtolower((string) ($params['semester'] ?? 'ganjil')) === 'genap' ? 'genap' : 'ganjil';
            if ($semester === 'ganjil') {
                $start = Carbon::create($startYear, 7, 1, 0, 0, 0, $tz)->startOfMonth();
                $end = Carbon::create($startYear, 12, 31, 23, 59, 59, $tz)->endOfMonth();
                $mList = [7, 8, 9, 10, 11, 12];
                $y = $startYear;
                $label = "Semester Ganjil ({$academicYear})";
            } else {
                $start = Carbon::create($endYear, 1, 1, 0, 0, 0, $tz)->startOfMonth();
                $end = Carbon::create($endYear, 6, 30, 23, 59, 59, $tz)->endOfMonth();
                $mList = [1, 2, 3, 4, 5, 6];
                $y = $endYear;
                $label = "Semester Genap ({$academicYear})";
            }
            $months = array_map(fn ($m) => ['year' => $y, 'month' => $m, 'label' => self::MONTH_NAMES[$m]], $mList);
        } else {
            $periodType = 'yearly';
            $start = Carbon::create($startYear, 7, 1, 0, 0, 0, $tz)->startOfMonth();
            $end = Carbon::create($endYear, 6, 30, 23, 59, 59, $tz)->endOfMonth();
            $label = "Tahun Ajaran {$academicYear}";
            $months = [];
            foreach ([7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6] as $m) {
                $y = $m >= 7 ? $startYear : $endYear;
                $months[] = ['year' => $y, 'month' => $m, 'label' => self::MONTH_NAMES[$m]];
            }
        }

        return [
            'period_type'   => $periodType,
            'academic_year' => $academicYear,
            'start_year'    => $startYear,
            'end_year'      => $endYear,
            'start'         => $start,
            'end'           => $end,
            'label'         => $label,
            'months'        => $months,
        ];
    }

    public function classifyRate(float $rate, array $thresholds): array
    {
        $tSangatBaik = $thresholds['sangat_baik'];
        $tBaik = $thresholds['baik'];
        $tCukup = $thresholds['cukup'];

        if ($rate >= $tSangatBaik) {
            return [
                'category'       => 'Sangat Baik',
                'recommendation' => 'Apresiasi dan mempertahankan kedisiplinan',
                'color'          => 'emerald',
            ];
        }
        if ($rate >= $tBaik) {
            return [
                'category'       => 'Baik',
                'recommendation' => 'Monitoring wali kelas',
                'color'          => 'blue',
            ];
        }
        if ($rate >= $tCukup) {
            return [
                'category'       => 'Perlu Perhatian',
                'recommendation' => 'Pemantauan dan komunikasi dengan orang tua',
                'color'          => 'amber',
            ];
        }

        return [
            'category'       => 'Perlu Pembinaan',
            'recommendation' => 'Pemanggilan Orang Tua dan Pembinaan BK',
            'color'          => 'rose',
        ];
    }

    public function applyStudentScope(Builder $query, ?User $user, array $params): Builder
    {
        if ($user && $user->isWaliKelas() && $user->assigned_class) {
            $query->whereRaw('TRIM(UPPER(class_name)) = ?', [mb_strtoupper(trim($user->assigned_class))]);
        } else {
            if (!empty($params['grade']) && $params['grade'] !== 'all') {
                $grade = strtoupper(trim((string) $params['grade']));
                if ($grade === 'LULUS') {
                    $query->whereRaw('UPPER(class_name) = ?', ['LULUS']);
                } elseif (in_array($grade, ['X', 'XI', 'XII'], true)) {
                    $query->where(function ($q) use ($grade) {
                        $q->whereRaw('UPPER(class_name) = ?', [$grade])
                          ->orWhereRaw('UPPER(class_name) LIKE ?', ["{$grade}-%"])
                          ->orWhereRaw('UPPER(class_name) LIKE ?', ["{$grade} %"])
                          ->orWhereRaw('UPPER(class_name) LIKE ?', ["{$grade}/%"]);
                    });
                }
            }
            if (!empty($params['class_name']) && $params['class_name'] !== 'all') {
                $query->whereRaw('TRIM(UPPER(class_name)) = ?', [mb_strtoupper(trim((string) $params['class_name']))]);
            }
        }

        if (!empty($params['search'])) {
            $search = trim((string) $params['search']);
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('nisn', 'like', "%{$search}%")
                  ->orWhere('class_name', 'like', "%{$search}%");
            });
        }

        return $query;
    }

    public function evaluate(User $user, array $params): array
    {
        $config = $this->getConfig();
        $period = $this->resolvePeriodRange($params, $config);
        $tz = Setting::get('timezone', 'Asia/Jakarta');
        $todayEnd = Carbon::today($tz)->endOfDay();

        $studentsQuery = Student::query();
        $this->applyStudentScope($studentsQuery, $user, $params);
        $students = $studentsQuery->orderBy('class_name')->orderBy('name')->get(['id', 'name', 'nisn', 'class_name']);

        // Available classes (respecting Wali Kelas RBAC)
        $classesQuery = Student::query()->whereNotNull('class_name')->whereRaw("TRIM(class_name) != ''");
        if ($user->isWaliKelas() && $user->assigned_class) {
            $classesQuery->whereRaw('TRIM(UPPER(class_name)) = ?', [mb_strtoupper(trim($user->assigned_class))]);
        }
        $availableClasses = $classesQuery->selectRaw('TRIM(class_name) as class_name')->distinct()->orderBy('class_name')->pluck('class_name')->values()->all();

        $studentIds = $students->pluck('id')->all();
        $calendarService = app(SchoolCalendarService::class);
        $rangeEnd = $period['end']->copy()->min($todayEnd);
        $rangeSummary = $calendarService->getRangeDaySummary($period['start'], $rangeEnd);
        $holidayDates = $rangeSummary['holiday_dates'];

        // Build active elapsed dates (excluding weekly & special holidays, and not counting future dates)
        $activeDates = [];
        $cursor = $period['start']->copy()->startOfDay();
        while ($cursor->lte($period['end']) && $cursor->lte($todayEnd)) {
            $dateStr = $cursor->format('Y-m-d');
            if (!isset($holidayDates[$dateStr])) {
                $activeDates[] = $dateStr;
            }
            $cursor->addDay();
        }

        // Load attendance records once for all filtered students in period
        $byStudentDate = [];
        $earlyLeaveMap = [];
        if (!empty($studentIds) && !empty($activeDates)) {
            $attendances = Attendance::whereIn('student_id', $studentIds)
                ->whereBetween('scanned_at', [$period['start']->copy()->startOfDay(), $period['end']->copy()->endOfDay()])
                ->whereIn('type', ['in', 'out'])
                ->get(['student_id', 'type', 'status', 'scanned_at']);

            foreach ($attendances as $att) {
                $d = Carbon::parse($att->scanned_at)->timezone($tz)->format('Y-m-d');
                if ($att->type === 'out' && $att->status === 'early_leave') {
                    $earlyLeaveMap[$att->student_id][$d] = true;
                }
                if ($att->type === 'in' || !isset($byStudentDate[$att->student_id][$d])) {
                    $byStudentDate[$att->student_id][$d] = $att->status;
                }
            }
        }

        $followUpCounts = !empty($studentIds)
            ? AttendanceFollowUp::whereIn('student_id', $studentIds)
                ->selectRaw('student_id, COUNT(*) as cnt')
                ->groupBy('student_id')
                ->pluck('cnt', 'student_id')
                ->all()
            : [];

        $records = [];
        $classStats = [];
        $dailyTrendCounts = [];
        $monthlyTrendCounts = [];

        foreach ($students as $student) {
            $row = $this->calculateStudentMetrics(
                $student,
                $activeDates,
                $byStudentDate[$student->id] ?? [],
                $earlyLeaveMap[$student->id] ?? [],
                $config,
                (int) ($followUpCounts[$student->id] ?? 0),
                $dailyTrendCounts,
                $monthlyTrendCounts
            );
            $records[] = $row;

            $cls = $student->class_name ?: 'Tanpa Kelas';
            if (!isset($classStats[$cls])) {
                $classStats[$cls] = ['class_name' => $cls, 'sum_rate' => 0, 'count' => 0];
            }
            $classStats[$cls]['sum_rate'] += $row['attendance_rate'];
            $classStats[$cls]['count']++;
        }

        // Category filter (applied after computing rates)
        if (!empty($params['category']) && $params['category'] !== 'all') {
            $catFilter = strtolower(trim((string) $params['category']));
            $records = array_values(array_filter($records, fn ($r) => strtolower($r['category']) === $catFilter));
        }

        // Summary stats from evaluated records
        $totalStudents = count($records);
        $avgRate = $totalStudents > 0
            ? round(array_sum(array_column($records, 'attendance_rate')) / $totalStudents, 1)
            : 0.0;

        $categoryCounts = [
            'Sangat Baik'     => 0,
            'Baik'            => 0,
            'Perlu Perhatian' => 0,
            'Perlu Pembinaan' => 0,
        ];
        foreach ($records as $r) {
            if (isset($categoryCounts[$r['category']])) {
                $categoryCounts[$r['category']]++;
            }
        }

        // Sorting
        $sort = $params['sort'] ?? 'rate_desc';
        usort($records, function ($a, $b) use ($sort) {
            return match ($sort) {
                'rate_asc'  => $a['attendance_rate'] <=> $b['attendance_rate'],
                'rate_desc' => $b['attendance_rate'] <=> $a['attendance_rate'],
                'name_desc' => strcmp($b['name'], $a['name']),
                'class_asc' => strcmp($a['class_name'], $b['class_name']) ?: strcmp($a['name'], $b['name']),
                default     => strcmp($a['name'], $b['name']),
            };
        });

        // Charts
        $trendSeries = [];
        if ($period['period_type'] === 'monthly') {
            foreach ($activeDates as $d) {
                $stat = $dailyTrendCounts[$d] ?? ['present' => 0, 'denom' => 0];
                $pct = $stat['denom'] > 0 ? round(($stat['present'] / $stat['denom']) * 100, 1) : 0.0;
                $trendSeries[] = [
                    'label' => Carbon::parse($d)->format('d/m'),
                    'rate'  => $pct,
                ];
            }
        } else {
            foreach ($period['months'] as $mInfo) {
                $ym = sprintf('%04d-%02d', $mInfo['year'], $mInfo['month']);
                $stat = $monthlyTrendCounts[$ym] ?? ['present' => 0, 'denom' => 0];
                $pct = $stat['denom'] > 0 ? round(($stat['present'] / $stat['denom']) * 100, 1) : 0.0;
                $trendSeries[] = [
                    'label' => substr($mInfo['label'], 0, 3) . ' ' . $mInfo['year'],
                    'ym'    => $ym,
                    'rate'  => $pct,
                ];
            }
        }

        $classComparison = [];
        foreach ($classStats as $cls => $st) {
            $classComparison[] = [
                'class_name' => $cls,
                'avg_rate'   => $st['count'] > 0 ? round($st['sum_rate'] / $st['count'], 1) : 0.0,
                'students'   => $st['count'],
            ];
        }
        usort($classComparison, fn ($a, $b) => strcmp($a['class_name'], $b['class_name']));

        $categoryDistribution = [
            ['name' => 'Sangat Baik',     'value' => $categoryCounts['Sangat Baik'],     'color' => '#10b981'],
            ['name' => 'Baik',            'value' => $categoryCounts['Baik'],            'color' => '#3b82f6'],
            ['name' => 'Perlu Perhatian', 'value' => $categoryCounts['Perlu Perhatian'], 'color' => '#f59e0b'],
            ['name' => 'Perlu Pembinaan', 'value' => $categoryCounts['Perlu Pembinaan'], 'color' => '#f43f5e'],
        ];

        // Quarterly declining students check
        $decliningStudents = [];
        if ($period['period_type'] === 'quarterly' && count($period['months']) >= 2) {
            $decliningStudents = $this->computeDecliningStudents($students, $period['months'], $holidayDates, $config, $byStudentDate, $todayEnd);
        }

        // Semester comparison (Ganjil vs Genap) for Semester & Yearly views
        $semesterComparison = null;
        if (in_array($period['period_type'], ['semester', 'yearly'], true)) {
            $semesterComparison = $this->computeSemesterComparison($students, $period['start_year'], $period['end_year'], $config, $todayEnd);
        }

        // Top students & students needing guidance
        $sortedDesc = $records;
        usort($sortedDesc, fn ($a, $b) => $b['attendance_rate'] <=> $a['attendance_rate']);
        $topStudents = array_slice($sortedDesc, 0, 5);
        $needsGuidance = array_values(array_filter($sortedDesc, fn ($r) => in_array($r['category'], ['Perlu Pembinaan', 'Perlu Perhatian'], true)));
        usort($needsGuidance, fn ($a, $b) => $a['attendance_rate'] <=> $b['attendance_rate']);
        $needsGuidance = array_slice($needsGuidance, 0, 10);

        return [
            'period' => [
                'type'           => $period['period_type'],
                'academic_year'  => $period['academic_year'],
                'label'          => $period['label'],
                'start_date'     => $period['start']->format('Y-m-d'),
                'end_date'       => $period['end']->format('Y-m-d'),
                'effective_days' => count($activeDates),
                'holidays_count' => count($holidayDates),
            ],
            'summary' => [
                'avg_rate'              => $avgRate,
                'total_students'        => $totalStudents,
                'sangat_baik_count'     => $categoryCounts['Sangat Baik'],
                'baik_count'            => $categoryCounts['Baik'],
                'perlu_perhatian_count' => $categoryCounts['Perlu Perhatian'],
                'perlu_pembinaan_count' => $categoryCounts['Perlu Pembinaan'],
            ],
            'charts' => [
                'trend'                 => $trendSeries,
                'class_comparison'      => $classComparison,
                'category_distribution' => $categoryDistribution,
            ],
            'highlights' => [
                'declining_students'  => $decliningStudents,
                'semester_comparison' => $semesterComparison,
                'top_students'        => $topStudents,
                'needs_guidance'      => $needsGuidance,
            ],
            'classes' => $availableClasses,
            'config'  => $config,
            'records' => $records,
        ];
    }

    private function calculateStudentMetrics(
        Student $student,
        array $activeDates,
        array $studentDates,
        array $studentEarlyLeaves,
        array $config,
        int $followUpCount,
        array &$dailyTrendCounts,
        array &$monthlyTrendCounts
    ): array {
        $formula = $config['formula'];
        $hadir = 0;
        $terlambat = 0;
        $sakit = 0;
        $izin = 0;
        $alpa = 0;
        $tugasSekolah = 0;
        $pjj = 0;
        $pulangCepat = 0;

        $numerator = 0;
        $denominator = 0;

        foreach ($activeDates as $d) {
            $status = $studentDates[$d] ?? null;
            if (isset($studentEarlyLeaves[$d])) {
                $pulangCepat++;
            }

            $dayPresent = 0;
            $dayDenom = 1;

            if ($status === 'present' || $status === 'early_leave' || $status === 'policy_exempt') {
                $hadir++;
                $dayPresent = 1;
            } elseif ($status === 'late') {
                $terlambat++;
                $dayPresent = 1;
            } elseif ($status === 'sick') {
                $sakit++;
                if ($formula['sick_rule'] === 'count_as_present') {
                    $dayPresent = 1;
                } elseif ($formula['sick_rule'] === 'exclude_from_denominator') {
                    $dayDenom = 0;
                }
            } elseif ($status === 'excused') {
                $izin++;
                if ($formula['excused_rule'] === 'count_as_present') {
                    $dayPresent = 1;
                } elseif ($formula['excused_rule'] === 'exclude_from_denominator') {
                    $dayDenom = 0;
                }
            } elseif ($status === 'school_duty') {
                $tugasSekolah++;
                if ($formula['school_duty_rule'] === 'count_as_present') {
                    $dayPresent = 1;
                } else {
                    $dayDenom = 0;
                }
            } elseif ($status === 'remote_learning') {
                $pjj++;
                if ($formula['pjj_rule'] === 'count_as_present') {
                    $dayPresent = 1;
                } else {
                    $dayDenom = 0;
                }
            } else {
                $alpa++;
            }

            $numerator += $dayPresent;
            $denominator += $dayDenom;

            if (!isset($dailyTrendCounts[$d])) {
                $dailyTrendCounts[$d] = ['present' => 0, 'denom' => 0];
            }
            $dailyTrendCounts[$d]['present'] += $dayPresent;
            $dailyTrendCounts[$d]['denom'] += $dayDenom;

            $ym = substr($d, 0, 7);
            if (!isset($monthlyTrendCounts[$ym])) {
                $monthlyTrendCounts[$ym] = ['present' => 0, 'denom' => 0];
            }
            $monthlyTrendCounts[$ym]['present'] += $dayPresent;
            $monthlyTrendCounts[$ym]['denom'] += $dayDenom;
        }

        $rate = $denominator > 0 ? round(($numerator / $denominator) * 100, 1) : 0.0;
        $clsInfo = $this->classifyRate($rate, $config['thresholds']);

        return [
            'student_id'      => $student->id,
            'name'            => $student->name,
            'nisn'            => $student->nisn,
            'class_name'      => $student->class_name,
            'effective_days'  => $denominator,
            'hadir'           => $hadir,
            'terlambat'       => $terlambat,
            'sakit'           => $sakit,
            'izin'            => $izin,
            'alpa'            => $alpa,
            'tugas_sekolah'   => $tugasSekolah,
            'pjj'             => $pjj,
            'pulang_cepat'    => $pulangCepat,
            'attendance_rate' => $rate,
            'category'        => $clsInfo['category'],
            'recommendation'  => $clsInfo['recommendation'],
            'category_color'  => $clsInfo['color'],
            'follow_up_count' => $followUpCount,
        ];
    }

    private function computeDecliningStudents($students, array $months, array $holidayDates, array $config, array $byStudentDate, Carbon $todayEnd): array
    {
        $tz = Setting::get('timezone', 'Asia/Jakarta');

        $monthBuckets = [];
        foreach ($months as $mInfo) {
            $mStart = Carbon::create($mInfo['year'], $mInfo['month'], 1, 0, 0, 0, $tz)->startOfMonth();
            $mEnd = $mStart->copy()->endOfMonth();
            $dates = [];
            $c = $mStart->copy();
            while ($c->lte($mEnd) && $c->lte($todayEnd)) {
                $ds = $c->format('Y-m-d');
                if (!isset($holidayDates[$ds])) {
                    $dates[] = $ds;
                }
                $c->addDay();
            }
            if (!empty($dates)) {
                $monthBuckets[] = ['label' => $mInfo['label'], 'dates' => $dates];
            }
        }

        if (count($monthBuckets) < 2) {
            return [];
        }

        $firstBucket = $monthBuckets[0];
        $lastBucket = $monthBuckets[count($monthBuckets) - 1];
        $declining = [];
        $dummyDaily = [];
        $dummyMonthly = [];

        foreach ($students as $student) {
            $m1 = $this->calculateStudentMetrics($student, $firstBucket['dates'], $byStudentDate[$student->id] ?? [], [], $config, 0, $dummyDaily, $dummyMonthly);
            $m2 = $this->calculateStudentMetrics($student, $lastBucket['dates'], $byStudentDate[$student->id] ?? [], [], $config, 0, $dummyDaily, $dummyMonthly);
            $delta = round($m2['attendance_rate'] - $m1['attendance_rate'], 1);
            if ($delta < 0) {
                $declining[] = [
                    'student_id' => $student->id,
                    'name'       => $student->name,
                    'class_name' => $student->class_name,
                    'from_label' => $firstBucket['label'],
                    'from_rate'  => $m1['attendance_rate'],
                    'to_label'   => $lastBucket['label'],
                    'to_rate'    => $m2['attendance_rate'],
                    'delta'      => $delta,
                ];
            }
        }

        usort($declining, fn ($a, $b) => $a['delta'] <=> $b['delta']);
        return array_slice($declining, 0, 10);
    }

    private function computeSemesterComparison($students, int $startYear, int $endYear, array $config, Carbon $todayEnd): array
    {
        $tz = Setting::get('timezone', 'Asia/Jakarta');
        $calendarService = app(SchoolCalendarService::class);

        $semesters = [
            'ganjil' => [
                'label' => "Semester Ganjil ({$startYear}/{$endYear})",
                'start' => Carbon::create($startYear, 7, 1, 0, 0, 0, $tz)->startOfMonth(),
                'end'   => Carbon::create($startYear, 12, 31, 23, 59, 59, $tz)->endOfMonth(),
            ],
            'genap' => [
                'label' => "Semester Genap ({$startYear}/{$endYear})",
                'start' => Carbon::create($endYear, 1, 1, 0, 0, 0, $tz)->startOfMonth(),
                'end'   => Carbon::create($endYear, 6, 30, 23, 59, 59, $tz)->endOfMonth(),
            ],
        ];

        $studentIds = $students->pluck('id')->all();
        $result = [];

        foreach ($semesters as $key => $sem) {
            $holidays = $calendarService->getRangeDaySummary($sem['start'], $sem['end'])['holiday_dates'];

            $dates = [];
            $c = $sem['start']->copy();
            while ($c->lte($sem['end']) && $c->lte($todayEnd)) {
                $ds = $c->format('Y-m-d');
                if (!isset($holidays[$ds])) {
                    $dates[] = $ds;
                }
                $c->addDay();
            }

            if (empty($dates) || empty($studentIds)) {
                $result[$key] = ['label' => $sem['label'], 'has_data' => false, 'avg_rate' => 0, 'effective_days' => 0];
                continue;
            }

            $atts = Attendance::whereIn('student_id', $studentIds)
                ->whereBetween('scanned_at', [$sem['start'], $sem['end']])
                ->whereIn('type', ['in', 'out'])
                ->get(['student_id', 'type', 'status', 'scanned_at']);

            if ($atts->isEmpty()) {
                $result[$key] = ['label' => $sem['label'], 'has_data' => false, 'avg_rate' => 0, 'effective_days' => count($dates)];
                continue;
            }

            $bySD = [];
            foreach ($atts as $att) {
                $d = Carbon::parse($att->scanned_at)->timezone($tz)->format('Y-m-d');
                if ($att->type === 'in' || !isset($bySD[$att->student_id][$d])) {
                    $bySD[$att->student_id][$d] = $att->status;
                }
            }

            $sumRate = 0;
            $d1 = [];
            $d2 = [];
            foreach ($students as $student) {
                $m = $this->calculateStudentMetrics($student, $dates, $bySD[$student->id] ?? [], [], $config, 0, $d1, $d2);
                $sumRate += $m['attendance_rate'];
            }

            $result[$key] = [
                'label'          => $sem['label'],
                'has_data'       => true,
                'avg_rate'       => count($students) > 0 ? round($sumRate / count($students), 1) : 0.0,
                'effective_days' => count($dates),
            ];
        }

        return $result;
    }
}
