<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class NotificationService
{
    /**
     * Send WhatsApp message via Fonnte API
     */
    public function sendWhatsApp(string $phoneNumber, string $message): bool
    {
        $token = config('services.fonnte.token');

        if (!$token) {
            Log::warning('Fonnte token not configured. Skipping WhatsApp notification.');
            return false;
        }

        try {
            $response = Http::withHeaders([
                'Authorization' => $token,
            ])->post('https://api.fonnte.com/send', [
                'target'  => $phoneNumber,
                'message' => $message,
                'countryCode' => '62',
            ]);

            if (!$response->ok()) {
                Log::error('Fonnte API error', ['response' => $response->body()]);
                return false;
            }

            return true;
        } catch (\Exception $e) {
            Log::error('Fonnte API exception', ['error' => $e->getMessage()]);
            return false;
        }
    }

    /**
     * Send Telegram message via Telegram Bot API
     */
    public function sendTelegram(string $chatId, string $message): bool
    {
        $token = config('services.telegram.bot_token');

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
