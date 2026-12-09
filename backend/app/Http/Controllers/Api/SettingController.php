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
            'ai_enabled'     => Setting::get('ai_enabled', '0'),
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
            'ai_enabled'     => 'nullable|in:0,1',
        ]);

        foreach ($validated as $key => $value) {
            Setting::set($key, $value, false);
        }

        \Illuminate\Support\Facades\Cache::forget('app.settings');
        \Illuminate\Support\Facades\Cache::forget('app_settings_scan');
        \Illuminate\Support\Facades\Cache::forget('ai_recommendation_data');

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
        // Face Recognition
        ['key' => 'face_recognition_enabled',   'label' => 'Aktifkan Face Recognition', 'group' => 'face', 'secret' => false, 'type' => 'select', 'options' => ['0' => 'Nonaktifkan', '1' => 'Aktifkan'], 'desc' => 'Verifikasi wajah siswa saat absen menggunakan foto dari ESP32-CAM'],
        ['key' => 'face_recognition_provider',  'label' => 'Provider',                  'group' => 'face', 'secret' => false, 'type' => 'select', 'options' => ['facepp' => 'Face++ (Megvii) — Gratis 10.000 req/bulan', 'luxand' => 'Luxand.cloud — Gratis 500 req/bulan (1 Token)'], 'desc' => 'Layanan AI pengenalan wajah yang digunakan'],
        ['key' => 'face_recognition_api_key',   'label' => 'Face++ API Key',            'group' => 'face', 'provider' => 'facepp', 'desc' => 'Daftar gratis di console.faceplusplus.com → dapatkan API Key'],
        ['key' => 'face_recognition_api_secret','label' => 'Face++ API Secret',         'group' => 'face', 'provider' => 'facepp', 'desc' => 'API Secret dari console.faceplusplus.com (rahasia, jangan dibagikan)'],
        ['key' => 'luxand_api_token',           'label' => 'Luxand API Token',          'group' => 'face', 'provider' => 'luxand', 'desc' => 'Daftar gratis di dashboard.luxand.cloud → salin API Token'],
        ['key' => 'face_recognition_threshold', 'label' => 'Threshold Confidence (%)', 'group' => 'face', 'secret' => false, 'desc' => 'Minimal kepercayaan kecocokan wajah (0-100). Default: 80. Semakin tinggi semakin ketat.'],
    ];

    private const GROUP_TOGGLE_KEYS = [
        'whatsapp' => ['key' => 'whatsapp_enabled', 'default' => '1'],
        'telegram' => ['key' => 'telegram_enabled', 'default' => '1'],
        'ai'       => ['key' => 'ai_api_enabled',   'default' => '1'],
        'email'    => ['key' => 'email_enabled',    'default' => '1'],
        'security' => ['key' => 'security_enabled', 'default' => '1'],
        'face'     => ['key' => 'face_recognition_enabled', 'default' => '0'],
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
            $toggleDef = self::GROUP_TOGGLE_KEYS[$field['group']] ?? null;
            $groupEnabled = $toggleDef
                ? Setting::get($toggleDef['key'], $toggleDef['default']) === '1'
                : true;

            $result[$field['key']] = [
                'label'         => $field['label'],
                'group'         => $field['group'],
                'group_enabled' => $groupEnabled,
                'desc'          => $field['desc'] ?? '',
                'type'          => $field['type'] ?? 'text',
                'options'       => $field['options'] ?? null,
                'provider'      => $field['provider'] ?? null,
                'is_secret'     => $isSecret,
                'is_set'        => (bool) Setting::where('key', $field['key'])->whereNotNull('value')->exists(),
                // For secret fields: return masked value. For non-secret: return plain value.
                'masked'        => $isSecret
                    ? Setting::masked($field['key'])
                    : Setting::get($field['key']),
            ];
        }

        return response()->json($result);
    }

    /**
     * POST /api/settings/toggle-group
     * Aktifkan atau nonaktifkan satu grup integrasi API Key (ON / OFF).
     */
    public function toggleApiKeyGroup(Request $request)
    {
        $validated = $request->validate([
            'group'   => 'required|in:whatsapp,telegram,ai,email,security,face',
            'enabled' => 'required|boolean',
        ]);

        $group = $validated['group'];
        $enabled = (bool) $validated['enabled'];
        $toggleDef = self::GROUP_TOGGLE_KEYS[$group];

        Setting::set($toggleDef['key'], $enabled ? '1' : '0', false);

        \Illuminate\Support\Facades\Cache::forget('app.settings');
        \Illuminate\Support\Facades\Cache::forget('app_settings_scan');
        \Illuminate\Support\Facades\Cache::forget('ai_recommendation_data');

        return response()->json([
            'group'   => $group,
            'enabled' => $enabled,
            'message' => 'Integrasi ' . strtoupper($group) . ($enabled ? ' diaktifkan (ON).' : ' dinonaktifkan (OFF).'),
        ]);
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
        \Illuminate\Support\Facades\Cache::forget('app_settings_scan');
        \Illuminate\Support\Facades\Cache::forget('ai_recommendation_data');

        return response()->json(['message' => 'Kunci API berhasil disimpan dan dienkripsi.']);
    }

    /**
     * GET /api/settings/public
     * Returns public configuration like school name and CAPTCHA setup
     */
    public function publicConfig()
    {
        $securityEnabled = Setting::get('security_enabled', '1') === '1';

        return response()->json([
            'school_name'      => Setting::get('school_name', 'Sistem Absensi'),
            'captcha_provider' => $securityEnabled ? Setting::get('captcha_provider', 'none') : 'none',
            'captcha_site_key' => $securityEnabled ? Setting::get('captcha_site_key', '') : '',
        ]);
    }

    /**
     * POST /api/settings/test-connection
     * Menguji koneksi API per grup integrasi menggunakan kunci yang tersimpan.
     */
    public function testApiKeyConnection(Request $request)
    {
        $validated = $request->validate([
            'group' => 'required|in:whatsapp,telegram,ai,email,security,face',
        ]);
        $group = $validated['group'];

        try {
            if ($group === 'whatsapp') {
                $provider = Setting::get('wa_provider') ?? config('services.whatsapp.provider', 'fonnte');
                if ($provider === 'official') {
                    $token = Setting::get('wa_official_token');
                    $phoneId = Setting::get('wa_official_phone_id');
                    if (!$token || !$phoneId) {
                        return response()->json(['ok' => false, 'message' => 'WA Cloud API Token atau Phone Number ID belum diisi.'], 422);
                    }
                    $res = \Illuminate\Support\Facades\Http::timeout(10)->withToken($token)
                        ->get("https://graph.facebook.com/v19.0/{$phoneId}");
                    if ($res->ok()) {
                        $name = $res->json('verified_name') ?? $res->json('display_phone_number') ?? 'Meta Cloud API';
                        return response()->json(['ok' => true, 'message' => "Terhubung ke WhatsApp Official ({$name})."]);
                    }
                    return response()->json(['ok' => false, 'message' => 'Gagal terhubung ke Meta Cloud API: HTTP ' . $res->status()], 422);
                }

                $token = Setting::get('fonnte_token') ?? config('services.fonnte.token');
                if (!$token) {
                    return response()->json(['ok' => false, 'message' => 'Fonnte Token belum disimpan.'], 422);
                }
                $res = \Illuminate\Support\Facades\Http::timeout(10)
                    ->withHeaders(['Authorization' => $token])
                    ->post('https://api.fonnte.com/device');
                $body = $res->json();
                if ($res->ok() && is_array($body) && ($body['status'] ?? false) === true) {
                    $deviceStatus = $body['device_status'] ?? 'connected';
                    $deviceNum = $body['device'] ?? '';
                    return response()->json([
                        'ok'      => true,
                        'message' => "Fonnte terhubung! Device {$deviceNum} ({$deviceStatus}).",
                    ]);
                }
                $reason = is_array($body) ? ($body['reason'] ?? 'Token tidak valid / perangkat belum terhubung') : ('HTTP ' . $res->status());
                return response()->json(['ok' => false, 'message' => "Fonnte gagal: {$reason}"], 422);
            }

            if ($group === 'telegram') {
                $token = Setting::get('telegram_bot_token');
                if (!$token) {
                    return response()->json(['ok' => false, 'message' => 'Telegram Bot Token belum disimpan.'], 422);
                }
                $res = \Illuminate\Support\Facades\Http::timeout(10)
                    ->get("https://api.telegram.org/bot{$token}/getMe");
                if ($res->ok() && $res->json('ok')) {
                    $username = $res->json('result.username') ?? 'Bot';
                    return response()->json(['ok' => true, 'message' => "Telegram Bot @{$username} aktif & terhubung."]);
                }
                return response()->json(['ok' => false, 'message' => 'Token Bot Telegram tidak valid.'], 422);
            }

            if ($group === 'ai') {
                $geminiKey = Setting::get('gemini_api_key');
                $openRouterKey = Setting::get('openrouter_api_key');
                if (!$geminiKey && !$openRouterKey) {
                    return response()->json(['ok' => false, 'message' => 'Gemini API Key / OpenRouter API Key belum disimpan.'], 422);
                }
                if ($geminiKey) {
                    $res = \Illuminate\Support\Facades\Http::timeout(10)
                        ->get("https://generativelanguage.googleapis.com/v1beta/models?key={$geminiKey}");
                    if ($res->ok()) {
                        return response()->json(['ok' => true, 'message' => 'Gemini AI API Key valid & terhubung.']);
                    }
                    if (!$openRouterKey) {
                        return response()->json(['ok' => false, 'message' => 'Gemini API Key ditolak (HTTP ' . $res->status() . ').'], 422);
                    }
                }
                $resOr = \Illuminate\Support\Facades\Http::timeout(10)->withToken($openRouterKey)
                    ->get('https://openrouter.ai/api/v1/auth/key');
                if ($resOr->ok()) {
                    return response()->json(['ok' => true, 'message' => 'OpenRouter AI API Key valid & terhubung.']);
                }
                return response()->json(['ok' => false, 'message' => 'API Key AI tidak valid.'], 422);
            }

            if ($group === 'face') {
                $provider = Setting::get('face_recognition_provider', 'facepp');
                if ($provider === 'luxand') {
                    $token = Setting::get('luxand_api_token');
                    if (!$token) {
                        return response()->json(['ok' => false, 'message' => 'Luxand API Token belum disimpan.'], 422);
                    }
                    $res = \Illuminate\Support\Facades\Http::timeout(10)->withHeaders(['token' => $token])
                        ->get('https://api.luxand.cloud/subject');
                    if ($res->ok()) {
                        return response()->json(['ok' => true, 'message' => 'Luxand Face Recognition terhubung.']);
                    }
                    return response()->json(['ok' => false, 'message' => 'Luxand Token tidak valid (HTTP ' . $res->status() . ').'], 422);
                }

                $apiKey = Setting::get('face_recognition_api_key');
                $apiSecret = Setting::get('face_recognition_api_secret');
                if (!$apiKey || !$apiSecret) {
                    return response()->json(['ok' => false, 'message' => 'Face++ API Key atau API Secret belum disimpan.'], 422);
                }
                $res = \Illuminate\Support\Facades\Http::timeout(10)->asForm()
                    ->post('https://api-us.faceplusplus.com/facepp/v3/detect', [
                        'api_key'    => $apiKey,
                        'api_secret' => $apiSecret,
                    ]);
                $errMsg = (string) $res->json('error_message');
                if (str_contains($errMsg, 'AUTHENTICATION_ERROR')) {
                    return response()->json(['ok' => false, 'message' => 'Face++ API Key / Secret salah.'], 422);
                }
                return response()->json(['ok' => true, 'message' => 'Kredensial Face++ valid & server merespons.']);
            }

            if ($group === 'email') {
                $provider = Setting::get('mail_provider', 'smtp');
                if ($provider === 'resend') {
                    $key = Setting::get('resend_api_key');
                    if (!$key) {
                        return response()->json(['ok' => false, 'message' => 'Resend API Key belum disimpan.'], 422);
                    }
                    $res = \Illuminate\Support\Facades\Http::timeout(10)->withToken($key)->get('https://api.resend.com/domains');
                    return $res->ok()
                        ? response()->json(['ok' => true, 'message' => 'Resend API Key valid & terhubung.'])
                        : response()->json(['ok' => false, 'message' => 'Resend API Key tidak valid.'], 422);
                }

                $host = Setting::get('mail_host');
                $port = (int) Setting::get('mail_port', 587);
                if (!$host) {
                    return response()->json(['ok' => false, 'message' => 'SMTP Host belum diisi.'], 422);
                }
                $fp = @fsockopen($host, $port, $errno, $errstr, 5);
                if ($fp) {
                    fclose($fp);
                    return response()->json(['ok' => true, 'message' => "SMTP {$host}:{$port} dapat dijangkau."]);
                }
                return response()->json(['ok' => false, 'message' => "Gagal koneksi SMTP {$host}:{$port} ({$errstr})."], 422);
            }

            // security
            $site = Setting::get('captcha_site_key');
            $secret = Setting::get('captcha_secret_key');
            if (!$site || !$secret) {
                return response()->json(['ok' => false, 'message' => 'Site Key atau Secret Key CAPTCHA belum diisi.'], 422);
            }
            return response()->json(['ok' => true, 'message' => 'Konfigurasi CAPTCHA lengkap & tersimpan.']);
        } catch (\Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Error koneksi: ' . $e->getMessage()], 422);
        }
    }
}
