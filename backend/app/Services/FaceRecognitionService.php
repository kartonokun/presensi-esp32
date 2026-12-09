<?php

namespace App\Services;

use App\Models\Setting;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class FaceRecognitionService
{
    // ── Configuration ────────────────────────────────────────────────────────

    private function isEnabled(): bool
    {
        return Setting::get('face_recognition_enabled', '0') === '1';
    }

    private function provider(): string
    {
        return Setting::get('face_recognition_provider', 'facepp');
    }

    private function threshold(): float
    {
        return (float) Setting::get('face_recognition_threshold', 80);
    }

    // ── Public API ────────────────────────────────────────────────────────────

    /**
     * Compare two photos: attendance photo vs. reference photo stored for the student.
     *
     * @param string $attendancePhotoPath  Relative path in public disk  (e.g. "attendances/abc.jpg")
     * @param string $referencePhotoPath   Relative path in public disk  (e.g. "faces/1/reference.jpg")
     * @return array{match: bool, confidence: float|null, error: string|null, skipped: bool}
     */
    public function compare(string $attendancePhotoPath, string $referencePhotoPath): array
    {
        // Guard: service disabled
        if (!$this->isEnabled()) {
            return $this->skip('Face recognition dinonaktifkan');
        }

        // Guard: file must exist
        if (!Storage::disk('public')->exists($attendancePhotoPath)) {
            Log::warning('[FaceRecognition] Foto absensi tidak ditemukan', ['path' => $attendancePhotoPath]);
            return $this->skip('Foto absensi tidak ditemukan di storage');
        }
        if (!Storage::disk('public')->exists($referencePhotoPath)) {
            Log::warning('[FaceRecognition] Foto referensi siswa tidak ditemukan', ['path' => $referencePhotoPath]);
            return $this->skip('Foto referensi siswa belum di-enroll');
        }

        return match ($this->provider()) {
            'facepp' => $this->compareFacePlusPlus($attendancePhotoPath, $referencePhotoPath),
            'luxand' => $this->compareLuxand($attendancePhotoPath, $referencePhotoPath),
            default  => $this->skip('Provider tidak dikenali: ' . $this->provider()),
        };
    }

    /**
     * Compare an attendance photo against multiple reference samples (e.g. front, left, right).
     * Stops immediately on the first match to conserve API quota.
     *
     * @param string   $attendancePhotoPath
     * @param string[] $referencePhotoPaths
     * @return array{match: bool, confidence: float|null, error: string|null, skipped: bool}
     */
    public function compareAgainstSamples(string $attendancePhotoPath, array $referencePhotoPaths): array
    {
        if (!$this->isEnabled()) {
            return $this->skip('Face recognition dinonaktifkan');
        }

        if (empty($referencePhotoPaths)) {
            return $this->skip('Foto referensi siswa belum di-enroll');
        }

        $best = null;
        foreach ($referencePhotoPaths as $refPath) {
            $result = $this->compare($attendancePhotoPath, $refPath);
            if ($result['skipped']) {
                continue;
            }
            if ($result['match']) {
                return $result;
            }
            if ($best === null || ($result['confidence'] ?? -1) > ($best['confidence'] ?? -1)) {
                $best = $result;
            }
        }

        return $best ?? $this->skip('Foto referensi siswa tidak ditemukan di storage');
    }

    /**
     * Check whether face recognition is active and the student has a reference photo.
     * Useful to decide whether to even accept a photo from the ESP32-CAM.
     */
    public function shouldVerify(?string $referencePhotoPath): bool
    {
        return $this->isEnabled() && !empty($referencePhotoPath);
    }

    /**
     * Check whether face recognition is active and at least one reference sample exists.
     *
     * @param string[] $referencePhotoPaths
     */
    public function shouldVerifyAny(array $referencePhotoPaths): bool
    {
        return $this->isEnabled() && !empty($referencePhotoPaths);
    }

    // ── Providers ─────────────────────────────────────────────────────────────

    private function compareFacePlusPlus(string $photoPath1, string $photoPath2): array
    {
        $apiKey    = Setting::get('face_recognition_api_key');
        $apiSecret = Setting::get('face_recognition_api_secret');

        if (!$apiKey || !$apiSecret) {
            Log::warning('[FaceRecognition] Face++ API key / secret belum dikonfigurasi');
            return $this->fallback('Face++ API key belum dikonfigurasi — absen tetap dicatat');
        }

        $file1 = Storage::disk('public')->path($photoPath1);
        $file2 = Storage::disk('public')->path($photoPath2);

        try {
            $response = Http::timeout(15)
                ->attach('image_file1', file_get_contents($file1), basename($file1))
                ->attach('image_file2', file_get_contents($file2), basename($file2))
                ->post('https://api-cn.faceplusplus.com/facepp/v3/compare', [
                    'api_key'    => $apiKey,
                    'api_secret' => $apiSecret,
                ]);

            if ($response->failed()) {
                $body = $response->json() ?? [];
                $errMsg = $body['error_message'] ?? $response->status();
                Log::error('[FaceRecognition] Face++ API error', ['status' => $response->status(), 'body' => $body]);
                return $this->fallback("Face++ error: {$errMsg}");
            }

            $data       = $response->json();
            $confidence = (float) ($data['confidence'] ?? 0);

            return $this->buildResult('Face++', $confidence);
        } catch (\Throwable $e) {
            Log::error('[FaceRecognition] Exception calling Face++ API', ['error' => $e->getMessage()]);
            return $this->fallback('Koneksi ke Face++ gagal: ' . $e->getMessage());
        }
    }

    private function compareLuxand(string $photoPath1, string $photoPath2): array
    {
        $apiToken = Setting::get('luxand_api_token');

        if (!$apiToken) {
            Log::warning('[FaceRecognition] Luxand.cloud API token belum dikonfigurasi');
            return $this->fallback('Luxand.cloud API token belum dikonfigurasi — absen tetap dicatat');
        }

        $file1 = Storage::disk('public')->path($photoPath1);
        $file2 = Storage::disk('public')->path($photoPath2);

        try {
            $response = Http::timeout(15)
                ->withHeaders(['token' => $apiToken])
                ->attach('face1', file_get_contents($file1), basename($file1))
                ->attach('face2', file_get_contents($file2), basename($file2))
                ->post('https://api.luxand.cloud/photo/similarity', [
                    'threshold' => $this->threshold() / 100,
                ]);

            if ($response->failed()) {
                $body   = $response->json() ?? [];
                $errMsg = $body['message'] ?? $body['error'] ?? $response->status();
                Log::error('[FaceRecognition] Luxand API error', ['status' => $response->status(), 'body' => $body]);
                return $this->fallback("Luxand error: {$errMsg}");
            }

            $data       = $response->json();
            $rawScore   = (float) ($data['score'] ?? 0);
            $confidence = $rawScore <= 1.0 ? round($rawScore * 100, 2) : round($rawScore, 2);

            return $this->buildResult('Luxand.cloud', $confidence);
        } catch (\Throwable $e) {
            Log::error('[FaceRecognition] Exception calling Luxand API', ['error' => $e->getMessage()]);
            return $this->fallback('Koneksi ke Luxand.cloud gagal: ' . $e->getMessage());
        }
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function buildResult(string $providerName, float $confidence): array
    {
        $threshold = $this->threshold();
        $match     = $confidence >= $threshold;

        Log::info("[FaceRecognition] {$providerName} result", [
            'confidence' => $confidence,
            'threshold'  => $threshold,
            'match'      => $match,
        ]);

        return [
            'match'      => $match,
            'confidence' => $confidence,
            'error'      => null,
            'skipped'    => false,
        ];
    }

    /**
     * Graceful fallback: absen tetap dicatat, tapi ada warning.
     */
    private function fallback(string $reason): array
    {
        return ['match' => true, 'confidence' => null, 'error' => $reason, 'skipped' => false];
    }

    /**
     * Skipped: service disabled or reference not found — not an error, just bypass.
     */
    private function skip(string $reason): array
    {
        return ['match' => true, 'confidence' => null, 'error' => null, 'skipped' => true, '_reason' => $reason];
    }
}
