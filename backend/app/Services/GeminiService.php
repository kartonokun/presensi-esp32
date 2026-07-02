<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class GeminiService
{
    public function generateRecommendation(array $data): string
    {
        $apiKey = config('services.gemini.api_key');
        $model = config('services.gemini.model', 'gemini-2.0-flash');

        if (!$apiKey) {
            return "Kunci API Gemini belum dikonfigurasi. Harap masuk ke menu Pengaturan > Tab Kunci API untuk mengonfigurasi Gemini API Key Anda agar fitur Analitik AI aktif.";
        }

        $prompt = "Anda adalah asisten AI khusus kesiswaan dan bimbingan konseling di sekolah. Berikan analisis kehadiran dan rekomendasi singkat, padat, dan actionable untuk guru berdasarkan data berikut:\n\n"
            . "Total Siswa: " . ($data['total_students'] ?? 0) . "\n"
            . "Hadir Hari Ini: " . ($data['present_today'] ?? 0) . "\n"
            . "Terlambat Hari Ini: " . ($data['late_today'] ?? 0) . "\n"
            . "Rata-rata kehadiran: " . ($data['attendance_rate'] ?? 0) . "%\n"
            . "Siswa kriteria kehadiran rendah (< 85%):\n";
            
        if (empty($data['students_at_risk'])) {
            $prompt .= "- Tidak ada siswa berisiko tinggi saat ini.\n";
        } else {
            foreach ($data['students_at_risk'] as $student) {
                $prompt .= "- {$student['name']} (Kelas {$student['class_name']}): Kehadiran {$student['attendance_rate']}%, Terlambat {$student['late_count']} kali.\n";
            }
        }

        $prompt .= "\nBerikan rekomendasi dengan format Markdown yang bersih dan rapi. Sebutkan nama siswa secara spesifik jika ada yang membutuhkan pemanggilan orang tua atau pembinaan wali kelas. Gunakan bahasa Indonesia.";

        try {
            $response = Http::post("https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key={$apiKey}", [
                'contents' => [
                    [
                        'parts' => [
                            ['text' => $prompt]
                        ]
                    ]
                ]
            ]);

            if ($response->ok()) {
                $resData = $response->json();
                return $resData['candidates'][0]['content']['parts'][0]['text'] ?? 'Gagal memproses analisis AI.';
            }

            Log::error('Gemini API Error', ['response' => $response->body()]);
            return "Gagal mendapatkan analisis AI (HTTP Error " . $response->status() . ").";
        } catch (\Exception $e) {
            Log::error('Gemini Service Exception', ['error' => $e->getMessage()]);
            return "Kesalahan sistem saat memanggil layanan AI: " . $e->getMessage();
        }
    }
}
