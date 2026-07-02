<?php

namespace App\Jobs;

use App\Models\Attendance;
use App\Services\NotificationService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Bus\Queueable as BusQueueable;

class SendAttendanceNotification implements ShouldQueue
{
    use Queueable, SerializesModels;

    public int $tries = 3;

    public function __construct(public Attendance $attendance)
    {
        $this->attendance = $attendance->load('student');
    }

    public function handle(NotificationService $notificationService): void
    {
        $student = $this->attendance->student;
        $type = $this->attendance->type === 'in' ? 'MASUK' : 'PULANG';
        $status = match($this->attendance->status) {
            'late'    => '⚠️ TERLAMBAT',
            'excused' => '📝 IZIN',
            default   => '✅ HADIR',
        };
        $time = $this->attendance->scanned_at->setTimezone('Asia/Jakarta')->format('H:i');
        $date = $this->attendance->scanned_at->setTimezone('Asia/Jakarta')->format('d M Y');

        $message = "📋 *INFO ABSENSI*\n\n"
            . "Yth. Orang Tua/Wali dari *{$student->name}*\n\n"
            . "🏫 Kelas: {$student->class_name}\n"
            . "📌 Status: {$status}\n"
            . "🚪 Jenis: ABSEN {$type}\n"
            . "🕐 Waktu: {$time} WIB\n"
            . "📅 Tanggal: {$date}\n\n"
            . "_Pesan ini dikirim otomatis oleh sistem presensi sekolah._";

        // Send WhatsApp via Fonnte
        if ($student->parent_whatsapp) {
            $notificationService->sendWhatsApp($student->parent_whatsapp, $message);
        }

        // Send Telegram if chat ID is registered
        if ($student->parent_telegram_chat_id) {
            $notificationService->sendTelegram($student->parent_telegram_chat_id, $message);
        }
    }
}
