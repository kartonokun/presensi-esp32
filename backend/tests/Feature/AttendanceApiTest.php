<?php

namespace Tests\Feature;

use App\Models\Device;
use App\Models\Student;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AttendanceApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_attendance_fails_without_device_token()
    {
        $response = $this->postJson('/api/attendance/scan', ['rfid_uid' => '1234']);
        $response->assertStatus(401);
    }

    public function test_attendance_fails_with_invalid_token()
    {
        $response = $this->postJson('/api/attendance/scan', ['rfid_uid' => '1234'], [
            'X-Device-Token' => 'invalid-token'
        ]);
        $response->assertStatus(401);
    }

    public function test_attendance_fails_if_card_not_registered()
    {
        $device = Device::create(['name' => 'Gate 1', 'device_token' => 'valid-token', 'location' => 'Lobby']);
        
        $response = $this->postJson('/api/attendance/scan', ['rfid_uid' => 'unknown-card'], [
            'X-Device-Token' => 'valid-token'
        ]);
        
        $response->assertStatus(404);
    }

    public function test_attendance_success()
    {
        $device = Device::create(['name' => 'Gate 1', 'device_token' => 'valid-token', 'location' => 'Lobby']);
        $student = Student::create([
            'name' => 'Budi Santoso',
            'nisn' => '1234567890',
            'class_name' => '10-A',
            'rfid_uid' => 'VALID_CARD',
            'parent_whatsapp' => '6281234567890'
        ]);
        
        $response = $this->postJson('/api/attendance/scan', ['rfid_uid' => 'VALID_CARD'], [
            'X-Device-Token' => 'valid-token'
        ]);
        
        $response->assertStatus(200)
                 ->assertJsonFragment(['status' => 'success', 'student' => 'Budi Santoso']);
                 
        $this->assertDatabaseHas('attendances', [
            'student_id' => $student->id,
            'device_id' => $device->id
        ]);
    }
}
