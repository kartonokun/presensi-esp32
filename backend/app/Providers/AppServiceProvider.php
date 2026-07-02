<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        try {
            // Check if DB and settings table exist to prevent errors during initial migrate
            if (\Illuminate\Support\Facades\Schema::hasTable('settings')) {
                
                // Mail Settings (Switch between SMTP and Resend based on provider choice)
                $mailProvider = \App\Models\Setting::get('mail_provider', 'smtp');
                
                if ($mailProvider === 'resend' && ($resendKey = \App\Models\Setting::get('resend_api_key'))) {
                    config([
                        'mail.mailers.smtp.host' => 'smtp.resend.com',
                        'mail.mailers.smtp.port' => 465,
                        'mail.mailers.smtp.encryption' => 'ssl',
                        'mail.mailers.smtp.username' => 'resend',
                        'mail.mailers.smtp.password' => $resendKey,
                    ]);
                } else {
                    if ($host = \App\Models\Setting::get('mail_host')) config(['mail.mailers.smtp.host' => $host]);
                    if ($port = \App\Models\Setting::get('mail_port')) config(['mail.mailers.smtp.port' => $port]);
                    if ($user = \App\Models\Setting::get('mail_username')) config(['mail.mailers.smtp.username' => $user]);
                    if ($pass = \App\Models\Setting::get('mail_password')) config(['mail.mailers.smtp.password' => $pass]);
                }
                
                // Mail From (Used for both SMTP and Resend)
                if ($fromAddr = \App\Models\Setting::get('mail_from_address')) config(['mail.from.address' => $fromAddr]);
                if ($fromName = \App\Models\Setting::get('mail_from_name')) config(['mail.from.name' => $fromName]);
                
                // Gemini Settings
                if ($geminiKey = \App\Models\Setting::get('gemini_api_key')) config(['services.gemini.api_key' => $geminiKey]);

                // Telegram Settings
                if ($teleToken = \App\Models\Setting::get('telegram_bot_token')) config(['services.telegram.bot_token' => $teleToken]);
                if ($teleChat = \App\Models\Setting::get('telegram_chat_id')) config(['services.telegram.chat_id' => $teleChat]);

                // WhatsApp Settings (Provider, Fonnte, WA Official)
                $waProvider = \App\Models\Setting::get('wa_provider', 'fonnte');
                config(['services.whatsapp.provider' => $waProvider]);

                if ($fonnteToken = \App\Models\Setting::get('fonnte_token')) config(['services.fonnte.token' => $fonnteToken]);
                if ($fonnteSender = \App\Models\Setting::get('fonnte_sender')) config(['services.fonnte.sender' => $fonnteSender]);

                if ($waOfficialToken = \App\Models\Setting::get('wa_official_token')) config(['services.whatsapp.official_token' => $waOfficialToken]);
                if ($waOfficialPhoneId = \App\Models\Setting::get('wa_official_phone_id')) config(['services.whatsapp.official_phone_id' => $waOfficialPhoneId]);
            }
        } catch (\Exception $e) {
            // Silently ignore if DB is not ready (e.g. during composer install or initial migrations)
        }
    }
}
