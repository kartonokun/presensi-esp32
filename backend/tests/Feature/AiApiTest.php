<?php

namespace Tests\Feature;

use App\Models\Student;
use App\Models\Attendance;
use App\Models\Device;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AiApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_ai_recommendation_returns_disabled_when_ai_disabled()
    {
        Setting::set('ai_enabled', '0', false);

        $response = $this->getJson('/api/ai/recommendation');

        $response->assertStatus(200)
                 ->assertJson([
                     'status' => 'disabled',
                 ]);
    }

    public function test_ai_enabled_setting_can_be_saved_and_retrieved()
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/settings', [
            'school_name'    => 'SMK Test',
            'time_in'        => '07:00',
            'time_out'       => '15:00',
            'late_tolerance' => 15,
            'timezone'       => 'Asia/Jakarta',
            'ai_enabled'     => '1',
        ])->assertStatus(200);

        $this->getJson('/api/settings')
             ->assertStatus(200)
             ->assertJson(['ai_enabled' => '1']);
    }

    public function test_ai_recommendation_can_be_fetched()
    {
        Setting::set('ai_enabled', '1', false);

        // Seeding a student & device
        $device = Device::create(['name' => 'Gate 1', 'type' => 'esp32', 'device_token' => 'token123', 'location' => 'Lobby']);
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
