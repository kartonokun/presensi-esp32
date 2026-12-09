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

    public function test_multi_sample_stops_on_first_match_and_falls_back_to_other_poses(): void
    {
        Storage::fake('public');
        Storage::disk('public')->put('attendances/scan.jpg', 'scan');
        Storage::disk('public')->put('faces/1/front.jpg', 'front');
        Storage::disk('public')->put('faces/1/left.jpg', 'left');
        Storage::disk('public')->put('faces/1/right.jpg', 'right');

        Setting::set('face_recognition_enabled', '1', false);
        Setting::set('face_recognition_provider', 'facepp', false);
        Setting::set('face_recognition_api_key', 'k', true);
        Setting::set('face_recognition_api_secret', 's', true);
        Setting::set('face_recognition_threshold', '80', false);

        // Front fails (55), Left passes (89) -> Right should NOT be called
        Http::fake([
            'api-cn.faceplusplus.com/*' => Http::sequence()
                ->push(['confidence' => 55.0], 200)
                ->push(['confidence' => 89.0], 200),
        ]);

        $result = app(FaceRecognitionService::class)->compareAgainstSamples(
            'attendances/scan.jpg',
            ['faces/1/front.jpg', 'faces/1/left.jpg', 'faces/1/right.jpg']
        );

        $this->assertTrue($result['match']);
        $this->assertEquals(89.0, $result['confidence']);
        Http::assertSentCount(2);
    }

    public function test_enroll_face_supports_multiple_poses(): void
    {
        Storage::fake('public');
        $user = \App\Models\User::factory()->create();
        \Laravel\Sanctum\Sanctum::actingAs($user);

        $student = Student::create([
            'name'            => 'Siti Aminah',
            'nisn'            => '0987654321',
            'class_name'      => 'XI RPL 2',
            'rfid_uid'        => '11223344',
            'parent_whatsapp' => '081234567899',
        ]);

        $this->postJson("/api/students/{$student->id}/enroll-face", [
            'pose'  => 'front',
            'photo' => UploadedFile::fake()->image('front.jpg'),
        ])->assertStatus(200);

        $this->postJson("/api/students/{$student->id}/enroll-face", [
            'pose'  => 'left',
            'photo' => UploadedFile::fake()->image('left.jpg'),
        ])->assertStatus(200);

        $student->refresh();
        $this->assertEquals('faces/' . $student->id . '/front.jpg', $student->reference_photo_path);
        $this->assertCount(2, $student->getReferencePhotosList());
    }
}
