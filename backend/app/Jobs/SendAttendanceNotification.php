<?php

namespace App\Jobs;

use App\Models\Attendance;
use App\Models\MessageDeliveryLog;
use App\Models\Setting;
use App\Services\NotificationService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class SendAttendanceNotification implements ShouldQueue
{
    use Queueable, SerializesModels;

    public int $tries = 3;

    public function __construct(public Attendance $attendance)
    {
        $this->attendance = $attendance->loadMissing(['student', 'device']);
    }

    public function handle(NotificationService $notificationService): void
    {
        $student = $this->attendance->student;
        $device  = $this->attendance->device;
        $type    = $this->attendance->type === 'in' ? 'MASUK' : 'PULANG';
        $status  = match ($this->attendance->status) {
            'late'    => '⚠️ TERLAMBAT',
            'excused' => '📝 IZIN',
            default   => '✅ HADIR',
        };
        $time = $this->attendance->scanned_at->setTimezone('Asia/Jakarta')->format('H:i');
        $date = $this->attendance->scanned_at->setTimezone('Asia/Jakarta')->format('d M Y');
        $photoPath = $device?->type === 'esp32_cam' ? $this->attendance->photo_path : null;
        $photoUrl  = $device?->type === 'esp32_cam' ? $this->attendance->photo_url : null;
        $photoLine = $photoUrl ? "📸 Foto Bukti: {$photoUrl}\n" : '';

        $message = "📋 *INFO PRESENSI*\n\n"
            . "Yth. Orang Tua/Wali dari *{$student->name}*\n\n"
            . "🏫 Kelas: {$student->class_name}\n"
            . "📌 Status: {$status}\n"
            . "🚪 Jenis: PRESENSI {$type}\n"
            . "🕐 Waktu: {$time} WIB\n"
            . "📅 Tanggal: {$date}\n"
            . $photoLine . "\n"
            . "_Pesan ini dikirim otomatis oleh sistem presensi sekolah._";

        // ── WhatsApp ke orang tua (hanya jika integrasi WhatsApp AKTIF/ON) ────
        $waProvider = Setting::get('wa_provider') ?? config('services.whatsapp.provider', 'fonnte');
        $waEnabled = Setting::get('whatsapp_enabled', '1') !== '0';
        if ($waEnabled && $student && $student->parent_whatsapp) {

            $sent = false;
            $detail = null;
            if ($photoUrl && $this->shouldSendPhotoToWa()) {
                $photoError = null;
                $sent = $this->sendFonnteWithPhoto($student->parent_whatsapp, $message, $photoUrl, $photoPath, $notificationService, $photoError);
                if ($sent) {
                    $detail = 'Terkirim via Fonnte (dengan lampiran foto)';
                } else {
                    $sent = $notificationService->sendWhatsApp($student->parent_whatsapp, $message);
                    $detail = $sent
                        ? 'Terkirim via Fonnte (teks fallback)'
                        : ('Gagal kirim foto & teks: ' . ($photoError ?: 'cek token/device Fonnte'));
                }
            } else {
                $sent = $notificationService->sendWhatsApp($student->parent_whatsapp, $message);
                $detail = $sent ? "Terkirim via {$waProvider}" : 'Gagal mengirim ke gateway WhatsApp (cek token/kredensial)';
            }

            MessageDeliveryLog::create([
                'student_id'        => $student->id,
                'attendance_id'     => $this->attendance->id,
                'channel'           => 'whatsapp',
                'provider'          => $waProvider,
                'recipient'         => $student->parent_whatsapp,
                'student_name'      => $student->name,
                'class_name'        => $student->class_name,
                'attendance_status' => $this->attendance->status,
                'source'            => $this->attendance->source ?? 'iot',
                'message_preview'   => $message,
                'status'            => $sent ? 'sent' : 'failed',
                'response_detail'   => $detail,
                'sent_at'           => now(),
            ]);
        } elseif ($waEnabled && $student) {
            MessageDeliveryLog::create([
                'student_id'        => $student->id,
                'attendance_id'     => $this->attendance->id,
                'channel'           => 'whatsapp',
                'provider'          => $waProvider,
                'recipient'         => '-',
                'student_name'      => $student->name,
                'class_name'        => $student->class_name,
                'attendance_status' => $this->attendance->status,
                'source'            => $this->attendance->source ?? 'iot',
                'message_preview'   => $message,
                'status'            => 'skipped',
                'response_detail'   => 'Nomor WhatsApp orang tua kosong',
                'sent_at'           => now(),
            ]);
        }

        // ── Telegram (hanya jika integrasi Telegram AKTIF/ON) ─────────────────
        if (Setting::get('telegram_enabled', '1') !== '0') {
            $adminChatId = Setting::get('telegram_chat_id');
            $tgTargets = array_unique(array_filter([
                $student?->parent_telegram_chat_id,
                $adminChatId,
            ]));
            foreach ($tgTargets as $chatId) {
                $tgOk = $notificationService->sendTelegram($chatId, $message);
                MessageDeliveryLog::create([
                    'student_id'        => $student?->id,
                    'attendance_id'     => $this->attendance->id,
                    'channel'           => 'telegram',
                    'provider'          => 'telegram',
                    'recipient'         => $chatId,
                    'student_name'      => $student?->name ?? '-',
                    'class_name'        => $student?->class_name,
                    'attendance_status' => $this->attendance->status,
                    'source'            => $this->attendance->source ?? 'iot',
                    'message_preview'   => $message,
                    'status'            => $tgOk ? 'sent' : 'failed',
                    'response_detail'   => $tgOk ? 'Terkirim via Telegram Bot' : 'Gagal mengirim via Telegram Bot',
                    'sent_at'           => now(),
                ]);
            }
        }
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /**
     * Kirim pesan WA + foto via Fonnte (upload file lokal jika server lokal/LAN,
     * atau lampirkan URL jika domain publik). Otomatis fallback ke teks jika gagal.
     */
    private function sendFonnteWithPhoto(string $phone, string $message, string $photoUrl, ?string $photoPath, NotificationService $notificationService, ?string &$errorReason = null): bool
    {
        $token = Setting::get('fonnte_token') ?? config('services.fonnte.token');
        if (!$token) {
            $errorReason = 'Fonnte token kosong';
            Log::warning('[WA] Fonnte token kosong, skip foto');
            return false;
        }

        $cleanPhone = preg_replace('/[^0-9]/', '', $phone);
        if (!$cleanPhone) {
            $errorReason = 'Nomor WA tidak valid';
            return false;
        }

        try {
            $isLocalUrl = (bool) preg_match('#^https?://(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)#i', $photoUrl);

            if ($isLocalUrl && $photoPath && Storage::disk('public')->exists($photoPath)) {
                $fullPath = Storage::disk('public')->path($photoPath);
                $response = Http::timeout(20)->withHeaders(['Authorization' => $token])
                    ->attach('file', file_get_contents($fullPath), basename($fullPath), ['Content-Type' => 'image/jpeg'])
                    ->post('https://api.fonnte.com/send', [
                        'target'      => $cleanPhone,
                        'message'     => $message,
                        'countryCode' => '62',
                    ]);
                Log::info('[WA] Fonnte file upload response', ['body' => $response->body()]);
            } elseif (!$isLocalUrl) {
                $response = Http::timeout(15)->withHeaders(['Authorization' => $token])
                    ->post('https://api.fonnte.com/send', [
                        'target'      => $cleanPhone,
                        'message'     => $message,
                        'url'         => $photoUrl,
                        'countryCode' => '62',
                    ]);
            } else {
                $errorReason = 'File foto tidak ditemukan di storage';
                return $notificationService->sendWhatsApp($cleanPhone, $message);
            }

            $body = $response->json();
            $ok = $response->ok() && (!is_array($body) || ($body['status'] ?? true) !== false);

            if (!$ok) {
                $errorReason = is_array($body) ? ($body['reason'] ?? $response->body()) : ('HTTP ' . $response->status());
                Log::warning('[WA] Fonnte dengan foto gagal, fallback teks', ['body' => $response->body()]);
                return false;
            }
            return true;
        } catch (\Exception $e) {
            $errorReason = $e->getMessage();
            Log::error('[WA] Fonnte exception', ['error' => $e->getMessage()]);
            return false;
        }
    }

    /**
     * Kirim foto ke WA hanya jika:
     * - provider WA adalah Fonnte (mendukung url attachment)
     * - Pengiriman foto WA diaktifkan di settings
     */
    private function shouldSendPhotoToWa(): bool
    {
        $provider = Setting::get('wa_provider') ?? config('services.whatsapp.provider', 'fonnte');
        // Hanya Fonnte yang mendukung lampiran URL secara langsung
        return $provider === 'fonnte';
    }
}
