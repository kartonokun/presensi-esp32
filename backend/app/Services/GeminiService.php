<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class GeminiService
{
    private const GEMINI_MODELS = [
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-3-flash',
        'gemini-3.1-flash-lite',
        'gemini-3.5-flash',
    ];

    private const OPENROUTER_MODELS = [
        'google/gemini-2.0-flash-exp:free',
        'meta-llama/llama-3.2-3b-instruct:free',
        'mistralai/mistral-7b-instruct:free',
    ];

    public function generateRecommendation(array $data): string
    {
        // Cek apakah AI diaktifkan di setting
        if (\App\Models\Setting::get('ai_enabled') === '0' || \App\Models\Setting::get('ai_api_enabled', '1') === '0') {
            return "⚠️ Analisis AI sedang dinonaktifkan.";
        }

        $prompt = $this->buildPrompt($data);

        $geminiResult = $this->tryGemini($prompt);
        if ($geminiResult !== null) {
            return $this->sanitizeOutput($geminiResult);
        }

        Log::info('Gemini failed, trying OpenRouter fallback');
        $openrouterResult = $this->tryOpenRouter($prompt);
        if ($openrouterResult !== null) {
            return $this->sanitizeOutput($openrouterResult);
        }

        Log::error('Semua AI provider gagal');
        return "⚠️ Analisis AI tidak tersedia. Silakan konfigurasi Gemini API Key atau OpenRouter API Key di menu Pengaturan > Tab API Keys untuk mengaktifkan fitur Analitik AI.";
    }

    public function generateEvaluationNarrative(string $prompt): ?string
    {
        if (\App\Models\Setting::get('ai_enabled', '0') !== '1' || \App\Models\Setting::get('ai_api_enabled', '1') === '0') {
            return null;
        }

        $geminiResult = $this->tryGemini($prompt);
        if ($geminiResult !== null) {
            return $this->sanitizeOutput($geminiResult);
        }

        $openrouterResult = $this->tryOpenRouter($prompt);
        return $openrouterResult !== null ? $this->sanitizeOutput($openrouterResult) : null;
    }

    private function tryGemini(string $prompt): ?string
    {
        // Prioritize DB settings, fallback to config/env
        $rawSetting = \App\Models\Setting::where('key', 'gemini_api_key')->first();
        $apiKey = \App\Models\Setting::get('gemini_api_key') ?? config('services.gemini.api_key');
        
        Log::info("GeminiService Debug", [
            'key_exists' => !!$rawSetting,
            'is_secret' => $rawSetting->is_secret ?? 'N/A',
            'apiKey_decrypted' => !empty($apiKey) ? 'YES' : 'NO'
        ]);

        if (!$apiKey) {
            Log::warning('Gemini API key tidak dikonfigurasi');
            return null;
        }

        $primaryModel = config('services.gemini.model', 'gemini-2.0-flash');
        $modelsToTry = array_unique(array_merge([$primaryModel], self::GEMINI_MODELS));

        foreach ($modelsToTry as $model) {
            try {
                $response = Http::timeout(15)->post(
                    "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key={$apiKey}",
                    ['contents' => [['parts' => [['text' => $prompt]]]]]
                );

                if ($response->ok()) {
                    return $response->json()['candidates'][0]['content']['parts'][0]['text'] ?? 'Gagal memproses analisis AI.';
                }

                $statusCode = $response->status();
                Log::warning("Gemini {$model} gagal (HTTP {$statusCode})");
                continue; // Try next Gemini model before falling back to OpenRouter

            } catch (\Exception $e) {
                Log::warning("Gemini {$model} exception: " . $e->getMessage());
                continue;
            }
        }

        return null;
    }

    private function tryOpenRouter(string $prompt): ?string
    {
        // Prioritize DB settings, fallback to config/env
        $apiKey = \App\Models\Setting::get('openrouter_api_key') ?? config('services.openrouter.api_key');
        if (!$apiKey) {
            Log::warning('OpenRouter API key tidak dikonfigurasi, skipping fallback');
            return null;
        }

        foreach (self::OPENROUTER_MODELS as $model) {
            try {
                $response = Http::timeout(15)->withHeaders([
                    'Authorization' => "Bearer {$apiKey}",
                    'HTTP-Referer' => config('app.url', 'http://localhost'),
                ])->post('https://openrouter.ai/api/v1/chat/completions', [
                    'model' => $model,
                    'messages' => [['role' => 'user', 'content' => $prompt]],
                    'temperature' => 0.7,
                    'max_tokens' => 1000,
                ]);

                if ($response->ok()) {
                    $resData = $response->json();
                    $content = $resData['choices'][0]['message']['content'] ?? null;
                    if ($content) return $content;
                }

                $statusCode = $response->status();
                Log::warning("OpenRouter {$model} gagal (HTTP {$statusCode})");

                if (in_array($statusCode, [429, 503])) continue;
            } catch (\Exception $e) {
                Log::warning("OpenRouter {$model} exception: " . $e->getMessage());
                continue;
            }
        }

        return null;
    }

    private function sanitizeOutput(string $text): string
    {
        $text = preg_replace('/^#{1,6}\s*/m', '', $text);
        $text = str_replace(['*', '`'], '', $text);
        return trim((string) $text);
    }

    private function buildPrompt(array $data): string
    {
        $isHoliday = !empty($data['is_today_holiday']);
        $holidayName = $data['holiday_name'] ?? 'Hari Libur Sekolah';
        $holidayNote = $isHoliday
            ? "Status Hari Ini: HARI LIBUR ({$holidayName}) — Tidak ada KBM hari ini. Angka 0 hadir hari ini adalah NORMAL dan BUKAN Alpa/ketidakhadiran.\n"
            : "Status Hari Ini: HARI EFEKTIF SEKOLAH (KBM Aktif)\n";

        $dateLabel = $data['date'] ?? date('Y-m-d');
        $prompt = "Anda adalah asisten AI khusus Walikelas/Kesiswaan/BK di sekolah. Berikan analisis kehadiran dan rekomendasi singkat, padat, dan actionable untuk guru/wali kelas berdasarkan data AKTUAL pada tanggal {$dateLabel} (DILARANG mengarang angka di luar data ini):\n\n"
            . "Tanggal Analisis: {$dateLabel}\n"
            . $holidayNote
            . "Total Murid: " . ($data['total_students'] ?? 0) . "\n"
            . "Hadir Hari Ini: " . ($data['present_today'] ?? 0) . "\n"
            . "Terlambat Hari Ini: " . ($data['late_today'] ?? 0) . "\n"
            . "Izin / Sakit Hari Ini: " . ($data['excused_sick_today'] ?? 0) . "\n"
            . "Belum Presensi / Alpa Hari Ini: " . ($data['not_attended_today'] ?? 0) . "\n"
            . "Persentase Kehadiran Hari Ini: " . ($data['attendance_rate'] ?? 0) . "%\n"
            . "Murid kriteria perlu perhatian/pembinaan (< 81%):\n";

        if (empty($data['students_at_risk'])) {
            $prompt .= "- Tidak ada murid berisiko tinggi saat ini.\n";
        } else {
            foreach ($data['students_at_risk'] as $student) {
                $prompt .= "- {$student['name']} (Kelas {$student['class_name']}): Kehadiran {$student['attendance_rate']}%, Terlambat {$student['late_count']} kali.\n";
            }
        }

        return $prompt . "\nPENTING: Tulis dengan teks polos yang rapi menggunakan angka (1., 2.) atau tanda strip (-). DILARANG menggunakan simbol '#', '*', '**', atau backtick dalam jawaban. Gunakan istilah 'Walikelas/Kesiswaan/BK' dan 'Murid' (jangan gunakan 'Siswa/Peserta Didik'). Sebutkan nama murid secara spesifik jika ada yang membutuhkan pemanggilan orang tua atau pembinaan wali kelas. Gunakan bahasa Indonesia.";
    }
}
