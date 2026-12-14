<?php

namespace Tests\Feature;

use App\Models\Attendance;
use App\Models\AttendanceFollowUp;
use App\Models\Device;
use App\Models\Holiday;
use App\Models\Student;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class EvaluationTest extends TestCase
{
    use RefreshDatabase;

    private function makeAdmin(): User
    {
        return User::factory()->create(['role' => 'admin']);
    }

    public function test_monthly_evaluation_deduplicates_in_and_out_and_excludes_holidays(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 4, 10, 0, 0, 'Asia/Jakarta')); // Friday Dec 4, 2026
        $admin = $this->makeAdmin();
        $device = Device::create([
            'name' => 'Gate 1', 'type' => 'esp32_cam', 'location' => 'Depan',
            'device_token' => 'tok-eval-1', 'is_active' => true,
        ]);

        $student = Student::create([
            'name' => 'Ani Lestari', 'nisn' => '1001', 'class_name' => 'XI TKJ 1', 'rfid_uid' => 'RFID1001',
        ]);

        // Dec 1-4, 2026 = Tue, Wed, Thu, Fri (4 weekdays). Mark Dec 2 as holiday -> 3 effective days.
        Holiday::create(['date' => '2026-12-02', 'name' => 'Libur Sekolah', 'type' => 'school']);

        // Dec 1: in (present) + out (early_leave) -> 1 hadir + 1 pulang_cepat
        Attendance::create([
            'student_id' => $student->id, 'device_id' => $device->id, 'type' => 'in',
            'status' => 'present', 'scanned_at' => Carbon::create(2026, 12, 1, 7, 0, 0, 'Asia/Jakarta'),
        ]);
        Attendance::create([
            'student_id' => $student->id, 'device_id' => $device->id, 'type' => 'out',
            'status' => 'early_leave', 'scanned_at' => Carbon::create(2026, 12, 1, 11, 0, 0, 'Asia/Jakarta'),
        ]);
        // Dec 3: late (still counted as present in rate, tracked as terlambat)
        Attendance::create([
            'student_id' => $student->id, 'device_id' => $device->id, 'type' => 'in',
            'status' => 'late', 'scanned_at' => Carbon::create(2026, 12, 3, 7, 30, 0, 'Asia/Jakarta'),
        ]);
        // Dec 4: sick (default absent_in_denominator)
        Attendance::create([
            'student_id' => $student->id, 'device_id' => $device->id, 'type' => 'in',
            'status' => 'sick', 'scanned_at' => Carbon::create(2026, 12, 4, 8, 0, 0, 'Asia/Jakarta'),
        ]);

        $res = $this->actingAs($admin)->getJson('/api/evaluations?period_type=monthly&academic_year=2026/2027&month=12');
        $res->assertOk();

        $row = $res->json('data.0');
        $this->assertEquals(3, $row['effective_days']);
        $this->assertEquals(1, $row['hadir']);
        $this->assertEquals(1, $row['terlambat']);
        $this->assertEquals(1, $row['sakit']);
        $this->assertEquals(1, $row['pulang_cepat']);
        $this->assertEquals(0, $row['alpa']);
        $this->assertEquals(66.7, $row['attendance_rate']);
        $this->assertEquals('Perlu Pembinaan', $row['category']);
        $this->assertEquals('Pemanggilan Orang Tua dan Pembinaan BK', $row['recommendation']);

        Carbon::setTestNow();
    }

    public function test_rbac_restricts_wali_kelas_and_guru_bk_from_sistem_menus(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 4, 10, 0, 0, 'Asia/Jakarta'));
        $s1 = Student::create(['name' => 'Siswa A', 'nisn' => '2001', 'class_name' => 'XI TKJ 1']);
        $s2 = Student::create(['name' => 'Siswa B', 'nisn' => '2002', 'class_name' => 'XII RPL 1']);

        $admin = $this->makeAdmin();
        $wali = User::factory()->create(['role' => 'wali_kelas', 'assigned_class' => 'XI TKJ 1']);
        $bk = User::factory()->create(['role' => 'guru_bk']);
        $piket = User::factory()->create(['role' => 'guru_piket']);

        // Auth /me returns role & assigned_class
        $this->actingAs($wali)->getJson('/api/me')->assertOk()->assertJsonPath('role', 'wali_kelas');
        $this->actingAs($piket)->getJson('/api/me')->assertOk()->assertJsonPath('role', 'guru_piket');

        // Wali kelas only sees XI TKJ 1 and gets 403 on XII RPL 1
        $this->actingAs($wali)->getJson('/api/evaluations?period_type=monthly&academic_year=2026/2027&month=12')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->actingAs($wali)->getJson('/api/evaluations?period_type=monthly&class_name=XII+RPL+1')
            ->assertStatus(403);

        $this->actingAs($wali)->getJson("/api/evaluations/students/{$s2->id}")
            ->assertStatus(403);

        // Wali Kelas, Guru BK & Guru Piket cannot access Sistem menus (/api/users, /api/storage, /api/settings)
        foreach ([$wali, $bk, $piket] as $nonAdmin) {
            $this->actingAs($nonAdmin)->getJson('/api/users')->assertStatus(403);
            $this->actingAs($nonAdmin)->getJson('/api/storage')->assertStatus(403);
            $this->actingAs($nonAdmin)->getJson('/api/settings')->assertStatus(403);
            $this->actingAs($nonAdmin)->postJson('/api/devices', [
                'name' => 'Dev', 'type' => 'esp32', 'location' => 'Lab',
            ])->assertStatus(403);
        }

        // Administrator can access all Sistem endpoints
        $this->actingAs($admin)->getJson('/api/users')->assertOk();
        $this->actingAs($admin)->getJson('/api/settings')->assertOk();

        // Guru BK can create follow-ups, but cannot update SOP config
        $this->actingAs($bk)->postJson('/api/evaluations/follow-ups', [
            'student_id' => $s1->id, 'period_type' => 'monthly', 'period_label' => 'Desember 2026',
            'academic_year' => '2026/2027', 'attendance_rate' => 70, 'category' => 'Perlu Pembinaan',
            'action_type' => 'Konseling Guru BK', 'officer_name' => 'Ibu BK',
            'notes' => 'Konseling awal', 'action_date' => '2026-12-04', 'status' => 'Sedang Diproses',
        ])->assertStatus(201);

        $this->actingAs($bk)->postJson('/api/evaluations/config', [
            'thresholds' => ['sangat_baik' => 92, 'baik' => 82, 'cukup' => 75],
            'formula' => [
                'sick_rule' => 'absent_in_denominator',
                'excused_rule' => 'absent_in_denominator',
                'school_duty_rule' => 'count_as_present',
                'pjj_rule' => 'count_as_present',
                'active_days' => 'mon_fri',
            ],
        ])->assertStatus(403);

        $this->assertEquals(1, AttendanceFollowUp::count());
        Carbon::setTestNow();
    }

    public function test_quarterly_semester_export_and_ai_analysis_endpoints(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 4, 10, 0, 0, 'Asia/Jakarta'));
        $admin = $this->makeAdmin();
        Student::create(['name' => 'Budi', 'nisn' => '3001', 'class_name' => 'X TKJ 2']);

        $this->actingAs($admin)->getJson('/api/evaluations?period_type=quarterly&academic_year=2026/2027&quarter=2')
            ->assertOk()
            ->assertJsonStructure(['period', 'summary', 'charts', 'highlights', 'data']);

        $this->actingAs($admin)->getJson('/api/evaluations?period_type=semester&academic_year=2026/2027&semester=ganjil')
            ->assertOk()
            ->assertJsonStructure(['period', 'summary', 'charts', 'highlights', 'data']);

        $this->actingAs($admin)->get('/api/evaluations/export?period_type=monthly&academic_year=2026/2027&month=12&format=xlsx')
            ->assertOk();

        $this->actingAs($admin)->postJson('/api/evaluations/ai-analysis', [
            'period_type' => 'monthly', 'academic_year' => '2026/2027', 'month' => 12,
        ])->assertOk()->assertJsonStructure(['source', 'period', 'narrative']);

        Carbon::setTestNow();
    }
}
