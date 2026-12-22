<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Student;
use App\Models\Device;
use App\Models\Attendance;
use App\Models\Setting;
use Illuminate\Http\Request;
use Carbon\Carbon;

class DashboardController extends Controller
{
    public static function computeTodayStats(?string $date = null): array
    {
        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        $todayCarbon = $date ? Carbon::parse($date, $timezone)->startOfDay() : Carbon::today($timezone);
        $dayStart = $todayCarbon->copy()->startOfDay();
        $dayEnd   = $todayCarbon->copy()->endOfDay();

        $calendarService = app(\App\Services\SchoolCalendarService::class);
        $dateDetails = $calendarService->getCalendarEvents($todayCarbon);
        $isHoliday = (bool) ($dateDetails['is_holiday'] ?? false);
        $holidayNames = collect($dateDetails['special_holidays'] ?? [])->pluck('name')->filter()->values()->all();
        if (empty($holidayNames) && !empty($dateDetails['weekly_holiday_name'])) {
            $holidayNames = [$dateDetails['weekly_holiday_name']];
        }
        $holidayName = $isHoliday ? (implode(', ', $holidayNames) ?: 'Hari Libur') : null;

        $students = Student::orderBy('class_name')->get(['id', 'class_name']);
        $totalStudents = $students->count();

        $todayAttendances = Attendance::whereBetween('scanned_at', [$dayStart, $dayEnd])
            ->whereIn('type', ['in', 'out'])
            ->get(['student_id', 'type', 'status']);

        $statusByStudent = [];
        $hasOutByStudent = [];
        foreach ($todayAttendances as $att) {
            if ($att->type === 'out') {
                $hasOutByStudent[$att->student_id] = true;
            }
            if ($att->type === 'out' && in_array($att->status, ['early_leave', 'policy_exempt'], true)) {
                $statusByStudent[$att->student_id] = $att->status;
            } elseif ($att->type === 'in' || !isset($statusByStudent[$att->student_id])) {
                $statusByStudent[$att->student_id] = $att->status;
            }
        }

        $presentStatuses = ['present', 'late', 'early_leave', 'school_duty', 'remote_learning', 'policy_exempt'];
        $presentToday = 0;
        $lateToday = 0;
        $sickToday = 0;
        $excusedToday = 0;
        $absentToday = 0;
        $notAttendedToday = 0;
        $notCheckedOutToday = 0;
        $byClass = [];

        foreach ($students as $student) {
            $cls = trim((string) $student->class_name) ?: 'Tanpa Kelas';
            if (!isset($byClass[$cls])) {
                $byClass[$cls] = ['class_name' => $cls, 'total_students' => 0, 'present_today' => 0];
            }
            $byClass[$cls]['total_students']++;

            $st = $statusByStudent[$student->id] ?? null;
            if ($st === null) {
                if (!$isHoliday) {
                    $notAttendedToday++;
                }
            } elseif (in_array($st, $presentStatuses, true)) {
                $presentToday++;
                $byClass[$cls]['present_today']++;
                if ($st === 'late') {
                    $lateToday++;
                }
                if (!isset($hasOutByStudent[$student->id])) {
                    $notCheckedOutToday++;
                }
            } elseif ($st === 'sick') {
                $sickToday++;
            } elseif ($st === 'excused') {
                $excusedToday++;
            } elseif ($st === 'absent') {
                $absentToday++;
            } else {
                $notAttendedToday++;
            }
        }

        $attendanceRate = $totalStudents > 0
            ? round(($presentToday / $totalStudents) * 100, 1)
            : 0;

        $classAttendance = [];
        foreach ($byClass as $row) {
            $rate = $row['total_students'] > 0
                ? round(($row['present_today'] / $row['total_students']) * 100, 1)
                : 0;
            $classAttendance[] = [
                'class_name'      => $row['class_name'],
                'total_students'  => $row['total_students'],
                'present_today'   => $row['present_today'],
                'attendance_rate' => $rate,
            ];
        }

        usort($classAttendance, fn ($a, $b) => $b['attendance_rate'] <=> $a['attendance_rate'] ?: strcmp($a['class_name'], $b['class_name']));

        return [
            'date'                  => $todayCarbon->format('Y-m-d'),
            'total_students'        => $totalStudents,
            'present_today'         => $presentToday,
            'late_today'            => $lateToday,
            'not_attended_today'    => $isHoliday ? 0 : $notAttendedToday,
            'not_checked_out_today' => $isHoliday ? 0 : $notCheckedOutToday,
            'sick_today'            => $sickToday,
            'excused_today'         => $excusedToday,
            'absent_today'          => $absentToday,
            'excused_sick_today'    => $sickToday + $excusedToday,
            'attendance_rate'       => $attendanceRate,
            'is_today_holiday'      => $isHoliday,
            'holiday_name'          => $holidayName,
            'class_attendance'      => $classAttendance,
        ];
    }

    public function stats(Request $request)
    {
        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        $todayStr = Carbon::today($timezone)->format('Y-m-d');
        $date = $request->input('date');

        if ($date && $date !== $todayStr) {
            return response()->json(cache()->remember("dashboard_stats_date_{$date}", 60, fn () => self::computeTodayStats($date)));
        }

        app(\App\Services\AutoAbsentService::class)->processTodayAbsent();

        return response()->json(cache()->remember('dashboard_stats_overall', 60, fn () => self::computeTodayStats()));
    }

    public function today(Request $request)
    {
        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        $dateStr = $request->input('date') ?: Carbon::today($timezone)->format('Y-m-d');
        $targetDate = Carbon::parse($dateStr, $timezone);
        $dayStart = $targetDate->copy()->startOfDay();
        $dayEnd = $targetDate->copy()->endOfDay();

        // Cache for 5 seconds to prevent polling hammering
        $cacheKey = 'attendance_today_' . $targetDate->format('Y-m-d');

        return response()->json(cache()->remember($cacheKey, 5, function () use ($dayStart, $dayEnd) {
            return Attendance::with(['student', 'device'])
                ->whereBetween('scanned_at', [$dayStart, $dayEnd])
                ->orderBy('scanned_at', 'desc')
                ->take(50)
                ->get();
        }));
    }

