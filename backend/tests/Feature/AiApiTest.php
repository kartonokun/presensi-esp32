<?php

namespace Tests\Feature;

use App\Models\Student;
use App\Models\Attendance;
use App\Models\Device;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AiApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_ai_recommendation_can_be_fetched()
    {
        // Seeding a student & device
        $device = Device::create(['name' => 'Gate 1', 'device_token' => 'token123', 'location' => 'Lobby']);
        $student = Student::create([
            'name' => 'Budi Santoso',
            'nisn' => '1234567890',
            'class_name' => '10-A',
            'rfid_uid' => 'CARD123',
            'parent_whatsapp' => '6281234567890'
        ]);

        // Fetch AI recommendation route (should fallback gracefully if GEMINI_API_KEY is empty)
        $response = $this->getJson('/api/ai/recommendation');

        $response->assertStatus(200)
                 ->assertJsonStructure(['status', 'recommendation', 'insights', 'cached']);
    }
}
