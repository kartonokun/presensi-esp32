<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Setting;
use Illuminate\Http\Request;

class SettingController extends Controller
{
    // ── General settings (non-secret) ───────────────────────────────

    public function index()
    {
        return response()->json([
            'school_name'    => Setting::get('school_name', 'SMK Negeri 1 Contoh'),
            'time_in'        => Setting::get('time_in', '07:00'),
            'time_out'       => Setting::get('time_out', '15:00'),
            'late_tolerance' => Setting::get('late_tolerance', '15'),
            'timezone'       => Setting::get('timezone', 'Asia/Jakarta'),
        ]);
    }

    public function update(Request $request)
    {
        $validated = $request->validate([
            'school_name'    => 'nullable|string|max:255',
            'time_in'        => 'nullable|string',
            'time_out'       => 'nullable|string',
            'late_tolerance' => 'nullable|numeric|min:0|max:120',
            'timezone'       => 'nullable|string',
        ]);

        foreach ($validated as $key => $value) {
            Setting::set($key, $value, false);
        }

        return response()->json(['message' => 'Pengaturan berhasil diperbarui']);
    }

    // ── API Keys (secret, encrypted at rest) ────────────────────────

    /**
     * Definition of all API key fields managed by the UI.
     * key      → DB key
     * label    → human-readable name
     * group    → which integration group
     */
    private const API_KEYS = [
        // WhatsApp Provider
        ['key' => 'wa_provider',            'label' => 'WhatsApp Provider',     'group' => 'whatsapp', 'secret' => false, 'type' => 'select', 'options' => ['fonnte' => 'Fonnte (Pihak Ketiga)', 'official' => 'WA Official (Meta Cloud API)'], 'desc' => 'Pilih layanan pengiriman pesan WhatsApp'],
        // Fonnte
        ['key' => 'fonnte_token',           'label' => 'Fonnte Token',          'group' => 'whatsapp', 'desc' => 'Dapatkan token dari panel.fonnte.com > Device', 'provider' => 'fonnte'],
        ['key' => 'fonnte_sender',          'label' => 'Nomor Pengirim WA',     'group' => 'whatsapp', 'desc' => 'Nomor WhatsApp Anda yang terdaftar di Fonnte', 'provider' => 'fonnte'],
        // WA Official (Meta Cloud API)
        ['key' => 'wa_official_token',      'label' => 'WA Cloud API Token',    'group' => 'whatsapp', 'desc' => 'Permanent token dari Meta Business Suite > WhatsApp > API Setup', 'provider' => 'official'],
        ['key' => 'wa_official_phone_id',   'label' => 'Phone Number ID',       'group' => 'whatsapp', 'desc' => 'ID nomor telepon bisnis dari dashboard Meta', 'provider' => 'official'],
        // Telegram
        ['key' => 'telegram_bot_token',    'label' => 'Telegram Bot Token',    'group' => 'telegram', 'desc' => 'Token bot dari @BotFather'],
        ['key' => 'telegram_chat_id',      'label' => 'Telegram Chat ID',      'group' => 'telegram', 'desc' => 'ID User/Grup tujuan untuk menerima notifikasi absensi'],
        // Gemini AI
        ['key' => 'gemini_api_key',        'label' => 'Gemini API Key',        'group' => 'ai',       'desc' => 'Dapatkan secara gratis dari aistudio.google.com/app/apikey'],
        // OpenRouter Fallback AI
        ['key' => 'openrouter_api_key',    'label' => 'OpenRouter API Key',    'group' => 'ai',       'desc' => 'Dapatkan secara gratis dari openrouter.ai (fallback untuk Gemini)'],
        // Security / CAPTCHA
        ['key' => 'captcha_provider',       'label' => 'Provider CAPTCHA',      'group' => 'security', 'secret' => false, 'type' => 'select', 'options' => ['none' => 'Nonaktifkan', 'recaptcha' => 'Google reCAPTCHA v2', 'turnstile' => 'Cloudflare Turnstile'], 'desc' => 'Amankan halaman login dari bot'],
        ['key' => 'captcha_site_key',       'label' => 'Site Key / Public Key', 'group' => 'security', 'secret' => false, 'desc' => 'Kunci publik untuk frontend'],
        ['key' => 'captcha_secret_key',     'label' => 'Secret Key',            'group' => 'security', 'desc' => 'Kunci rahasia untuk validasi backend'],
        // Email SMTP & Resend
        ['key' => 'mail_provider',         'label' => 'Email Provider',        'group' => 'email', 'secret' => false, 'type' => 'select', 'options' => ['smtp' => 'SMTP Biasa', 'resend' => 'Resend.com'], 'desc' => 'Pilih provider pengiriman email'],
        ['key' => 'resend_api_key',        'label' => 'Resend API Key',        'group' => 'email', 'desc' => 'Masukkan API Key dari resend.com'],
        ['key' => 'mail_host',             'label' => 'SMTP Host',             'group' => 'email', 'secret' => false, 'desc' => 'Contoh: smtp.gmail.com'],
        ['key' => 'mail_port',             'label' => 'SMTP Port',             'group' => 'email', 'secret' => false, 'desc' => 'Biasanya 465, 587, atau 25'],
        ['key' => 'mail_username',         'label' => 'SMTP Username',         'group' => 'email', 'secret' => false, 'desc' => 'Alamat email pengirim SMTP'],
        ['key' => 'mail_password',         'label' => 'SMTP Password',         'group' => 'email', 'desc' => 'Password atau App Password email'],
        ['key' => 'mail_from_address',     'label' => 'From Address',          'group' => 'email', 'secret' => false, 'desc' => 'Alamat email yang ditampilkan sebagai pengirim'],
        ['key' => 'mail_from_name',        'label' => 'From Name',             'group' => 'email', 'secret' => false, 'desc' => 'Nama instansi/sekolah (cth: Admin Presensi)'],
    ];

