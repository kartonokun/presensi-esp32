<?php

namespace Tests\Feature;

use App\Models\Attendance;
use App\Models\Device;
use App\Models\MessageDeliveryLog;
use App\Models\SchoolWeeklyHoliday;
use App\Models\Setting;
use App\Models\Student;
use App\Models\User;
use App\Services\AutoAbsentService;
use App\Services\NotificationService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AutoAbsentTest extends TestCase
{
    use RefreshDatabase;

    public function test_auto_absent_marks_missing_students_logs_message_and_syncs_with_manual_correction(): void
    {
        // Monday 2026-12-14 07:30 WIB (time_in 07:00 + tolerance 15 = 07:15 -> past deadline)
        $now = Carbon::create(2026, 12, 14, 7, 30, 0, 'Asia/Jakarta');
        Carbon::setTestNow($now);

        Setting::set('time_in', '07:00');
        Setting::set('late_tolerance', '15');
        Setting::set('whatsapp_enabled', '1');
        Setting::set('wa_provider', 'fonnte');

        $admin = User::factory()->create(['role' => 'admin']);
        $studentPresent = Student::create([
            'name' => 'Siswa Hadir', 'nisn' => '5001', 'class_name' => 'XI TKJ 1', 'rfid_uid' => 'CARD5001',
        ]);
        $studentAbsent = Student::create([
            'name' => 'Siswa Belum Absen', 'nisn' => '5002', 'class_name' => 'XI TKJ 1',
            'rfid_uid' => 'CARD5002', 'parent_whatsapp' => '6281234567890',
        ]);

        Attendance::create([
            'student_id' => $studentPresent->id, 'device_id' => null, 'type' => 'in',
            'status' => 'present', 'source' => 'iot', 'scanned_at' => $now->copy()->setTime(6, 55),
        ]);

        $mockNotif = $this->createMock(NotificationService::class);
        $mockNotif->expects($this->exactly(2))
            ->method('sendWhatsApp')
            ->willReturn(true);
        $this->app->instance(NotificationService::class, $mockNotif);

        // 1. Opening Data Absensi triggers AutoAbsentService automatically
        $this->actingAs($admin)->getJson('/api/attendance')->assertOk();

        $absentRecord = Attendance::where('student_id', $studentAbsent->id)->where('type', 'in')->first();
        $this->assertNotNull($absentRecord);
        $this->assertEquals('absent', $absentRecord->status);
        $this->assertEquals('auto_absent', $absentRecord->source);

        // MessageDeliveryLog recorded for Alpa notification
        $this->assertEquals(1, MessageDeliveryLog::where('student_id', $studentAbsent->id)->where('attendance_status', 'absent')->where('status', 'sent')->count());

        // 2. Correct via Presensi Manual -> Sick
        $this->actingAs($admin)->postJson('/api/manual-attendance/correct', [
            'student_id'      => $studentAbsent->id,
            'date'            => '2026-12-14',
            'attendance_type' => 'in',
            'status'          => 'sick',
            'officer_name'    => 'Guru Piket',
            'notes'           => 'Orang tua mengirim surat sakit',
            'actual_time'     => '07:45',
        ])->assertOk();

        $absentRecord->refresh();
        $this->assertEquals('sick', $absentRecord->status);
        $this->assertEquals('manual', $absentRecord->source);
        $this->assertEquals(1, MessageDeliveryLog::where('student_id', $studentAbsent->id)->where('attendance_status', 'sick')->where('status', 'sent')->count());

        Carbon::setTestNow();
    }

    public function test_auto_absent_skips_holidays_and_upgrades_on_late_rfid_tap(): void
    {
        // Sunday 2026-12-13 (weekly holiday) -> skipped
        Carbon::setTestNow(Carbon::create(2026, 12, 13, 9, 0, 0, 'Asia/Jakarta'));
        SchoolWeeklyHoliday::where('day_of_week', 7)->update(['is_holiday' => true]);
        Student::create(['name' => 'Siswa Libur', 'nisn' => '5003', 'class_name' => 'XI TKJ 1', 'rfid_uid' => 'CARD5003']);

        $res = app(AutoAbsentService::class)->processTodayAbsent(null, true);
        $this->assertEquals('holiday', $res['reason']);
        $this->assertEquals(0, Attendance::count());

        // Monday 2026-12-14 07:30 -> auto-marked absent, then taps RFID -> upgraded to late
        Carbon::setTestNow(Carbon::create(2026, 12, 14, 7, 30, 0, 'Asia/Jakarta'));
        Setting::set('time_in', '07:00');
        Setting::set('late_tolerance', '15');
        Setting::set('whatsapp_enabled', '0');

        $device = Device::create([
            'name' => 'Cam 1', 'type' => 'esp32', 'location' => 'Gerbang',
            'device_token' => 'tok-absent-test', 'is_active' => true,
        ]);

        app(AutoAbsentService::class)->processTodayAbsent(null, true);
        $this->assertEquals('absent', Attendance::first()->status);

        $scanRes = $this->withHeaders(['X-Device-Token' => 'tok-absent-test'])
            ->postJson('/api/attendance/scan', ['rfid_uid' => 'CARD5003']);
        $scanRes->assertOk()->assertJsonPath('status', 'success');

        $this->assertEquals(1, Attendance::count());
        $this->assertEquals('late', Attendance::first()->status);
        $this->assertEquals('iot', Attendance::first()->source);

        Carbon::setTestNow();
    }
}