    private function buildAttendanceQuery(Request $request)
    {
        $query = Attendance::with(['student', 'device']);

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

        if ($request->filled('grade') && $request->grade !== 'all') {
            $grade = strtoupper($request->grade);
            $query->whereHas('student', function ($q) use ($grade) {
                $this->applyGradeFilter($q, $grade);
            });
        }

        if ($request->filled('class_name') && $request->class_name !== 'all') {
            $className = $request->class_name;
            $query->whereHas('student', function ($q) use ($className) {
                $this->applyClassFilter($q, $className);
            });
        }

        $sort = $request->input('sort', 'newest');
        if (in_array($sort, ['name_asc', 'name_desc', 'class_asc', 'class_desc'], true)) {
            $dir = str_ends_with($sort, '_asc') ? 'asc' : 'desc';
            $col = str_starts_with($sort, 'class_') ? 'students.class_name' : 'students.name';
            $query->join('students', 'attendances.student_id', '=', 'students.id')
                  ->orderBy($col, $dir)
                  ->orderBy('attendances.scanned_at', 'desc')
                  ->select('attendances.*');
        } elseif ($sort === 'device_asc' || $sort === 'device_desc') {
            $dir = $sort === 'device_asc' ? 'asc' : 'desc';
            $query->leftJoin('devices', 'attendances.device_id', '=', 'devices.id')
                  ->orderBy('devices.name', $dir)
                  ->orderBy('attendances.scanned_at', 'desc')
                  ->select('attendances.*');
        } elseif ($sort === 'type_asc' || $sort === 'type_desc') {
            $query->orderBy('type', $sort === 'type_asc' ? 'asc' : 'desc')
                  ->orderBy('scanned_at', 'desc');
        } elseif ($sort === 'status_asc' || $sort === 'status_desc') {
            $query->orderBy('status', $sort === 'status_asc' ? 'asc' : 'desc')
                  ->orderBy('scanned_at', 'desc');
        } elseif ($sort === 'oldest') {
            $query->orderBy('scanned_at', 'asc');
        } else {
            $query->orderBy('scanned_at', 'desc');
        }

        return $query;
    }

    private function buildConsolidatedAttendanceRows(Request $request): array
    {
        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        $rawRows = Attendance::with(['student', 'device'])
            ->when($request->filled('date'), fn ($q) => $q->whereDate('scanned_at', $request->date))
            ->when($request->filled('type'), fn ($q) => $q->where('type', $request->type))
            ->when($request->filled('search'), function ($q) use ($request) {
                $search = $request->search;
                $q->whereHas('student', fn ($sq) => $sq->where('name', 'like', "%{$search}%")->orWhere('nisn', 'like', "%{$search}%"));
            })
            ->when($request->filled('grade') && $request->grade !== 'all', function ($q) use ($request) {
                $grade = strtoupper($request->grade);
                $q->whereHas('student', fn ($sq) => $this->applyGradeFilter($sq, $grade));
            })
            ->when($request->filled('class_name') && $request->class_name !== 'all', function ($q) use ($request) {
                $className = $request->class_name;
                $q->whereHas('student', fn ($sq) => $this->applyClassFilter($sq, $className));
            })
            ->orderBy('scanned_at', 'desc')
            ->get();

        $grouped = [];
        foreach ($rawRows as $att) {
            if (!$att->student) {
                continue;
            }
            $dt = Carbon::parse($att->scanned_at)->timezone($timezone);
            $dateStr = $dt->format('Y-m-d');
            $key = $att->student_id . '_' . $dateStr;

            if (!isset($grouped[$key])) {
                $grouped[$key] = [
                    'id'                  => $key,
                    'student_id'          => $att->student_id,
                    'date'                => $dateStr,
                    'date_formatted'      => $dt->format('d/m/Y'),
                    'student'             => $att->student,
                    'in'                  => null,
                    'out'                 => null,
                    'latest_scanned_ts'   => $dt->timestamp,
                ];
            }

            if ($dt->timestamp > $grouped[$key]['latest_scanned_ts']) {
                $grouped[$key]['latest_scanned_ts'] = $dt->timestamp;
            }

            if ($att->type === 'in' && !$grouped[$key]['in']) {
                $grouped[$key]['in'] = $att;
            } elseif ($att->type === 'out' && !$grouped[$key]['out']) {
                $grouped[$key]['out'] = $att;
            }
        }

        $rows = [];
        foreach ($grouped as $g) {
            $in = $g['in'];
            $out = $g['out'];

            $inDevice = $in?->device?->location ?? $in?->device?->name
                ?? ($in?->source === 'manual' ? 'Manual' : ($in?->source === 'auto_absent' ? 'Sistem Otomatis' : null));
            $outDevice = $out?->device?->location ?? $out?->device?->name
                ?? ($out?->source === 'manual' ? 'Manual' : null);

            $deviceLabel = collect([$inDevice, $outDevice])->filter()->unique()->implode(' / ') ?: '-';

            $rows[] = [
                'id'                  => $g['id'],
                'student_id'          => $g['student_id'],
                'date'                => $g['date'],
                'date_formatted'      => $g['date_formatted'],
                'student'             => [
                    'id'         => $g['student']->id,
                    'name'       => $g['student']->name,
                    'nisn'       => $g['student']->nisn,
                    'class_name' => $g['student']->class_name,
                    'rfid_uid'   => $g['student']->rfid_uid,
                ],
                'check_in_time'       => $in?->scanned_at ? Carbon::parse($in->scanned_at)->timezone($timezone)->format('H:i:s') : null,
                'check_in_status'     => $in?->status,
                'check_in_photo_url'  => $in?->photo_url,
                'check_out_time'      => ($out && ($out->actual_checkout_at || $out->scanned_at))
                    ? Carbon::parse($out->actual_checkout_at ?? $out->scanned_at)->timezone($timezone)->format('H:i:s')
                    : null,
                'check_out_status'    => $out?->status,
                'check_out_photo_url' => $out?->photo_url,
                'device_label'        => $deviceLabel,
                'latest_scanned_ts'   => $g['latest_scanned_ts'],
                'status'              => $in?->status ?? $out?->status,
                'photo_url'           => $in?->photo_url ?? $out?->photo_url,
            ];
        }

        $sort = $request->input('sort', 'newest');
        usort($rows, function ($a, $b) use ($sort) {
            return match ($sort) {
                'name_asc'    => strcmp((string) ($a['student']['name'] ?? ''), (string) ($b['student']['name'] ?? '')),
                'name_desc'   => strcmp((string) ($b['student']['name'] ?? ''), (string) ($a['student']['name'] ?? '')),
                'class_asc'   => strcmp((string) ($a['student']['class_name'] ?? ''), (string) ($b['student']['class_name'] ?? '')),
                'class_desc'  => strcmp((string) ($b['student']['class_name'] ?? ''), (string) ($a['student']['class_name'] ?? '')),
                'status_asc'  => strcmp((string) ($a['status'] ?? ''), (string) ($b['status'] ?? '')),
                'status_desc' => strcmp((string) ($b['status'] ?? ''), (string) ($a['status'] ?? '')),
                'device_asc'  => strcmp($a['device_label'], $b['device_label']),
                'device_desc' => strcmp($b['device_label'], $a['device_label']),
                'oldest'      => $a['latest_scanned_ts'] <=> $b['latest_scanned_ts'],
                default       => $b['latest_scanned_ts'] <=> $a['latest_scanned_ts'],
            };
        });

        return $rows;
    }