    /**
     * GET /api/settings/api-keys
     * Returns masked values (safe for frontend).
     */
    public function apiKeys()
    {
        $result = [];
        foreach (self::API_KEYS as $field) {
            $isSecret = $field['secret'] ?? true;
            $result[$field['key']] = [
                'label'     => $field['label'],
                'group'     => $field['group'],
                'desc'      => $field['desc'] ?? '',
                'type'      => $field['type'] ?? 'text',
                'options'   => $field['options'] ?? null,
                'provider'  => $field['provider'] ?? null,
                'is_secret' => $isSecret,
                'is_set'    => (bool) Setting::where('key', $field['key'])->whereNotNull('value')->exists(),
                // For secret fields: return masked value. For non-secret: return plain value.
                'masked'    => $isSecret
                    ? Setting::masked($field['key'])
                    : Setting::get($field['key']),
            ];
        }

        return response()->json($result);
    }

    /**
     * POST /api/settings/api-keys
     * Accepts new values; only updates fields that are non-empty in the request.
     */
    public function updateApiKeys(Request $request)
    {
        $allowedKeys = array_column(self::API_KEYS, 'key');

        foreach ($allowedKeys as $key) {
            $value = $request->input($key);
            // Skip if not provided or is a masked placeholder
            if ($value === null || $value === '' || str_starts_with($value, '•')) {
                continue;
            }

            // Find definition to determine if secret
            $def      = collect(self::API_KEYS)->firstWhere('key', $key);
            $isSecret = $def['secret'] ?? true;

            Setting::set($key, $value, $isSecret);
        }

        // Invalidate the settings cache so AppServiceProvider picks up new values on next request
        \Illuminate\Support\Facades\Cache::forget('app.settings');

        return response()->json(['message' => 'Kunci API berhasil disimpan dan dienkripsi.']);
    }

    /**
     * GET /api/settings/public
     * Returns public configuration like school name and CAPTCHA setup
     */
    public function publicConfig()
    {
        return response()->json([
            'school_name'      => Setting::get('school_name', 'Sistem Absensi'),
            'captcha_provider' => Setting::get('captcha_provider', 'none'),
            'captcha_site_key' => Setting::get('captcha_site_key', ''),
        ]);
    }
}
