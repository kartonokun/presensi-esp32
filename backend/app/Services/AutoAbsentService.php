<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\MessageDeliveryLog;
use App\Models\Setting;
use App\Models\Student;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class AutoAbsentService
{
    public function __construct(
        protected SchoolCalendarService $calendarService,
        protected NotificationService $notificationService
    ) {}

    /**
     * Automatically mark students without check-in today as 'absent' (Alpa)
     * once the current time passes time_in + late_tolerance on an effective school day,
     * and immediately notify parents via WhatsApp + log to MessageDeliveryLog.
     */
    public function processTodayAbsent(?Carbon $nowOverride = null, bool $force = false): array
    {
        $timezone = Setting::get('timezone', 'Asia/Jakarta');
        $now = $nowOverride ? $nowOverride->copy()->timezone($timezone) : Carbon::now($timezone);
        $today = $now->copy()->startOfDay();
        $todayStr = $today->format('Y-m-d');

        // Skip non-effective days (weekly holidays & special school holidays)
        if (!$this->calendarService->isEffectiveSchoolDay($today)) {
            return ['processed' => 0, 'reason' => 'holiday'];
        }

        $timeInStr = substr(trim((string) Setting::get('time_in', '07:00')), 0, 5) ?: '07:00';
        $lateTolerance = (int) Setting::get('late_tolerance', '15');
        $deadline = Carbon::createFromFormat('Y-m-d H:i', "{$todayStr} {$timeInStr}", $timezone)
            ->addMinutes($lateTolerance);

        if ($now->lessThanOrEqualTo($deadline)) {
            return ['processed' => 0, 'reason' => 'before_deadline'];
        }

        // Throttle concurrent page loads to once every 30s unless forced (e.g. artisan/test)
        if (!$force && !Cache::add("auto_absent_throttle_{$todayStr}", true, 30)) {
            return ['processed' => 0, 'reason' => 'throttled'];
        }

        $dayStart = $today->copy()->startOfDay();
        $dayEnd = $today->copy()->endOfDay();

        $recordedStudentIds = Attendance::whereBetween('scanned_at', [$dayStart, $dayEnd])
            ->where('type', 'in')
            ->pluck('student_id')
            ->unique()
            ->all();

        $missingStudents = Student::whereNotIn('id', $recordedStudentIds)
            ->orderBy('id')
            ->get();

        if ($missingStudents->isEmpty()) {
            return ['processed' => 0, 'reason' => 'none_missing'];
        }

        $deadlineLabel = $deadline->format('H:i');
        $dateLabel = $now->format('d/m/Y');
        $waEnabled = Setting::get('whatsapp_enabled', '1') !== '0';
        $waProvider = Setting::get('wa_provider') ?? config('services.whatsapp.provider', 'fonnte');
        $processed = 0;

        foreach ($missingStudents as $student) {
            // Re-check inside loop to avoid duplicate creation under concurrent requests
            $exists = Attendance::where('student_id', $student->id)
                ->whereBetween('scanned_at', [$dayStart, $dayEnd])
                ->where('type', 'in')
                ->exists();
            if ($exists) {
                continue;
            }

            $attendance = Attendance::create([
                'student_id'   => $student->id,
                'device_id'    => null,
                'type'         => 'in',
                'status'       => 'absent',
                'source'       => 'auto_absent',
                'officer_name' => 'Sistem Otomatis',
                'notes'        => "Otomatis Alpa (melewati batas toleransi keterlambatan {$deadlineLabel} WIB)",
                'scanned_at'   => $now->copy(),
            ]);
            $processed++;

            if (!$waEnabled) {
                continue;
            }

            if (empty($student->parent_whatsapp)) {
                MessageDeliveryLog::create([
                    'student_id'        => $student->id,
                    'attendance_id'     => $attendance->id,
                    'channel'           => 'whatsapp',
                    'provider'          => $waProvider,
                    'recipient'         => '-',
                    'student_name'      => $student->name,
                    'class_name'        => $student->class_name,
                    'attendance_status' => 'absent',
                    'source'            => 'auto_absent',
                    'message_preview'   => null,
                    'status'            => 'skipped',
                    'response_detail'   => 'Nomor WhatsApp orang tua kosong',
                    'sent_at'           => now(),
                ]);
                continue;
            }

            $dedupKey = "sent_wa_absent_{$student->id}_{$todayStr}";
            if (!Cache::add($dedupKey, true, now()->endOfDay())) {
                continue;
            }

            $message = "📋 *INFO KETIDAKHADIRAN (ALPA)*\n\n"
                . "Yth. Orang Tua/Wali dari *{$student->name}*\n\n"
                . "🏫 Kelas: {$student->class_name}\n"
                . "📌 Status: ❌ ALPA (Belum melakukan presensi)\n"
                . "📅 Tanggal: {$dateLabel}\n"
                . "⏰ Batas Toleransi: {$deadlineLabel} WIB\n\n"
                . "_Jika berhalangan hadir (Sakit/Izin), silakan hubungi wali kelas atau pihak sekolah._";

            try {
                $ok = $this->notificationService->sendWhatsApp($student->parent_whatsapp, $message);
                MessageDeliveryLog::create([
                    'student_id'        => $student->id,
                    'attendance_id'     => $attendance->id,
                    'channel'           => 'whatsapp',
                    'provider'          => $waProvider,
                    'recipient'         => $student->parent_whatsapp,
                    'student_name'      => $student->name,
                    'class_name'        => $student->class_name,
                    'attendance_status' => 'absent',
                    'source'            => 'auto_absent',
                    'message_preview'   => $message,
                    'status'            => $ok ? 'sent' : 'failed',
                    'response_detail'   => $ok
                        ? "Terkirim via {$waProvider} (Alpa Otomatis)"
                        : 'Gagal mengirim ke gateway WhatsApp',
                    'sent_at'           => now(),
                ]);
            } catch (\Throwable $e) {
                Log::error('[AutoAbsent] Gagal kirim WA alpa', [
                    'student_id' => $student->id,
                    'error'      => $e->getMessage(),
                ]);
                MessageDeliveryLog::create([
                    'student_id'        => $student->id,
                    'attendance_id'     => $attendance->id,
                    'channel'           => 'whatsapp',
                    'provider'          => $waProvider,
                    'recipient'         => $student->parent_whatsapp,
                    'student_name'      => $student->name,
                    'class_name'        => $student->class_name,
                    'attendance_status' => 'absent',
                    'source'            => 'auto_absent',
                    'message_preview'   => $message,
                    'status'            => 'failed',
                    'response_detail'   => $e->getMessage(),
                    'sent_at'           => now(),
                ]);
            }
        }

        if ($processed > 0) {
            Cache::forget('dashboard_stats_overall');
            Cache::forget("attendance_today_{$todayStr}");
            Cache::increment('attendance_cache_version');
        }

        return ['processed' => $processed, 'reason' => 'ok'];
    }
}