    public function attendance(Request $request)
    {
        app(\App\Services\AutoAbsentService::class)->processTodayAbsent();

        $allRows = $this->buildConsolidatedAttendanceRows($request);
        $perPage = 50;
        $page = max(1, (int) $request->input('page', 1));
        $total = count($allRows);
        $lastPage = max(1, (int) ceil($total / $perPage));
        $page = min($page, $lastPage);
        $paged = array_slice($allRows, ($page - 1) * $perPage, $perPage);

        return response()->json([
            'data'         => $paged,
            'current_page' => $page,
            'last_page'    => $lastPage,
            'per_page'     => $perPage,
            'total'        => $total,
            'classes'      => $this->getDistinctClasses(),
        ]);
    }

    public function exportAttendance(Request $request)
    {
        $format = strtolower($request->input('format', 'csv'));
        $rows = array_slice($this->buildConsolidatedAttendanceRows($request), 0, 2000);

        $headers = ['No', 'Tanggal', 'Nama Murid', 'NISN', 'Kelas', 'Jam Masuk', 'Status Masuk', 'Jam Pulang', 'Status Pulang', 'Perangkat'];
        $statusMap = [
            'present'         => 'HADIR',
            'late'            => 'TERLAMBAT',
            'sick'            => 'SAKIT',
            'excused'         => 'IZIN',
            'early_leave'     => 'PULANG CEPAT',
            'school_duty'     => 'TUGAS SEKOLAH',
            'remote_learning' => 'PJJ',
            'policy_exempt'   => 'KEBIJAKAN SEKOLAH',
            'absent'          => 'ALPA',
        ];

        $dataRows = [$headers];
        foreach ($rows as $i => $r) {
            $inStatus = $r['check_in_status'] ? ($statusMap[$r['check_in_status']] ?? strtoupper((string) $r['check_in_status'])) : '-';
            $outStatus = $r['check_out_status'] ? ($statusMap[$r['check_out_status']] ?? strtoupper((string) $r['check_out_status'])) : '-';
            $dataRows[] = [
                $i + 1,
                $r['date_formatted'],
                $r['student']['name'] ?? '-',
                $r['student']['nisn'] ?? '-',
                $r['student']['class_name'] ?? '-',
                $r['check_in_time'] ?? '-',
                $inStatus,
                $r['check_out_time'] ?? '-',
                $outStatus,
                $r['device_label'] ?? '-',
            ];
        }

        return $this->streamSpreadsheetDownload($dataRows, 'log_kehadiran', $format);
    }

