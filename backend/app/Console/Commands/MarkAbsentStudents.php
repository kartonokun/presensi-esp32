<?php

namespace App\Console\Commands;

use App\Services\AutoAbsentService;
use Illuminate\Console\Command;

class MarkAbsentStudents extends Command
{
    protected $signature = 'attendance:mark-absent {--force : Bypass 30-second throttle}';
    protected $description = 'Tandai siswa yang belum presensi melewati batas toleransi terlambat sebagai Alpa dan kirim notifikasi ke orang tua';

    public function handle(AutoAbsentService $service): int
    {
        $result = $service->processTodayAbsent(null, (bool) $this->option('force'));
        $this->info("Auto-absent processed: {$result['processed']} ({$result['reason']})");
        return self::SUCCESS;
    }
}
