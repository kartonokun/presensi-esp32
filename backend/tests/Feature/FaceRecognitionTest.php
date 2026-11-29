<?php

namespace Tests\Feature;

use App\Models\Device;
use App\Models\Setting;
use App\Models\Student;
use App\Services\FaceRecognitionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class FaceRecognitionTest extends TestCase
{
    use RefreshDatabase;

    private function seedFakePhotos(): array
    {
        Storage::fake('public');
        Storage::disk('public')->put('attendances/scan.jpg', 'fake-scan-image');
        Storage::disk('public')->put('faces/1/reference.jpg', 'fake-ref-image');

        return ['attendances/scan.jpg', 'faces/1/reference.jpg'];
    }

    public function test_skips_when_face_recognition_disabled(): void
    {
        [$scanPath, $refPath] = $this->seedFakePhotos();
        Setting::set('face_recognition_enabled', '0', false);

        $result = app(FaceRecognitionService::class)->compare($scanPath, $refPath);

        $this->assertTrue($result['match']);
        $this->assertTrue($result['skipped']);
    }

    public function test_facepp_provider_matches_and_rejects_based_on_threshold(): void
    {
        [$scanPath, $refPath] = $this->seedFakePhotos();
        Setting::set('face_recognition_enabled', '1', false);
        Setting::set('face_recognition_provider', 'facepp', false);
        Setting::set('face_recognition_api_key', 'test-key', true);
        Setting::set('face_recognition_api_secret', 'test-secret', true);
        Setting::set('face_recognition_threshold', '80', false);

        Http::fake([
            'api-cn.faceplusplus.com/*' => Http::sequence()
                ->push(['confidence' => 87.5], 200)
                ->push(['confidence' => 62.0], 200),
        ]);

        $service = app(FaceRecognitionService::class);

        $pass = $service->compare($scanPath, $refPath);
        $this->assertTrue($pass['match']);
        $this->assertEquals(87.5, $pass['confidence']);

        $fail = $service->compare($scanPath, $refPath);
        $this->assertFalse($fail['match']);
        $this->assertEquals(62.0, $fail['confidence']);
    }

    public function test_luxand_provider_matches_and_rejects_based_on_threshold(): void
    {
        [$scanPath, $refPath] = $this->seedFakePhotos();
        Setting::set('face_recognition_enabled', '1', false);
        Setting::set('face_recognition_provider', 'luxand', false);
        Setting::set('luxand_api_token', 'luxand-test-token', true);
        Setting::set('face_recognition_threshold', '80', false);

        Http::fake([
            'api.luxand.cloud/*' => Http::sequence()
                ->push(['similar' => true, 'score' => 0.91], 200)
                ->push(['similar' => false, 'score' => 0.54], 200),
        ]);

        $service = app(FaceRecognitionService::class);

        $pass = $service->compare($scanPath, $refPath);
        $this->assertTrue($pass['match']);
        $this->assertEquals(91.0, $pass['confidence']);

        $fail = $service->compare($scanPath, $refPath);
        $this->assertFalse($fail['match']);
        $this->assertEquals(54.0, $fail['confidence']);

        Http::assertSent(fn ($request) => $request->hasHeader('token', 'luxand-test-token'));
    }

    public function test_luxand_provider_falls_back_gracefully_on_api_error(): void
    {
        [$scanPath, $refPath] = $this->seedFakePhotos();
        Setting::set('face_recognition_enabled', '1', false);
        Setting::set('face_recognition_provider', 'luxand', false);
        Setting::set('luxand_api_token', 'luxand-test-token', true);

        Http::fake([
            'api.luxand.cloud/*' => Http::response(['message' => 'Unauthorized'], 401),
        ]);

        $result = app(FaceRecognitionService::class)->compare($scanPath, $refPath);

        $this->assertTrue($result['match']);
        $this->assertNotNull($result['error']);
    }

    public function test_attendance_scan_returns_422_on_luxand_face_mismatch(): void
    {
        Storage::fake('public');
        Storage::disk('public')->put('faces/1/reference.jpg', 'fake-ref-image');

        Setting::set('time_in', '06:00', false);
        Setting::set('time_out', '23:59', false);
        Setting::set('face_recognition_enabled', '1', false);
        Setting::set('face_recognition_provider', 'luxand', false);
        Setting::set('luxand_api_token', 'luxand-test-token', true);
        Setting::set('face_recognition_threshold', '80', false);

        Device::create([
            'name'         => 'ESP32-CAM Gate',
            'type'         => 'esp32_cam',
            'device_token' => 'cam-token',
            'location'     => 'Lobby',
            'is_active'    => true,
        ]);

        Student::create([
            'name'                 => 'Budi Santoso',
            'nisn'                 => '1234567890',
            'class_name'           => 'XII RPL 1',
            'rfid_uid'             => 'AABBCCDD',
            'parent_whatsapp'      => '081234567890',
            'reference_photo_path' => 'faces/1/reference.jpg',
        ]);

        Http::fake([
            'api.luxand.cloud/*' => Http::response(['similar' => false, 'score' => 0.42], 200),
        ]);

        $response = $this->post('/api/attendance/scan', [
            'rfid_uid' => 'AABBCCDD',
            'photo'    => UploadedFile::fake()->image('scan.jpg'),
        ], [
            'X-Device-Token' => 'cam-token',
        ]);

        $response->assertStatus(422)
            ->assertJson([
                'status'     => 'face_mismatch',
                'confidence' => 42.0,
            ]);
    }
}