    private function applyGradeFilter($query, string $grade): void
    {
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

    private function applyClassFilter($query, string $className): void
    {
        $normalized = strtoupper(trim($className));
        $query->whereRaw('TRIM(UPPER(class_name)) = ?', [$normalized]);
    }

    private function getDistinctClasses()
    {
        return Student::query()
            ->whereNotNull('class_name')
            ->whereRaw("TRIM(class_name) != ''")
            ->selectRaw('TRIM(class_name) as class_name')
            ->distinct()
            ->orderBy('class_name')
            ->pluck('class_name')
            ->values();
    }

    /**
     * Helper: Query siswa dengan filter search, grade, dan sort A-Z / Z-A.
     */
    private function buildFilteredStudents(Request $request)
    {
        $query = Student::query();

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('nisn', 'like', "%{$search}%")
                  ->orWhere('class_name', 'like', "%{$search}%");
            });
        }

        if ($request->filled('grade') && $request->grade !== 'all') {
            $this->applyGradeFilter($query, strtoupper($request->grade));
        }

        if ($request->filled('class_name') && $request->class_name !== 'all') {
            $this->applyClassFilter($query, $request->class_name);
        }

        $sort = $request->input('sort', 'name_asc');
        match ($sort) {
            'name_desc'  => $query->orderBy('name', 'desc'),
            'class_asc'  => $query->orderBy('class_name', 'asc')->orderBy('name', 'asc'),
            'class_desc' => $query->orderBy('class_name', 'desc')->orderBy('name', 'asc'),
            default      => $query->orderBy('name', 'asc'),
        };

        return $query->get(['id', 'name', 'nisn', 'class_name']);
    }

    /**
     * Hitung rekapitulasi presensi dalam rentang tanggal (mingguan atau bulanan).
     * Hari Sabtu & Minggu otomatis terdata LIBUR.
     */
    private function computeRecapRange(Request $request, Carbon $start, Carbon $end): array
    {
        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        $todayEnd = Carbon::today($timezone)->endOfDay();
        $students = $this->buildFilteredStudents($request);

        $attendances = Attendance::whereBetween('scanned_at', [
                $start->copy()->startOfDay(),
                $end->copy()->endOfDay(),
            ])
            ->whereIn('type', ['in', 'out'])
            ->get(['student_id', 'type', 'status', 'scanned_at']);

        // Index by student_id + Y-m-d (out with early_leave overrides in status)
        $byStudentDate = [];
        foreach ($attendances as $att) {
            $d = Carbon::parse($att->scanned_at)->timezone($timezone)->format('Y-m-d');
            if ($att->type === 'out') {
                if (in_array($att->status, ['early_leave', 'policy_exempt'], true)) {
                    $byStudentDate[$att->student_id][$d] = $att->status;
                }
            } elseif (!isset($byStudentDate[$att->student_id][$d])) {
                $byStudentDate[$att->student_id][$d] = $att->status;
            }
        }

        $calendarService = app(\App\Services\SchoolCalendarService::class);
        $calendarSummary = $calendarService->getRangeDaySummary($start, $end);
        $holidayDatesMap = $calendarSummary['holiday_dates'];

        // Build list of days in range
        $days = [];
        $cursor = $start->copy()->startOfDay();
        while ($cursor->lte($end)) {
            $dateStr = $cursor->format('Y-m-d');
            $days[] = [
                'date'       => $dateStr,
                'label'      => $cursor->locale('id')->isoFormat('ddd, DD/MM/YYYY'),
                'day_short'  => $cursor->locale('id')->isoFormat('ddd'),
                'is_weekend' => isset($holidayDatesMap[$dateStr]), // Libur mingguan & libur khusus kalender sekolah
                'is_future'  => $cursor->gt($todayEnd),
            ];
            $cursor->addDay();
        }

        $records = [];
        foreach ($students as $student) {
            $summary = ['hadir' => 0, 'terlambat' => 0, 'sakit' => 0, 'izin' => 0, 'alpa' => 0, 'libur' => 0, 'hari_kerja' => 0];
            $daily = [];

            foreach ($days as $day) {
                if ($day['is_weekend']) {
                    $daily[$day['date']] = 'LIBUR';
                    $summary['libur']++;
                    continue;
                }

                $status = $byStudentDate[$student->id][$day['date']] ?? null;
                if (in_array($status, ['present', 'early_leave', 'school_duty', 'remote_learning', 'policy_exempt'], true)) {
                    $daily[$day['date']] = match ($status) {
                        'early_leave'     => 'PULANG CEPAT',
                        'school_duty'     => 'TUGAS SEKOLAH',
                        'remote_learning' => 'PJJ',
                        'policy_exempt'   => 'KEBIJAKAN SEKOLAH',
                        default           => 'HADIR',
                    };
                    $summary['hadir']++;
                    $summary['hari_kerja']++;
                } elseif ($status === 'late') {
                    $daily[$day['date']] = 'TERLAMBAT';
                    $summary['terlambat']++;
                    $summary['hari_kerja']++;
                } elseif ($status === 'sick') {
                    $daily[$day['date']] = 'SAKIT';
                    $summary['sakit']++;
                    $summary['hari_kerja']++;
                } elseif ($status === 'excused') {
                    $daily[$day['date']] = 'IZIN';
                    $summary['izin']++;
                    $summary['hari_kerja']++;
                } elseif ($day['is_future']) {
                    $daily[$day['date']] = '-';
                } else {
                    $daily[$day['date']] = 'ALPA';
                    $summary['alpa']++;
                    $summary['hari_kerja']++;
                }
            }

            $totalPresent = $summary['hadir'] + $summary['terlambat'];
            $rate = $summary['hari_kerja'] > 0
                ? round(($totalPresent / $summary['hari_kerja']) * 100, 1)
                : 0;

            $records[] = [
                'student_id'      => $student->id,
                'name'            => $student->name,
                'nisn'            => $student->nisn,
                'class_name'      => $student->class_name,
                'daily'           => $daily,
                'summary'         => $summary,
                'attendance_rate' => $rate,
            ];
        }

        // Sortir dinamis untuk semua kolom tabel Rekap Mingguan & Bulanan
        $sort = $request->input('sort', 'name_asc');
        if (!in_array($sort, ['name_asc', 'name_desc', 'class_asc', 'class_desc'], true)) {
            usort($records, function ($a, $b) use ($sort) {
                return match ($sort) {
                    'nisn_asc'       => strcmp((string) $a['nisn'], (string) $b['nisn']),
                    'nisn_desc'      => strcmp((string) $b['nisn'], (string) $a['nisn']),
                    'work_asc'       => $a['summary']['hari_kerja'] <=> $b['summary']['hari_kerja'],
                    'work_desc'      => $b['summary']['hari_kerja'] <=> $a['summary']['hari_kerja'],
                    'hadir_asc'      => $a['summary']['hadir'] <=> $b['summary']['hadir'],
                    'hadir_desc'     => $b['summary']['hadir'] <=> $a['summary']['hadir'],
                    'terlambat_asc'  => $a['summary']['terlambat'] <=> $b['summary']['terlambat'],
                    'terlambat_desc' => $b['summary']['terlambat'] <=> $a['summary']['terlambat'],
                    'sakit_asc'      => $a['summary']['sakit'] <=> $b['summary']['sakit'],
                    'sakit_desc'     => $b['summary']['sakit'] <=> $a['summary']['sakit'],
                    'izin_asc'       => $a['summary']['izin'] <=> $b['summary']['izin'],
                    'izin_desc'      => $b['summary']['izin'] <=> $a['summary']['izin'],
                    'alpa_asc'       => $a['summary']['alpa'] <=> $b['summary']['alpa'],
                    'alpa_desc'      => $b['summary']['alpa'] <=> $a['summary']['alpa'],
                    'libur_asc'      => $a['summary']['libur'] <=> $b['summary']['libur'],
                    'libur_desc'     => $b['summary']['libur'] <=> $a['summary']['libur'],
                    'rate_asc'       => $a['attendance_rate'] <=> $b['attendance_rate'],
                    'rate_desc'      => $b['attendance_rate'] <=> $a['attendance_rate'],
                    default          => 0,
                };
            });
        }

        $classes = $this->getDistinctClasses();

        return [
            'start_date' => $start->format('Y-m-d'),
            'end_date'   => $end->format('Y-m-d'),
            'classes'    => $classes,
            'days'       => $days,
            'records'    => $records,
        ];
    }

    private function resolveWeeklyRange(Request $request, string $timezone): array
    {
        if ($request->filled('start_date') && $request->filled('end_date')) {
            $start = Carbon::parse($request->start_date, $timezone)->startOfDay();
            $end   = Carbon::parse($request->end_date, $timezone)->endOfDay();
            if ($end->lt($start)) {
                [$start, $end] = [$end->copy()->startOfDay(), $start->copy()->endOfDay()];
            }
            return [$start, $end];
        }

        $ref = $request->filled('date')
            ? Carbon::parse($request->date, $timezone)
            : Carbon::today($timezone);

        return [
            $ref->copy()->startOfWeek(Carbon::MONDAY),
            $ref->copy()->endOfWeek(Carbon::SUNDAY),
        ];
    }

    public function weeklyRecap(Request $request)
    {
        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        [$start, $end] = $this->resolveWeeklyRange($request, $timezone);

        return response()->json($this->computeRecapRange($request, $start, $end));
    }

    public function exportWeeklyRecap(Request $request)
    {
        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        [$start, $end] = $this->resolveWeeklyRange($request, $timezone);
        $recap = $this->computeRecapRange($request, $start, $end);

        $headers = ['No', 'Nama Murid', 'NISN', 'Kelas'];
        foreach ($recap['days'] as $day) {
            $headers[] = $day['label'] . ($day['is_weekend'] ? ' (Libur)' : '');
        }
        $headers = array_merge($headers, ['Hadir', 'Terlambat', 'Sakit', 'Izin', 'Alpa', 'Libur', 'Kehadiran (%)']);

        $dataRows = [$headers];
        foreach ($recap['records'] as $i => $rec) {
            $row = [$i + 1, $rec['name'], $rec['nisn'], $rec['class_name']];
            foreach ($recap['days'] as $day) {
                $row[] = $rec['daily'][$day['date']] ?? '-';
            }
            $row[] = $rec['summary']['hadir'];
            $row[] = $rec['summary']['terlambat'];
            $row[] = $rec['summary']['sakit'];
            $row[] = $rec['summary']['izin'];
            $row[] = $rec['summary']['alpa'];
            $row[] = $rec['summary']['libur'];
            $row[] = $rec['attendance_rate'] . '%';
            $dataRows[] = $row;
        }

        $format = strtolower($request->input('format', 'csv'));
        return $this->streamSpreadsheetDownload(
            $dataRows,
            "rekap_mingguan_{$recap['start_date']}_{$recap['end_date']}",
            $format
        );
    }

    public function monthlyRecap(Request $request)
    {
        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        $monthStr = $request->input('month', Carbon::today($timezone)->format('Y-m'));
        $ref = Carbon::createFromFormat('Y-m', $monthStr, $timezone)->startOfMonth();
        $end = $ref->copy()->endOfMonth();

        return response()->json(array_merge(
            ['month' => $monthStr],
            $this->computeRecapRange($request, $ref, $end)
        ));
    }

    public function exportMonthlyRecap(Request $request)
    {
        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        $monthStr = $request->input('month', Carbon::today($timezone)->format('Y-m'));
        $ref = Carbon::createFromFormat('Y-m', $monthStr, $timezone)->startOfMonth();
        $end = $ref->copy()->endOfMonth();

        $recap = $this->computeRecapRange($request, $ref, $end);

        $headers = ['No', 'Nama Murid', 'NISN', 'Kelas', 'Hari Efektif', 'Hadir', 'Terlambat', 'Sakit', 'Izin', 'Alpa', 'Libur', 'Kehadiran (%)'];
        $dataRows = [$headers];
        foreach ($recap['records'] as $i => $rec) {
            $dataRows[] = [
                $i + 1,
                $rec['name'],
                $rec['nisn'],
                $rec['class_name'],
                $rec['summary']['hari_kerja'],
                $rec['summary']['hadir'],
                $rec['summary']['terlambat'],
                $rec['summary']['sakit'],
                $rec['summary']['izin'],
                $rec['summary']['alpa'],
                $rec['summary']['libur'],
                $rec['attendance_rate'] . '%',
            ];
        }

        $format = strtolower($request->input('format', 'csv'));
        return $this->streamSpreadsheetDownload($dataRows, "rekap_bulanan_{$monthStr}", $format);
    }

    /**
     * Helper: Unduh data tabular dalam format CSV atau Excel (.xlsx).
     */
    private function streamSpreadsheetDownload(array $rows, string $baseName, string $format)
    {
        if ($format === 'xlsx') {
            $binary = \Shuchkin\SimpleXLSXGen::fromArray($rows)->__toString();
            return response($binary, 200, [
                'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition' => "attachment; filename=\"{$baseName}.xlsx\"",
                'Cache-Control' => 'no-cache, must-revalidate',
            ]);
        }

        return response()->stream(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            foreach ($rows as $row) {
                fputcsv($out, $row);
            }
            fclose($out);
        }, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$baseName}.csv\"",
            'Cache-Control' => 'no-cache, must-revalidate',
        ]);
    }

    public function students(Request $request)
    {
        $query = Student::query();

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('nisn', 'like', "%{$search}%")
                  ->orWhere('class_name', 'like', "%{$search}%");
            });
        }

        // Filter tingkat kelas (X, XI, XII, LULUS) — kompatibel MySQL & SQLite
        if ($request->filled('grade') && $request->grade !== 'all') {
            $this->applyGradeFilter($query, strtoupper($request->grade));
        }

        // Filter kelas spesifik & urutkan A-Z / Z-A
        if ($request->filled('class_name') && $request->class_name !== 'all') {
            $this->applyClassFilter($query, $request->class_name);
        }

        $sort = $request->input('sort', 'name_asc');
        match ($sort) {
            'name_desc'  => $query->orderBy('name', 'desc'),
            'class_asc'  => $query->orderBy('class_name', 'asc')->orderBy('name', 'asc'),
            'class_desc' => $query->orderBy('class_name', 'desc')->orderBy('name', 'asc'),
            'newest'     => $query->orderBy('id', 'desc'),
            default      => $query->orderBy('name', 'asc'),
        };

        $paginated = $query->paginate(50)->toArray();
        $paginated['classes'] = $this->getDistinctClasses();

        return response()->json($paginated);
    }

    /**
     * Unduh seluruh data siswa (mengikuti filter search, grade, dan sort)
     * dalam format Excel (.xlsx) atau JSON (untuk PDF di frontend).
     */
    public function exportStudents(Request $request)
    {
        $query = Student::query();

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('nisn', 'like', "%{$search}%")
                  ->orWhere('class_name', 'like', "%{$search}%");
            });
        }

        if ($request->filled('grade') && $request->grade !== 'all') {
            $this->applyGradeFilter($query, strtoupper($request->grade));
        }

        if ($request->filled('class_name') && $request->class_name !== 'all') {
            $this->applyClassFilter($query, $request->class_name);
        }

        $sort = $request->input('sort', 'name_asc');
        match ($sort) {
            'name_desc'  => $query->orderBy('name', 'desc'),
            'class_asc'  => $query->orderBy('class_name', 'asc')->orderBy('name', 'asc'),
            'class_desc' => $query->orderBy('class_name', 'desc')->orderBy('name', 'asc'),
            'newest'     => $query->orderBy('id', 'desc'),
            default      => $query->orderBy('name', 'asc'),
        };

        $students = $query->get();
        $format = strtolower($request->input('format', 'xlsx'));

        if ($format === 'json') {
            return response()->json($students);
        }

        $rows = [['No', 'Nama Murid', 'NISN', 'Kelas', 'RFID UID', 'No. WA Orang Tua', 'Sampel Wajah']];
        foreach ($students as $i => $s) {
            $poseCount = count($s->getReferencePhotosList());
            $rows[] = [
                $i + 1,
                $s->name,
                $s->nisn,
                $s->class_name,
                $s->rfid_uid ?: '-',
                $s->parent_whatsapp ?: '-',
                "{$poseCount}/3",
            ];
        }

        return $this->streamSpreadsheetDownload($rows, 'data_murid', $format === 'csv' ? 'csv' : 'xlsx');
    }

    /**
     * Hitung preview jumlah siswa per tingkat untuk fitur Kenaikan Kelas.
     */
    public function promotePreview()
    {
        $counts = ['x_to_xi' => 0, 'xi_to_xii' => 0, 'xii_to_graduated' => 0];

        foreach (Student::select('id', 'class_name')->cursor() as $student) {
            $cls = trim((string) $student->class_name);
            if (preg_match('/^XII(?=$|[\s\-_\/])/i', $cls)) {
                $counts['xii_to_graduated']++;
            } elseif (preg_match('/^XI(?=$|[\s\-_\/])/i', $cls)) {
                $counts['xi_to_xii']++;
            } elseif (preg_match('/^X(?=$|[\s\-_\/])/i', $cls)) {
                $counts['x_to_xi']++;
            }
        }

        return response()->json($counts);
    }

    /**
     * Eksekusi Kenaikan Kelas massal:
     * X -> XI, XI -> XII, XII -> LULUS (bisa pilih tingkat via parameter grades).
     */
    public function promoteStudents(Request $request)
    {
        $validated = $request->validate([
            'grades'   => 'nullable|array',
            'grades.*' => 'in:X,XI,XII',
        ]);

        $selected = $validated['grades'] ?? ['X', 'XI', 'XII'];
        $counts = ['x_to_xi' => 0, 'xi_to_xii' => 0, 'xii_to_graduated' => 0];

        \Illuminate\Support\Facades\DB::transaction(function () use (&$counts, $selected) {
            foreach (Student::lockForUpdate()->get() as $student) {
                $cls = trim((string) $student->class_name);

                if (in_array('XII', $selected, true) && preg_match('/^XII(?=$|[\s\-_\/])/i', $cls)) {
                    $student->update(['class_name' => 'LULUS']);
                    $counts['xii_to_graduated']++;
                } elseif (in_array('XI', $selected, true) && preg_match('/^XI(?=$|[\s\-_\/])/i', $cls)) {
                    $student->update(['class_name' => 'XII' . substr($cls, 2)]);
                    $counts['xi_to_xii']++;
                } elseif (in_array('X', $selected, true) && preg_match('/^X(?=$|[\s\-_\/])/i', $cls)) {
                    $student->update(['class_name' => 'XI' . substr($cls, 1)]);
                    $counts['x_to_xi']++;
                }
            }
        });

        $total = $counts['x_to_xi'] + $counts['xi_to_xii'] + $counts['xii_to_graduated'];

        return response()->json([
            'status'  => 'success',
            'message' => "$total murid berhasil dinaikkan kelas (X→XI: {$counts['x_to_xi']}, XI→XII: {$counts['xi_to_xii']}, XII→LULUS: {$counts['xii_to_graduated']}).",
            'counts'  => $counts,
        ]);
    }

    public function deleteStudent(int $id)
    {
        $student = Student::findOrFail($id);
        $student->delete();
        return response()->json(['status' => 'success']);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'nisn' => 'required|string|max:20|unique:students,nisn',
            'class_name' => 'required|string|max:50',
            'rfid_uid' => 'nullable|string|max:50|unique:students,rfid_uid',
            'parent_whatsapp' => 'nullable|string|max:20',
            'parent_telegram_chat_id' => 'nullable|string|max:50',
        ]);

        $student = Student::create($validated);
        return response()->json(['status' => 'success', 'data' => $student], 201);
    }

    public function update(Request $request, int $id)
    {
        $student = Student::findOrFail($id);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'nisn' => 'required|string|max:20|unique:students,nisn,' . $student->id,
            'class_name' => 'required|string|max:50',
            'rfid_uid' => 'nullable|string|max:50|unique:students,rfid_uid,' . $student->id,
            'parent_whatsapp' => 'nullable|string|max:20',
            'parent_telegram_chat_id' => 'nullable|string|max:50',
        ]);

        $student->update($validated);
        return response()->json(['status' => 'success', 'data' => $student]);
    }

    public function downloadTemplate()
    {
        $rows = [
            ['nama', 'nisn', 'kelas', 'rfid_uid', 'whatsapp_ortu'],
            ['Budi Santoso', '1234567890', 'XII-RPL-1', 'A1B2C3D4', '6281234567890'],
        ];

        $xlsx = \Shuchkin\SimpleXLSXGen::fromArray($rows);
        $binary = $xlsx->__toString();

        return response($binary, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="template_murid.xlsx"',
            'Pragma' => 'no-cache',
            'Cache-Control' => 'must-revalidate, post-check=0, pre-check=0',
            'Expires' => '0',
        ]);
    }

    public function importCsv(Request $request)
    {
        $request->validate([
            'file' => 'required|file|extensions:xlsx,csv,txt|max:4096'
        ]);

        $file = $request->file('file');
        $filePath = $file->getRealPath();
        $ext = strtolower($file->getClientOriginalExtension());

        // Baca seluruh baris dari Excel (.xlsx) atau CSV sebagai fallback
        $allRows = [];
        if ($ext === 'xlsx') {
            $xlsx = \Shuchkin\SimpleXLSX::parse($filePath);
            if (!$xlsx) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Gagal membaca file Excel: ' . \Shuchkin\SimpleXLSX::parseError()
                ], 422);
            }
            $allRows = $xlsx->rows();
        } else {
            $handle = fopen($filePath, 'r');
            $firstLine = fgets($handle);
            if ($firstLine !== false) {
                $firstLine = preg_replace('/^\xEF\xBB\xBF/', '', $firstLine);
                $delimiter = substr_count($firstLine, ';') > substr_count($firstLine, ',') ? ';' : ',';
                $allRows[] = str_getcsv(trim($firstLine), $delimiter);
                while (($row = fgetcsv($handle, 2000, $delimiter)) !== false) {
                    $allRows[] = $row;
                }
            }
            fclose($handle);
        }

        if (empty($allRows)) {
            return response()->json(['status' => 'error', 'message' => 'File Excel/CSV kosong.'], 422);
        }

        $header = array_shift($allRows);
        if (!$header || count($header) < 3) {
            return response()->json(['status' => 'error', 'message' => 'Format file tidak sesuai template.'], 422);
        }

        // Standardize headers
        $header = array_map(fn ($h) => strtolower(trim((string) $h)), $header);
        $headerCount = count($header);

        $imported = 0;
        $updated = 0;
        $failed = [];
        $rowNum = 1;

        foreach ($allRows as $row) {
            $rowNum++;
            if (empty(array_filter($row, fn ($v) => trim((string) $v) !== ''))) continue;

            // Samakan panjang kolom baris dengan header agar array_combine tidak crash
            $row = array_slice(array_pad($row, $headerCount, null), 0, $headerCount);
            $data = array_combine($header, $row);

            // Check mapping
            $name = isset($data['nama']) ? trim((string) $data['nama']) : ($data['name'] ?? null);
            $nisn = isset($data['nisn']) ? trim((string) $data['nisn']) : null;
            $className = isset($data['kelas']) ? trim((string) $data['kelas']) : (isset($data['class']) ? trim((string) $data['class']) : null);
            $rfidUid = isset($data['rfid_uid']) ? trim((string) $data['rfid_uid']) : null;
            $parentWhatsapp = $data['whatsapp_ortu'] ?? $data['whatsapp'] ?? null;

            if (!$name || !$nisn || !$className) {
                $failed[] = "Baris $rowNum: Nama, NISN, dan Kelas wajib diisi.";
                continue;
            }

            $rfidUid = ($rfidUid !== null && $rfidUid !== '') ? strtoupper($rfidUid) : null;
            $existing = Student::where('nisn', $nisn)->first();

            // Pastikan RFID UID tidak bentrok dengan siswa lain (kecuali siswa dengan NISN ini sendiri)
            if ($rfidUid) {
                $rfidConflict = Student::where('rfid_uid', $rfidUid)
                    ->when($existing, fn ($q) => $q->where('id', '!=', $existing->id))
                    ->exists();
                if ($rfidConflict) {
                    $failed[] = "Baris $rowNum (RFID $rfidUid): RFID UID sudah dipakai murid lain.";
                    continue;
                }
            }

            $payload = [
                'name' => $name,
                'nisn' => $nisn,
                'class_name' => $className,
                'rfid_uid' => $rfidUid,
                'parent_whatsapp' => $parentWhatsapp ? trim((string) $parentWhatsapp) : null,
            ];

            if ($existing) {
                $existing->update($payload);
                $updated++;
            } else {
                Student::create($payload);
                $imported++;
            }
        }

        $parts = [];
        if ($imported > 0) $parts[] = "$imported murid baru ditambahkan";
        if ($updated > 0) $parts[] = "$updated murid diperbarui";
        $summary = $parts ? implode(', ', $parts) . '.' : 'Tidak ada data yang diimpor.';

        return response()->json([
            'status' => 'success',
            'message' => $summary,
            'failed' => $failed
        ]);
    }

    public function attendanceTrend()
    {
        $days = collect(range(6, 0))->map(function ($daysAgo) {
            $date = Carbon::today()->subDays($daysAgo);

            $present = Attendance::whereDate('scanned_at', $date)
                ->where('type', 'in')
                ->where('status', 'present')
                ->count();

            $late = Attendance::whereDate('scanned_at', $date)
                ->where('type', 'in')
                ->where('status', 'late')
                ->count();

            return [
                'date'      => $date->locale('id')->isoFormat('ddd'),
                'full_date' => $date->format('Y-m-d'),
                'present'   => $present,
                'late'      => $late,
            ];
        });

        return response()->json($days);
    }

    // ── Face Enroll ───────────────────────────────────────────────────────────

    /**
     * POST /api/students/{student}/enroll-face
     * Upload foto referensi wajah siswa untuk pose tertentu (front, left, right).
     */
    public function enrollFace(Request $request, \App\Models\Student $student)
    {
        $request->validate([
            'pose'          => 'nullable|in:front,left,right',
            'photo'         => 'required_without:captured_path|image|mimes:jpeg,png,jpg|max:5120',
            'captured_path' => 'required_without:photo|string',
        ]);

        $pose   = $request->input('pose', 'front');
        $dir    = "faces/{$student->id}";
        $disk   = \Illuminate\Support\Facades\Storage::disk('public');
        $photos = is_array($student->reference_photos) ? $student->reference_photos : [];

        // Migrate legacy single photo into 'front' slot if not yet tracked
        if ($student->reference_photo_path && empty($photos['front'])) {
            $photos['front'] = $student->reference_photo_path;
        }

        $targetPath = "{$dir}/{$pose}.jpg";

        if ($request->hasFile('photo')) {
            if (!empty($photos[$pose]) && $photos[$pose] !== $targetPath && $disk->exists($photos[$pose])) {
                $disk->delete($photos[$pose]);
            }
            $path = $request->file('photo')->storeAs($dir, "{$pose}.jpg", 'public');
        } else {
            $capturedPath = $request->input('captured_path');
            if (!str_starts_with($capturedPath, 'enroll_temp/') || !$disk->exists($capturedPath)) {
                return response()->json(['message' => 'Foto hasil tangkapan ESP32-CAM tidak ditemukan atau kedaluwarsa'], 422);
            }
            $disk->makeDirectory($dir);
            $disk->put($targetPath, $disk->get($capturedPath));
            $disk->delete($capturedPath);
            $path = $targetPath;
        }

        $photos[$pose] = $path;
        $primaryPath   = $photos['front'] ?? reset($photos) ?: null;

        $student->update([
            'reference_photos'     => $photos,
            'reference_photo_path' => $primaryPath,
        ]);

        return response()->json([
            'message'             => "Foto referensi wajah ({$pose}) berhasil disimpan",
            'student'             => $student->name,
            'pose'                => $pose,
            'reference_photos'    => $photos,
            'reference_photo_url' => asset('storage/' . $path),
        ]);
    }

    /**
     * DELETE /api/students/{student}/enroll-face
     * Hapus foto referensi wajah siswa (per pose atau seluruhnya).
     */
    public function deleteEnrolledFace(Request $request, \App\Models\Student $student)
    {
        $disk   = \Illuminate\Support\Facades\Storage::disk('public');
        $pose   = $request->query('pose');
        $photos = is_array($student->reference_photos) ? $student->reference_photos : [];

        if ($pose && in_array($pose, ['front', 'left', 'right'], true)) {
            if (!empty($photos[$pose]) && $disk->exists($photos[$pose])) {
                $disk->delete($photos[$pose]);
            }
            unset($photos[$pose]);
            $primaryPath = $photos['front'] ?? reset($photos) ?: null;

            $student->update([
                'reference_photos'     => empty($photos) ? null : $photos,
                'reference_photo_path' => $primaryPath,
            ]);

            return response()->json([
                'message'          => "Foto referensi ({$pose}) dihapus",
                'reference_photos' => $photos,
            ]);
        }

        foreach ($student->getReferencePhotosList() as $path) {
            if ($disk->exists($path)) {
                $disk->delete($path);
            }
        }

        $student->update([
            'reference_photos'     => null,
            'reference_photo_path' => null,
        ]);

        return response()->json(['message' => 'Semua foto referensi wajah dihapus']);
    }

    /**
     * POST /api/students/enroll-cam-request
     * Aktifkan mode tangkap foto enroll pada perangkat ESP32-CAM selama 60 detik.
     */
    public function requestCamCapture(Request $request)
    {
        $request->validate(['device_id' => 'required|exists:devices,id']);
        $deviceId = $request->input('device_id');

        \Illuminate\Support\Facades\Cache::forget("last_cam_capture_{$deviceId}");
        \Illuminate\Support\Facades\Cache::put("enroll_capture_mode_{$deviceId}", true, 60);

        return response()->json(['message' => 'Menunggu foto dari ESP32-CAM...']);
    }

    /**
     * POST /api/students/register-card-request
     * Aktifkan mode daftar kartu RFID pada perangkat selama 60 detik
     * agar tap kartu tidak mencatat absensi & memberi feedback interaktif di LCD.
     */
    public function requestCardScan(Request $request)
    {
        $request->validate(['device_id' => 'required|exists:devices,id']);
        $deviceId = $request->input('device_id');

        \Illuminate\Support\Facades\Cache::forget("last_scanned_rfid_{$deviceId}");
        \Illuminate\Support\Facades\Cache::forget('last_scanned_rfid');
        \Illuminate\Support\Facades\Cache::put("register_card_mode_{$deviceId}", true, 60);

        return response()->json(['message' => 'Menunggu tap kartu untuk pendaftaran...']);
    }

    /**
     * GET /api/students/enroll-cam-latest
     * Ambil foto terbaru yang ditangkap oleh ESP32-CAM untuk enroll.
     */
    public function getLatestCamCapture(Request $request)
    {
        $deviceId = $request->query('device_id');
        if (!$deviceId) {
            return response()->json(['capture' => null]);
        }

        return response()->json([
            'capture' => \Illuminate\Support\Facades\Cache::get("last_cam_capture_{$deviceId}"),
        ]);
    }
}
