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
                
                // All settings are cached for 10 minutes to avoid a DB query on every request.
                // The cache is invalidated from SettingController::updateApiKeys() when the admin saves.
                $settings = \Illuminate\Support\Facades\Cache::remember('app.settings', 600, function () {
                    return \App\Models\Setting::all()->pluck('value', 'key')->toArray();
                });

                $get = fn($key, $default = null) => $settings[$key] ?? $default;

                // Mail Settings (Switch between SMTP and Resend based on provider choice)
                $mailProvider = $get('mail_provider', 'smtp');
                
                if ($mailProvider === 'resend' && ($resendKey = $get('resend_api_key'))) {
                    config([
                        'mail.mailers.smtp.host'       => 'smtp.resend.com',
                        'mail.mailers.smtp.port'       => 465,
                        'mail.mailers.smtp.encryption' => 'ssl',
                        'mail.mailers.smtp.username'   => 'resend',
                        'mail.mailers.smtp.password'   => $resendKey,
                    ]);
                } else {
                    if ($host = $get('mail_host'))     config(['mail.mailers.smtp.host'     => $host]);
                    if ($port = $get('mail_port'))     config(['mail.mailers.smtp.port'     => $port]);
                    if ($user = $get('mail_username')) config(['mail.mailers.smtp.username' => $user]);
                    if ($pass = $get('mail_password')) config(['mail.mailers.smtp.password' => $pass]);
                }
                
                // Mail From (Used for both SMTP and Resend)
                if ($fromAddr = $get('mail_from_address')) config(['mail.from.address' => $fromAddr]);
                if ($fromName = $get('mail_from_name'))    config(['mail.from.name'    => $fromName]);
                
                // Gemini Settings
                if ($geminiKey = $get('gemini_api_key')) config(['services.gemini.api_key' => $geminiKey]);

                // Telegram Settings
                if ($teleToken = $get('telegram_bot_token')) config(['services.telegram.bot_token' => $teleToken]);
                if ($teleChat  = $get('telegram_chat_id'))   config(['services.telegram.chat_id'   => $teleChat]);

                // WhatsApp Settings (Provider, Fonnte, WA Official)
                $waProvider = $get('wa_provider', 'fonnte');
                config(['services.whatsapp.provider' => $waProvider]);

                if ($fonnteToken  = $get('fonnte_token'))          config(['services.fonnte.token'               => $fonnteToken]);
                if ($fonnteSender = $get('fonnte_sender'))         config(['services.fonnte.sender'              => $fonnteSender]);
                if ($waToken      = $get('wa_official_token'))     config(['services.whatsapp.official_token'    => $waToken]);
                if ($waPhoneId    = $get('wa_official_phone_id'))  config(['services.whatsapp.official_phone_id' => $waPhoneId]);
            }
        } catch (\Exception $e) {
            // Silently ignore if DB is not ready (e.g. during composer install or initial migrations)
        }
    }
}
