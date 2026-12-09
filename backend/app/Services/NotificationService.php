<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class NotificationService
{
    /**
     * Send WhatsApp message (Routes to configured provider)
     */
    public function sendWhatsApp(string $phoneNumber, string $message): bool
    {
        if (\App\Models\Setting::get('whatsapp_enabled', '1') === '0') {
            Log::info('WhatsApp integration is turned OFF. Skipping.');
            return false;
        }

        $provider = \App\Models\Setting::get('wa_provider') ?? config('services.whatsapp.provider', 'fonnte');

        if ($provider === 'official') {
            return $this->sendViaWaOfficial($phoneNumber, $message);
        }

        return $this->sendViaFonnte($phoneNumber, $message);
    }

    private function sendViaFonnte(string $phoneNumber, string $message): bool
    {
        // Prioritize DB settings, fallback to config/env
        $token = \App\Models\Setting::get('fonnte_token') ?? config('services.fonnte.token');

        if (!$token) {
            Log::warning('Fonnte token not configured. Skipping WhatsApp notification.');
            return false;
        }

        $cleanPhone = preg_replace('/[^0-9]/', '', $phoneNumber);
        if (!$cleanPhone) {
            Log::warning('Invalid phone number for Fonnte.', ['phone' => $phoneNumber]);
            return false;
        }

        try {
            $response = Http::timeout(15)->withHeaders([
                'Authorization' => $token,
            ])->post('https://api.fonnte.com/send', [
                'target'      => $cleanPhone,
                'message'     => $message,
                'countryCode' => '62',
            ]);

            $body = $response->json();
            if (!$response->ok() || (is_array($body) && ($body['status'] ?? true) === false)) {
                Log::error('Fonnte API error', ['status' => $response->status(), 'response' => $response->body()]);
                return false;
            }

            return true;
        } catch (\Exception $e) {
            Log::error('Fonnte API exception', ['error' => $e->getMessage()]);
            return false;
        }
    }

    private function sendViaWaOfficial(string $phoneNumber, string $message): bool
    {
        // Prioritize DB settings, fallback to config/env
        $token = \App\Models\Setting::get('wa_official_token') ?? config('services.whatsapp.official_token');
        $phoneId = \App\Models\Setting::get('wa_official_phone_id') ?? config('services.whatsapp.official_phone_id');

        if (!$token || !$phoneId) {
            Log::warning('WA Official credentials not configured. Skipping notification.');
            return false;
        }

        // Format phone number to international format without + (e.g. 62812...)
        $phoneNumber = preg_replace('/[^0-9]/', '', $phoneNumber);
        if (str_starts_with($phoneNumber, '0')) {
            $phoneNumber = '62' . substr($phoneNumber, 1);
        }

        try {
            $response = Http::withToken($token)->post("https://graph.facebook.com/v19.0/{$phoneId}/messages", [
                'messaging_product' => 'whatsapp',
                'to' => $phoneNumber,
                'type' => 'text',
                'text' => [
                    'body' => $message
                ]
            ]);

            if (!$response->ok()) {
                Log::error('WA Official API error', ['response' => $response->body()]);
                return false;
            }

            return true;
        } catch (\Exception $e) {
            Log::error('WA Official API exception', ['error' => $e->getMessage()]);
            return false;
        }
    }

    /**
     * Send Telegram message via Telegram Bot API
     */
    public function sendTelegram(string $chatId, string $message): bool
    {
        if (\App\Models\Setting::get('telegram_enabled', '1') === '0') {
            Log::info('Telegram integration is turned OFF. Skipping.');
            return false;
        }

        // Prioritize DB settings, fallback to config/env
        $token = \App\Models\Setting::get('telegram_bot_token') ?? config('services.telegram.bot_token');

        if (!$token) {
            Log::warning('Telegram bot token not configured. Skipping Telegram notification.');
            return false;
        }

        try {
            $response = Http::post("https://api.telegram.org/bot{$token}/sendMessage", [
                'chat_id'    => $chatId,
                'text'       => $message,
                'parse_mode' => 'Markdown',
            ]);

            if (!$response->ok()) {
                Log::error('Telegram API error', ['response' => $response->body()]);
                return false;
            }

            return true;
        } catch (\Exception $e) {
            Log::error('Telegram API exception', ['error' => $e->getMessage()]);
            return false;
        }
    }
}
