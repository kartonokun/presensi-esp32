<?php

namespace Tests\Feature;

use App\Models\Attendance;
use App\Models\AttendanceAuditLog;
use App\Models\Device;
use App\Models\Student;
use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ManualAttendanceTest extends TestCase
{
    use RefreshDatabase;

    public function test_manual_attendance_index_correction_preserves_iot_in_and_mass_update_works(): void
    {
        $user = User::factory()->create(['name' => 'Admin Piket']);
        Sanctum::actingAs($user);

        $mockWa = $this->mock(NotificationService::class);
        $mockWa->shouldReceive('sendWhatsApp')->andReturn(true);

        $device = Device::create(['name' => 'Gate 1', 'type' => 'esp32', 'device_token' => 'tok-m1', 'location' => 'Lobby']);
        $s1 = Student::create([
            'name' => 'Raka',
            'nisn' => '2001',
            'class_name' => 'XI TKJ 2',
            'parent_whatsapp' => '081234567890',
        ]);
        $s2 = Student::create([
            'name' => 'Siti',
            'nisn' => '2002',
            'class_name' => 'X RPL 1',
            'parent_whatsapp' => '081234567891',
        ]);

        // Original RFID/IoT check-in for Raka
        $iotIn = Attendance::create([
            'student_id' => $s1->id,
            'device_id'  => $device->id,
            'type'       => 'in',
            'status'     => 'present',
            'source'     => 'iot',
            'scanned_at' => '2026-12-09 06:45:00',
        ]);

        // 1. Index summary check
        $index = $this->getJson('/api/manual-attendance?date=2026-12-09');
        $index->assertStatus(200)
            ->assertJsonPath('summary.hadir', 1)
            ->assertJsonPath('summary.tidak_hadir', 1)
            ->assertJsonPath('summary.total_students', 2);

        // 2. Single correction: Pulang Cepat for Raka (must preserve IoT check-in)
        $correct = $this->postJson('/api/manual-attendance/correct', [
            'student_id'           => $s1->id,
            'date'                 => '2026-12-09',
            'status'               => 'early_leave',
            'officer_name'         => 'Pak Budi',
            'notes'                => 'Izin keperluan keluarga',
            'actual_checkout_time' => '11:30',
        ]);
        $correct->assertStatus(200);

        $iotIn->refresh();
        $this->assertEquals('iot', $iotIn->source);
        $this->assertEquals('2026-12-09 06:45:00', $iotIn->scanned_at->format('Y-m-d H:i:s'));

        $this->assertDatabaseHas('attendances', [
            'student_id'   => $s1->id,
            'type'         => 'out',
            'status'       => 'early_leave',
            'source'       => 'manual',
            'officer_name' => 'Pak Budi',
        ]);

        $this->assertDatabaseHas('attendance_audit_logs', [
            'student_id'   => $s1->id,
            'action'       => 'single_correction',
            'new_status'   => 'early_leave',
            'officer_name' => 'Pak Budi',
            'wa_status'    => 'sent',
        ]);

        // 2b. Verify Weekly & Monthly Recap automatically sync to PULANG CEPAT
        $weekly = $this->getJson('/api/attendance/recap/weekly?start_date=2026-12-07&end_date=2026-12-13&class_name=XI+TKJ+2');
        $weekly->assertStatus(200)
            ->assertJsonPath('records.0.daily.2026-12-09', 'PULANG CEPAT');

        // 2c. Verify grade filter & CSV/XLSX export
        $byGrade = $this->getJson('/api/manual-attendance?date=2026-12-09&grade=XI');
        $byGrade->assertStatus(200)->assertJsonCount(1, 'data');

        $csvExport = $this->get('/api/manual-attendance/export?date=2026-12-09&format=csv');
        $csvExport->assertStatus(200);

        $xlsxExport = $this->get('/api/manual-attendance/export?date=2026-12-09&format=xlsx');
        $xlsxExport->assertStatus(200);

        // 3. Mass update for all students
        $mass = $this->postJson('/api/manual-attendance/mass', [
            'date'                 => '2026-12-09',
            'status'               => 'early_leave',
            'officer_name'         => 'Kepala Sekolah',
            'notes'                => 'Seluruh murid dipulangkan lebih awal karena kegiatan sekolah.',
            'actual_checkout_time' => '12:00',
        ]);
        $mass->assertStatus(200)->assertJsonPath('updated_count', 2);

        // 4. Mass update with policy_exempt (Presensi Masuk) & actual_time
        $massIn = $this->postJson('/api/manual-attendance/mass', [
            'date'            => '2026-12-10',
            'attendance_type' => 'in',
            'status'          => 'policy_exempt',
            'officer_name'    => 'Kepala Sekolah',
            'notes'           => 'Upacara Hari Besar Nasional',
            'actual_time'     => '07:15',
        ]);
        $massIn->assertStatus(200)->assertJsonPath('updated_count', 2);

        // 5. Invalid status is disallowed on Mass Update
        $this->postJson('/api/manual-attendance/mass', [
            'date'         => '2026-12-10',
            'status'       => 'invalid_status',
            'officer_name' => 'Admin',
            'notes'        => 'Harus ditolak',
        ])->assertStatus(422);

        $this->assertEquals(5, AttendanceAuditLog::count());
    }
}
