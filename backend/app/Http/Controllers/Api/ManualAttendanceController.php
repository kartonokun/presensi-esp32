<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\SendManualAttendanceNotification;
use App\Models\Attendance;
use App\Models\AttendanceAuditLog;
use App\Models\Setting;
use App\Models\Student;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ManualAttendanceController extends Controller
{
    public const MANUAL_STATUSES = ['present', 'late', 'sick', 'excused', 'absent', 'early_leave', 'school_duty', 'remote_learning', 'policy_exempt'];
    public const MASS_STATUSES = ['present', 'sick', 'excused', 'absent', 'late', 'early_leave', 'school_duty', 'remote_learning', 'policy_exempt'];
    public const PRESENT_STATUSES = ['present', 'late', 'early_leave', 'school_duty', 'remote_learning', 'policy_exempt'];

    public function index(Request $request)
    {
        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        $date = $request->input('date', Carbon::today($timezone)->format('Y-m-d'));
        if ($date === Carbon::today($timezone)->format('Y-m-d')) {
            app(\App\Services\AutoAbsentService::class)->processTodayAbsent();
        }
        $dayStart = Carbon::parse($date, $timezone)->startOfDay();
        $dayEnd = Carbon::parse($date, $timezone)->endOfDay();

        $calendarService = app(\App\Services\SchoolCalendarService::class);
        $dateDetails = $calendarService->getCalendarEvents(Carbon::parse($date, $timezone));
        $isHoliday = (bool) ($dateDetails['is_holiday'] ?? false);
        $holidayNames = collect($dateDetails['special_holidays'] ?? [])->pluck('name')->filter()->values()->all();
        if (empty($holidayNames) && !empty($dateDetails['weekly_holiday_name'])) {
            $holidayNames = [$dateDetails['weekly_holiday_name']];
        }
        $holidayName = $isHoliday ? (implode(', ', $holidayNames) ?: 'Hari Libur') : null;

        // Dynamic summary across all students for the selected date
        $totalStudents = Student::count();
        $dayAttendances = Attendance::whereBetween('scanned_at', [$dayStart, $dayEnd])
            ->get(['id', 'student_id', 'type', 'status', 'source', 'scanned_at', 'actual_checkout_at', 'officer_name', 'notes']);

        $inByStudent = [];
        $outByStudent = [];
        foreach ($dayAttendances as $att) {
            if ($att->type === 'in') {
                $inByStudent[$att->student_id] = $att;
            } elseif ($att->type === 'out') {
                $outByStudent[$att->student_id] = $att;
            }
        }

        $statusByStudent = [];
        foreach ($dayAttendances as $att) {
            if ($att->type === 'out' && in_array($att->status, ['early_leave', 'policy_exempt'], true)) {
                $statusByStudent[$att->student_id] = $att->status;
            } elseif ($att->type === 'in' || !isset($statusByStudent[$att->student_id])) {
                $statusByStudent[$att->student_id] = $att->status;
            }
        }

        $hadirCount = 0;
        $terlambatCount = 0;
        $belumPresensiCount = 0;
        $belumPresensiPulangCount = 0;
        $sakitCount = 0;
        $izinCount = 0;
        $alpaCount = 0;
        foreach (Student::pluck('id') as $sid) {
            $st = $statusByStudent[$sid] ?? null;
            if ($st === null) {
                if (!$isHoliday) {
                    $belumPresensiCount++;
                }
            } elseif (in_array($st, self::PRESENT_STATUSES, true)) {
                $hadirCount++;
                if ($st === 'late') {
                    $terlambatCount++;
                }
                if (!isset($outByStudent[$sid])) {
                    $belumPresensiPulangCount++;
                }
            } elseif ($st === 'sick') {
                $sakitCount++;
            } elseif ($st === 'excused') {
                $izinCount++;
            } elseif ($st === 'absent') {
                $alpaCount++;
            } else {
                if (!$isHoliday) {
                    $belumPresensiCount++;
                }
            }
        }
        $tidakHadirCount = $sakitCount + $izinCount + $alpaCount + $belumPresensiCount;
        $attendanceRate = $totalStudents > 0 ? round(($hadirCount / $totalStudents) * 100, 1) : 0;

        // Filtered & sorted student list (across all pages)
        $query = $this->buildStudentQuery($request);
        $students = $query->orderBy('class_name')->orderBy('name')->get();

        $allRows = $students->map(function ($student) use ($inByStudent, $outByStudent, $timezone, $isHoliday) {
            $in = $inByStudent[$student->id] ?? null;
            $out = $outByStudent[$student->id] ?? null;

            $effectiveStatus = ($out && in_array($out->status, ['early_leave', 'policy_exempt'], true))
                ? $out->status
                : ($in->status ?? ($out->status ?? ($isHoliday ? 'holiday' : 'unrecorded')));

            $source = $out?->source ?? $in?->source ?? null;

            return [
                'student_id'   => $student->id,
                'name'         => $student->name,
                'nisn'         => $student->nisn,
                'class_name'   => $student->class_name,
                'check_in_at'  => $in && $in->scanned_at && in_array($in->status, self::PRESENT_STATUSES, true)
                    ? Carbon::parse($in->scanned_at)->timezone($timezone)->format('H:i:s')
                    : null,
                'check_out_at' => $out && ($out->actual_checkout_at || $out->scanned_at)
                    ? Carbon::parse($out->actual_checkout_at ?? $out->scanned_at)->timezone($timezone)->format('H:i:s')
                    : null,
                'status'       => $effectiveStatus,
                'source'       => $source,
                'officer_name' => $out?->officer_name ?? $in?->officer_name ?? null,
                'notes'        => $out?->notes ?? $in?->notes ?? null,
            ];
        })->all();

        $sortField = $request->input('sort');
        $sortDir = strtolower((string) $request->input('dir', 'asc')) === 'desc' ? 'desc' : 'asc';
        if (in_array($sortField, ['name', 'nisn', 'class_name', 'check_in_at', 'check_out_at', 'status'], true)) {
            usort($allRows, function ($a, $b) use ($sortField, $sortDir) {
                $va = $a[$sortField] ?? null;
                $vb = $b[$sortField] ?? null;
                // Keep empty check-in/check-out times at the bottom regardless of direction
                if (in_array($sortField, ['check_in_at', 'check_out_at'], true)) {
                    if ($va === null && $vb === null) return strcmp((string) $a['name'], (string) $b['name']);
                    if ($va === null) return 1;
                    if ($vb === null) return -1;
                }
                $cmp = strnatcasecmp((string) $va, (string) $vb);
                return $sortDir === 'desc' ? -$cmp : $cmp;
            });
        }

        $perPage = 25;
        $total = count($allRows);
        $lastPage = max(1, (int) ceil($total / $perPage));
        $page = min(max(1, (int) $request->input('page', 1)), $lastPage);
        $rows = array_slice($allRows, ($page - 1) * $perPage, $perPage);

        $classes = Student::query()
            ->whereNotNull('class_name')
            ->whereRaw("TRIM(class_name) != ''")
            ->selectRaw('TRIM(class_name) as class_name')
            ->distinct()
            ->orderBy('class_name')
            ->pluck('class_name')
            ->values();

        $recentLogs = AttendanceAuditLog::with('student:id,name,class_name')
            ->orderByDesc('id')
            ->take(15)
            ->get();

        return response()->json([
            'date'         => $date,
            'is_holiday'   => $isHoliday,
            'holiday_name' => $holidayName,
            'summary'      => [
                'hadir'                 => $hadirCount,
                'terlambat'             => $terlambatCount,
                'belum_presensi'        => $isHoliday ? 0 : $belumPresensiCount,
                'belum_presensi_pulang' => $isHoliday ? 0 : $belumPresensiPulangCount,
                'sakit'                 => $sakitCount,
                'izin'            => $izinCount,
                'alpa'            => $alpaCount,
                'tidak_hadir'     => $tidakHadirCount,
                'total_students'  => $totalStudents,
                'attendance_rate' => $attendanceRate,
            ],
            'classes'      => $classes,
            'recent_logs'  => $recentLogs,
            'data'         => $rows,
            'current_page' => $page,
            'last_page'    => $lastPage,
            'total'        => $total,
        ]);
    }

    public function export(Request $request)
    {
        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        $date = $request->input('date', Carbon::today($timezone)->format('Y-m-d'));
        $dayStart = Carbon::parse($date, $timezone)->startOfDay();
        $dayEnd = Carbon::parse($date, $timezone)->endOfDay();

        $calendarService = app(\App\Services\SchoolCalendarService::class);
        $dateDetails = $calendarService->getCalendarEvents(Carbon::parse($date, $timezone));
        $isHoliday = (bool) ($dateDetails['is_holiday'] ?? false);
        $holidayNames = collect($dateDetails['special_holidays'] ?? [])->pluck('name')->filter()->values()->all();
        if (empty($holidayNames) && !empty($dateDetails['weekly_holiday_name'])) {
            $holidayNames = [$dateDetails['weekly_holiday_name']];
        }
        $holidayName = $isHoliday ? (implode(', ', $holidayNames) ?: 'Hari Libur') : null;

        $dayAttendances = Attendance::whereBetween('scanned_at', [$dayStart, $dayEnd])
            ->get(['student_id', 'type', 'status', 'source', 'scanned_at', 'actual_checkout_at', 'officer_name', 'notes']);

        $inByStudent = [];
        $outByStudent = [];
        foreach ($dayAttendances as $att) {
            if ($att->type === 'in') {
                $inByStudent[$att->student_id] = $att;
            } elseif ($att->type === 'out') {
                $outByStudent[$att->student_id] = $att;
            }
        }

        $statusLabels = [
            'present'         => 'HADIR',
            'late'            => 'TERLAMBAT',
            'sick'            => 'SAKIT',
            'excused'         => 'IZIN',
            'early_leave'     => 'PULANG CEPAT',
            'school_duty'     => 'TUGAS SEKOLAH',
            'remote_learning' => 'PJJ',
            'policy_exempt'   => 'KEBIJAKAN SEKOLAH',
            'absent'          => 'ALPA',
            'unrecorded'      => 'BELUM PRESENSI',
        ];

        $students = $this->buildStudentQuery($request)->orderBy('class_name')->orderBy('name')->get();
        $rows = [['No', 'Nama Murid', 'NISN', 'Kelas', 'Jam Presensi Masuk', 'Jam Presensi Pulang', 'Status', 'Sumber', 'Petugas', 'Keterangan']];

        foreach ($students as $i => $student) {
            $in = $inByStudent[$student->id] ?? null;
            $out = $outByStudent[$student->id] ?? null;
            $effectiveStatus = ($out && $out->status === 'early_leave')
                ? 'early_leave'
                : ($in->status ?? 'unrecorded');

            $checkIn = $in && $in->scanned_at && in_array($in->status, ['present', 'late', 'early_leave'], true)
                ? Carbon::parse($in->scanned_at)->timezone($timezone)->format('H:i:s') . ' WIB'
                : '-';
            $checkOut = $out && ($out->actual_checkout_at || $out->scanned_at)
                ? Carbon::parse($out->actual_checkout_at ?? $out->scanned_at)->timezone($timezone)->format('H:i:s') . ' WIB'
                : '-';
            $source = $out?->source ?? $in?->source ?? null;

            $rows[] = [
                $i + 1,
                $student->name,
                $student->nisn,
                $student->class_name,
                $checkIn,
                $checkOut,
                $statusLabels[$effectiveStatus] ?? strtoupper($effectiveStatus),
                $source ? ($source === 'iot' ? 'RFID/IoT' : 'Manual') : '-',
                $out?->officer_name ?? $in?->officer_name ?? '-',
                $out?->notes ?? $in?->notes ?? '-',
            ];
        }

        $format = strtolower($request->input('format', 'csv'));
        $baseName = "presensi_manual_{$date}";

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

    private function buildStudentQuery(Request $request)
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
            $grade = strtoupper($request->grade);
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

        if ($request->filled('class_name') && $request->class_name !== 'all') {
            $normalized = strtoupper(trim($request->class_name));
            $query->whereRaw('TRIM(UPPER(class_name)) = ?', [$normalized]);
        }

        return $query;
    }

    public function correct(Request $request)
    {
        $validated = $request->validate([
            'student_id'           => 'required|exists:students,id',
            'date'                 => 'required|date',
            'attendance_type'      => 'nullable|in:in,out',
            'status'               => 'required|in:' . implode(',', self::MANUAL_STATUSES),
            'officer_name'         => 'required|string|max:120',
            'notes'                => 'nullable|string|max:1000',
            'actual_time'          => 'nullable|date_format:H:i',
            'actual_checkout_time' => 'nullable|date_format:H:i',
        ]);

        $student = Student::findOrFail($validated['student_id']);
        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        $attendanceType = $validated['attendance_type'] ?? ($validated['status'] === 'early_leave' ? 'out' : 'in');
        $actualTime = $validated['actual_time'] ?? $validated['actual_checkout_time'] ?? null;

        $auditLog = DB::transaction(function () use ($student, $validated, $request, $timezone, $attendanceType, $actualTime) {
            return $this->applyManualStatusForStudent(
                $student,
                $validated['date'],
                $validated['status'],
                $validated['officer_name'],
                $validated['notes'] ?? null,
                $actualTime,
                'single_correction',
                $request->user()?->id,
                $timezone,
                'single_' . Str::uuid(),
                $attendanceType
            );
        });

        $shouldSkipOutNotif = false;
        if ($attendanceType === 'out') {
            $dayStart = Carbon::parse($validated['date'], $timezone)->startOfDay();
            $dayEnd = Carbon::parse($validated['date'], $timezone)->endOfDay();
            $morningStatus = Attendance::where('student_id', $student->id)
                ->whereBetween('scanned_at', [$dayStart, $dayEnd])
                ->where('type', 'in')
                ->value('status');
            $shouldSkipOutNotif = in_array($morningStatus, ['sick', 'excused', 'absent'], true);
        }

        if ($shouldSkipOutNotif) {
            $auditLog->update(['wa_status' => 'skipped']);
        } else {
            SendManualAttendanceNotification::dispatchSync($auditLog->id);
        }
        $this->clearDashboardCaches($validated['date']);

        return response()->json([
            'status'  => 'success',
            'message' => "Presensi {$student->name} berhasil diperbarui.",
            'log'     => $auditLog->fresh('student:id,name,class_name'),
        ]);
    }

    public function massUpdate(Request $request)
    {
        $validated = $request->validate([
            'date'                 => 'required|date',
            'attendance_type'      => 'nullable|in:in,out',
            'status'               => 'required|in:' . implode(',', self::MASS_STATUSES),
            'officer_name'         => 'required|string|max:120',
            'notes'                => 'required|string|max:1000',
            'actual_time'          => 'nullable|date_format:H:i',
            'actual_checkout_time' => 'nullable|date_format:H:i',
        ]);

        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        $batchId = (string) Str::uuid();
        $students = Student::orderBy('id')->get();
        $attendanceType = $validated['attendance_type'] ?? ($validated['status'] === 'early_leave' ? 'out' : 'in');
        $actualTime = $validated['actual_time'] ?? $validated['actual_checkout_time'] ?? null;

        $dayStart = Carbon::parse($validated['date'], $timezone)->startOfDay();
        $dayEnd = Carbon::parse($validated['date'], $timezone)->endOfDay();
        $absentMorningIds = [];
        if ($attendanceType === 'out') {
            // Murid yang sakit, izin, atau alpa tidak diberi presensi pulang & tidak dikirimi notif sore
            $absentMorningIds = Attendance::whereBetween('scanned_at', [$dayStart, $dayEnd])
                ->where('type', 'in')
                ->whereIn('status', ['sick', 'excused', 'absent'])
                ->pluck('student_id')
                ->all();
        }

        $auditLogs = DB::transaction(function () use ($students, $validated, $request, $timezone, $batchId, $attendanceType, $actualTime, $absentMorningIds) {
            $logs = [];
            foreach ($students as $student) {
                if ($attendanceType === 'out' && in_array($student->id, $absentMorningIds, true)) {
                    continue;
                }
                $logs[] = $this->applyManualStatusForStudent(
                    $student,
                    $validated['date'],
                    $validated['status'],
                    $validated['officer_name'],
                    $validated['notes'],
                    $actualTime,
                    'mass_attendance',
                    $request->user()?->id,
                    $timezone,
                    "mass_{$batchId}_{$student->id}",
                    $attendanceType
                );
            }
            return $logs;
        });

        foreach ($auditLogs as $log) {
            SendManualAttendanceNotification::dispatchSync($log->id);
        }

        $this->clearDashboardCaches($validated['date']);

        $skippedCount = $attendanceType === 'out' ? count($absentMorningIds) : 0;
        $msg = 'Presensi massal berhasil diterapkan kepada ' . count($auditLogs) . ' murid.';
        if ($skippedCount > 0) {
            $msg .= " ({$skippedCount} murid Sakit/Izin/Alpa dilewati).";
        }

        return response()->json([
            'status'        => 'success',
            'updated_count' => count($auditLogs),
            'skipped_count' => $skippedCount,
            'message'       => $msg,
        ]);
    }

    private function applyManualStatusForStudent(
        Student $student,
        string $date,
        string $newStatus,
        string $officerName,
        ?string $notes,
        ?string $actualTime,
        string $action,
        ?int $userId,
        string $timezone,
        string $dedupKey,
        ?string $attendanceType = null
    ): AttendanceAuditLog {
        $dayStart = Carbon::parse($date, $timezone)->startOfDay();
        $dayEnd = Carbon::parse($date, $timezone)->endOfDay();

        $calendarService = app(\App\Services\SchoolCalendarService::class);
        $dateDetails = $calendarService->getCalendarEvents(Carbon::parse($date, $timezone));
        $isHoliday = (bool) ($dateDetails['is_holiday'] ?? false);
        $holidayNames = collect($dateDetails['special_holidays'] ?? [])->pluck('name')->filter()->values()->all();
        if (empty($holidayNames) && !empty($dateDetails['weekly_holiday_name'])) {
            $holidayNames = [$dateDetails['weekly_holiday_name']];
        }
        $holidayName = $isHoliday ? (implode(', ', $holidayNames) ?: 'Hari Libur') : null;

        $existingIn = Attendance::where('student_id', $student->id)
            ->whereBetween('scanned_at', [$dayStart, $dayEnd])
            ->where('type', 'in')
            ->first();

        $existingOut = Attendance::where('student_id', $student->id)
            ->whereBetween('scanned_at', [$dayStart, $dayEnd])
            ->where('type', 'out')
            ->first();

        $previousStatus = ($existingOut && in_array($existingOut->status, ['early_leave', 'policy_exempt'], true))
            ? $existingOut->status
            : ($existingIn->status ?? 'unrecorded');

        $effectiveType = $attendanceType ?? ($newStatus === 'early_leave' ? 'out' : 'in');
        $actualCheckoutAt = null;
        $timeStr = $actualTime ?: Carbon::now($timezone)->format('H:i');
        $eventDateTime = Carbon::parse("{$date} {$timeStr}:00", $timezone);

        if ($effectiveType === 'out') {
            $actualCheckoutAt = $eventDateTime;

            // Preserve existing 'in' record completely; record checkout in 'out' record
            if ($existingOut) {
                $existingOut->update([
                    'status'             => $newStatus,
                    'source'             => $existingOut->device_id ? $existingOut->source : 'manual',
                    'officer_name'       => $officerName,
                    'notes'              => $notes,
                    'actual_checkout_at' => $actualCheckoutAt,
                    'scanned_at'         => $existingOut->device_id ? $existingOut->scanned_at : $actualCheckoutAt,
                    'updated_by'         => $userId,
                ]);
                $attendance = $existingOut;
            } else {
                $attendance = Attendance::create([
                    'student_id'         => $student->id,
                    'device_id'          => null,
                    'type'               => 'out',
                    'status'             => $newStatus,
                    'source'             => 'manual',
                    'officer_name'       => $officerName,
                    'notes'              => $notes,
                    'actual_checkout_at' => $actualCheckoutAt,
                    'updated_by'         => $userId,
                    'scanned_at'         => $actualCheckoutAt,
                ]);
            }
        } else {
            if ($existingIn) {
                // Keep IoT device_id untouched; update scanned_at if explicit actualTime provided on manual record
                $existingIn->update([
                    'status'       => $newStatus,
                    'source'       => $existingIn->device_id ? ($existingIn->source ?: 'iot') : 'manual',
                    'officer_name' => $officerName,
                    'notes'        => $notes,
                    'scanned_at'   => ($actualTime && !$existingIn->device_id) ? $eventDateTime : $existingIn->scanned_at,
                    'updated_by'   => $userId,
                ]);
                $attendance = $existingIn;
            } else {
                $attendance = Attendance::create([
                    'student_id'   => $student->id,
                    'device_id'    => null,
                    'type'         => 'in',
                    'status'       => $newStatus,
                    'source'       => 'manual',
                    'officer_name' => $officerName,
                    'notes'        => $notes,
                    'updated_by'   => $userId,
                    'scanned_at'   => $eventDateTime,
                ]);
            }
        }

        return AttendanceAuditLog::create([
            'attendance_id'      => $attendance->id,
            'student_id'         => $student->id,
            'user_id'            => $userId,
            'attendance_date'    => $date,
            'action'             => $action,
            'previous_status'    => $previousStatus,
            'new_status'         => $newStatus,
            'officer_name'       => $officerName,
            'notes'              => $notes,
            'actual_checkout_at' => $actualCheckoutAt,
            'wa_status'          => 'pending',
            'wa_dedup_key'       => $dedupKey,
        ]);
    }

    private function clearDashboardCaches(string $date): void
    {
        Cache::forget('dashboard_stats_overall');
        Cache::forget('attendance_today_' . $date);
        Cache::increment('attendance_cache_version');
    }
}
