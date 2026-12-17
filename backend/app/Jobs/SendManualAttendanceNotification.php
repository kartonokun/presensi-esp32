<?php

namespace App\Jobs;

use App\Models\AttendanceAuditLog;
use App\Models\MessageDeliveryLog;
use App\Models\Setting;
use App\Services\NotificationService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class SendManualAttendanceNotification implements ShouldQueue
{
    use Queueable, InteractsWithQueue, SerializesModels;

    public int $tries = 2;

    public function __construct(public int $auditLogId)
    {
    }

    public static function statusLabel(string $status): string
    {
        return match ($status) {
            'sick'            => '🤒 SAKIT',
            'excused'         => '📝 IZIN',
            'absent'          => '❌ ALPA',
            'early_leave'     => '🏠 PULANG CEPAT',
            'school_duty'     => '🏫 TUGAS SEKOLAH',
            'remote_learning' => '💻 PEMBELAJARAN JARAK JAUH (PJJ)',
            'policy_exempt'   => '🏫 PRESENSI DIGITAL TIDAK DILAKUKAN (KEBIJAKAN SEKOLAH)',
            'late'            => '⚠️ TERLAMBAT',
            default           => '✅ HADIR',
        };
    }

    public function handle(NotificationService $notificationService): void
    {
        $log = AttendanceAuditLog::with(['student', 'attendance'])->find($this->auditLogId);
        if (!$log || !$log->student) {
            return;
        }

        $student = $log->student;
        if (Setting::get('whatsapp_enabled', '1') === '0') {
            $log->update(['wa_status' => 'skipped']);
            return;
        }
        $waProvider = Setting::get('wa_provider') ?? config('services.whatsapp.provider', 'fonnte');
        if (empty($student->parent_whatsapp)) {
            $log->update(['wa_status' => 'skipped']);
            MessageDeliveryLog::create([
                'student_id'        => $student->id,
                'attendance_id'     => $log->attendance_id,
                'channel'           => 'whatsapp',
                'provider'          => $waProvider,
                'recipient'         => '-',
                'student_name'      => $student->name,
                'class_name'        => $student->class_name,
                'attendance_status' => $log->new_status,
                'source'            => 'manual',
                'message_preview'   => null,
                'status'            => 'skipped',
                'response_detail'   => 'Nomor WhatsApp orang tua kosong',
                'sent_at'           => now(),
            ]);
            return;
        }

        // Prevent duplicate notifications on re-processing / retries
        if ($log->wa_status === 'sent') {
            return;
        }
        $dedupKey = $log->wa_dedup_key ?: "wa_manual_{$log->student_id}_{$log->attendance_date->format('Y-m-d')}_{$log->new_status}";
        if (!Cache::add("sent_{$dedupKey}", true, now()->addMinutes(10))) {
            $log->update(['wa_status' => 'skipped']);
            return;
        }

        $statusLabel = self::statusLabel($log->new_status);
        $jenisLabel = ($log->attendance?->type === 'out') ? 'PRESENSI PULANG' : 'PRESENSI MASUK';
        $eventTime = ($log->actual_checkout_at ?? $log->attendance?->scanned_at ?? $log->created_at ?? now())
            ->setTimezone('Asia/Jakarta')
            ->format('d/m/Y H:i');
        $reason = trim((string) ($log->notes ?: '-'));

        $message = "📋 *INFO PRESENSI MANUAL*\n\n"
            . "Yth. Orang Tua/Wali dari *{$student->name}*\n\n"
            . "🏫 Kelas: {$student->class_name}\n"
            . "🚪 Jenis: {$jenisLabel}\n"
            . "📌 Status: {$statusLabel}\n"
            . "🕐 Waktu: {$eventTime} WIB\n"
            . "👮 Petugas: {$log->officer_name}\n"
            . "📝 Keterangan: {$reason}\n\n"
            . "_Pesan ini dikirim otomatis oleh sistem presensi SMKN 3 Pandeglang._";

        try {
            $ok = $notificationService->sendWhatsApp($student->parent_whatsapp, $message);
            $log->update(['wa_status' => $ok ? 'sent' : 'failed']);
            MessageDeliveryLog::create([
                'student_id'        => $student->id,
                'attendance_id'     => $log->attendance_id,
                'channel'           => 'whatsapp',
                'provider'          => $waProvider,
                'recipient'         => $student->parent_whatsapp,
                'student_name'      => $student->name,
                'class_name'        => $student->class_name,
                'attendance_status' => $log->new_status,
                'source'            => 'manual',
                'message_preview'   => $message,
                'status'            => $ok ? 'sent' : 'failed',
                'response_detail'   => $ok ? "Terkirim via {$waProvider} (Presensi Manual)" : 'Gagal mengirim ke gateway WhatsApp',
                'sent_at'           => now(),
            ]);
        } catch (\Throwable $e) {
            Log::error('[WA Manual] Gagal mengirim notifikasi', [
                'audit_log_id' => $log->id,
                'error'        => $e->getMessage(),
            ]);
            $log->update(['wa_status' => 'failed']);
            MessageDeliveryLog::create([
                'student_id'        => $student->id,
                'attendance_id'     => $log->attendance_id,
                'channel'           => 'whatsapp',
                'provider'          => $waProvider,
                'recipient'         => $student->parent_whatsapp,
                'student_name'      => $student->name,
                'class_name'        => $student->class_name,
                'attendance_status' => $log->new_status,
                'source'            => 'manual',
                'message_preview'   => $message,
                'status'            => 'failed',
                'response_detail'   => $e->getMessage(),
                'sent_at'           => now(),
            ]);
        }
    }
}
