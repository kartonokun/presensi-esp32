<?php

namespace Tests\Feature;

use App\Models\Attendance;
use App\Models\Device;
use App\Models\Student;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AttendanceRecapTest extends TestCase
{
    use RefreshDatabase;

    public function test_weekly_monthly_daily_and_students_filter_by_class_name(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $s1 = Student::create(['name' => 'Budi', 'nisn' => '1001', 'class_name' => 'XI TKJ 2']);
        $s2 = Student::create(['name' => 'Ani', 'nisn' => '1002', 'class_name' => 'XI TKJ 1']);
        $device = Device::create(['name' => 'Gate 1', 'type' => 'esp32', 'device_token' => 'tok-1', 'location' => 'Lobby']);

        Attendance::create([
            'student_id' => $s1->id,
            'device_id' => $device->id,
            'type' => 'in',
            'status' => 'present',
            'scanned_at' => '2026-12-08 07:00:00',
        ]);
        Attendance::create([
            'student_id' => $s2->id,
            'device_id' => $device->id,
            'type' => 'in',
            'status' => 'late',
            'scanned_at' => '2026-12-08 07:30:00',
        ]);

        // Weekly recap filtered by class_name
        $weekly = $this->getJson('/api/attendance/recap/weekly?start_date=2026-12-07&end_date=2026-12-13&class_name=XI+TKJ+2');
        $weekly->assertStatus(200)
            ->assertJsonPath('start_date', '2026-12-07')
            ->assertJsonPath('end_date', '2026-12-13')
            ->assertJsonCount(1, 'records')
            ->assertJsonPath('records.0.name', 'Budi');

        // Monthly recap filtered by class_name
        $monthly = $this->getJson('/api/attendance/recap/monthly?month=2026-12&class_name=XI+TKJ+2');
        $monthly->assertStatus(200)
            ->assertJsonCount(1, 'records')
            ->assertJsonPath('records.0.name', 'Budi');

        // Daily log filtered by class_name & date
        $daily = $this->getJson('/api/attendance?date=2026-12-08&class_name=XI+TKJ+2');
        $daily->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.student.name', 'Budi');

        // Students list filtered by class_name
        $students = $this->getJson('/api/students?class_name=XI+TKJ+2');
        $students->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Budi');
    }
}
