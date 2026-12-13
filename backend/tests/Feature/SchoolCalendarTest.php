<?php

namespace Tests\Feature;

use App\Models\SchoolAcademicEvent;
use App\Models\SchoolAcademicPeriod;
use App\Models\SchoolCalendarAudit;
use App\Models\SchoolSpecialHoliday;
use App\Models\Student;
use App\Models\User;
use App\Services\SchoolCalendarService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SchoolCalendarTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::factory()->create(['role' => 'admin']);
    }

    public function test_calendar_service_excludes_weekly_and_special_holidays_without_double_counting_and_keeps_academic_events_effective(): void
    {
        $admin = $this->admin();

        // Range: Mon 2026-12-07 to Sun 2026-12-13 (7 days: Mon-Fri = 5, Sat-Sun = 2 weekly holidays)
        // Add a special holiday covering Sat 2026-12-12 and Mon 2026-12-07 (2 days, 1 overlaps Saturday)
        $this->actingAs($admin)->postJson('/api/calendar/special-holidays', [
            'name'       => 'Libur Khusus Tes',
            'type'       => 'Libur Khusus Sekolah',
            'start_date' => '2026-12-07',
            'end_date'   => '2026-12-07',
            'is_active'  => true,
        ])->assertStatus(201);

        $this->actingAs($admin)->postJson('/api/calendar/special-holidays', [
            'name'       => 'Libur Akhir Pekan',
            'type'       => 'Cuti Bersama',
            'start_date' => '2026-12-12',
            'end_date'   => '2026-12-12',
            'is_active'  => true,
        ])->assertStatus(201);

        // Add an academic event on Tue 2026-12-08 (MUST remain effective day!)
        $this->actingAs($admin)->postJson('/api/calendar/academic-events', [
            'name'       => 'Asesmen Akhir Semester',
            'type'       => 'Pelaksanaan Asesmen',
            'start_date' => '2026-12-08',
            'end_date'   => '2026-12-08',
            'is_active'  => true,
        ])->assertStatus(201);

        $svc = app(SchoolCalendarService::class);
        $this->assertTrue($svc->isSchoolHoliday('2026-12-07'));
        $this->assertTrue($svc->isSchoolHoliday('2026-12-12'));
        $this->assertTrue($svc->isEffectiveSchoolDay('2026-12-08'));
        $this->assertFalse($svc->isSchoolHoliday('2026-12-08'));

        // Unique holidays = Sat(12) + Sun(13) + Mon(07) = 3. Effective = 7 - 3 = 4.
        $this->assertEquals(4, $svc->getEffectiveDaysCount('2026-12-07', '2026-12-13'));

        $detail = $svc->getCalendarEvents('2026-12-08');
        $this->assertEquals('Hari Efektif', $detail['operational_status']);
        $this->assertCount(1, $detail['academic_events']);
    }

    public function test_academic_period_validates_overlap_and_single_active(): void
    {
        $admin = $this->admin();

        $p1 = $this->actingAs($admin)->postJson('/api/calendar/periods', [
            'academic_year' => '2026/2027',
            'semester'      => 'Ganjil',
            'start_date'    => '2026-07-01',
            'end_date'      => '2026-12-31',
            'is_active'     => true,
        ])->assertStatus(201)->json('period');

        // Overlap rejected
        $this->actingAs($admin)->postJson('/api/calendar/periods', [
            'academic_year' => '2026/2027',
            'semester'      => 'Genap',
            'start_date'    => '2026-12-15',
            'end_date'      => '2027-06-30',
            'is_active'     => false,
        ])->assertStatus(422);

        // Non-overlapping allowed & activating switches active flag
        $p2 = $this->actingAs($admin)->postJson('/api/calendar/periods', [
            'academic_year' => '2026/2027',
            'semester'      => 'Genap',
            'start_date'    => '2027-01-01',
            'end_date'      => '2027-06-30',
            'is_active'     => true,
        ])->assertStatus(201)->json('period');

        $this->assertFalse(SchoolAcademicPeriod::find($p1['id'])->is_active);
        $this->assertTrue(SchoolAcademicPeriod::find($p2['id'])->is_active);
        $this->assertGreaterThanOrEqual(2, SchoolCalendarAudit::count());
    }

    public function test_non_admin_cannot_modify_calendar_and_recap_syncs_special_holidays(): void
    {
        $admin = $this->admin();
        $wali = User::factory()->create(['role' => 'wali_kelas', 'assigned_class' => 'XI TKJ 1']);

        $this->actingAs($wali)->postJson('/api/calendar/weekly-holidays/reset')->assertStatus(403);

        Student::create(['name' => 'Siswa Uji', 'nisn' => '9001', 'class_name' => 'XI TKJ 1']);
        SchoolSpecialHoliday::create([
            'name' => 'Libur Nasional Tes', 'type' => 'Hari Libur Nasional',
            'start_date' => '2026-12-09', 'end_date' => '2026-12-09', 'is_active' => true,
        ]);

        // Recap Dec 7-11 (5 weekdays, Dec 9 is holiday -> hari_kerja = 4, libur = 1)
        $res = $this->actingAs($admin)->getJson('/api/attendance/recap/weekly?start_date=2026-12-07&end_date=2026-12-11');
        $res->assertOk();
        $row = $res->json('records.0');
        $this->assertEquals('LIBUR', $row['daily']['2026-12-09']);
        $this->assertEquals(4, $row['summary']['hari_kerja']);
        $this->assertEquals(1, $row['summary']['libur']);
    }
}
