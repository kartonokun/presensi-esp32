<?php

namespace Tests\Feature;

use App\Models\MessageDeliveryLog;
use App\Models\Student;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StudentMasterSyncTest extends TestCase
{
    use RefreshDatabase;

    public function test_student_master_crud_syncs_across_all_menus_and_invalidates_caches(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin);

        // Prime stats & recap cache with 0 students
        $this->getJson('/api/dashboard/stats')->assertOk()->assertJsonPath('total_students', 0);
        $this->getJson('/api/attendance/recap/weekly')->assertOk()->assertJsonCount(0, 'records');

        // 1. Add student in Data Siswa
        $created = $this->postJson('/api/students', [
            'name'       => 'Siti Aminah',
            'nisn'       => '7788990011',
            'class_name' => 'X RPL 1',
        ])->assertStatus(201)->json('data');

        MessageDeliveryLog::create([
            'student_id'   => $created['id'],
            'channel'      => 'whatsapp',
            'student_name' => 'Siti Aminah',
            'class_name'   => 'X RPL 1',
            'status'       => 'sent',
        ]);

        // All menus reflect new student immediately
        $this->getJson('/api/dashboard/stats')->assertOk()->assertJsonPath('total_students', 1);
        $this->getJson('/api/manual-attendance')->assertOk()->assertJsonPath('data.0.name', 'Siti Aminah');
        $this->getJson('/api/evaluations')->assertOk()->assertJsonPath('data.0.name', 'Siti Aminah');
        $this->getJson('/api/attendance/recap/weekly')->assertOk()->assertJsonPath('records.0.name', 'Siti Aminah');

        // 2. Edit student in Data Siswa
        $this->putJson("/api/students/{$created['id']}", [
            'name'       => 'Siti Aminah Putri',
            'nisn'       => '7788990011',
            'class_name' => 'XI RPL 1',
        ])->assertOk();

        $this->getJson('/api/manual-attendance')->assertOk()
            ->assertJsonPath('data.0.name', 'Siti Aminah Putri')
            ->assertJsonPath('data.0.class_name', 'XI RPL 1');
        $this->getJson('/api/evaluations')->assertOk()
            ->assertJsonPath('data.0.name', 'Siti Aminah Putri')
            ->assertJsonPath('data.0.class_name', 'XI RPL 1');
        $this->assertEquals('Siti Aminah Putri', MessageDeliveryLog::first()->student_name);
        $this->assertEquals('XI RPL 1', MessageDeliveryLog::first()->class_name);

        // 3. Delete student in Data Siswa
        $this->deleteJson("/api/students/{$created['id']}")->assertOk();

        $this->getJson('/api/dashboard/stats')->assertOk()->assertJsonPath('total_students', 0);
        $this->getJson('/api/manual-attendance')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/evaluations')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/attendance/recap/weekly')->assertOk()->assertJsonCount(0, 'records');
    }
}
