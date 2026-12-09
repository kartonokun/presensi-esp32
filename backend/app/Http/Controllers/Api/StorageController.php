<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\MessageDeliveryLog;
use App\Models\Setting;
use App\Models\Student;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class StorageController extends Controller
{
    public function index()
    {
        $diskPath = storage_path();
        $diskTotal = @disk_total_space($diskPath) ?: 0;
        $diskFree = @disk_free_space($diskPath) ?: 0;
        $diskUsed = max(0, $diskTotal - $diskFree);
        $diskUsedPercent = $diskTotal > 0 ? round(($diskUsed / $diskTotal) * 100, 1) : 0;

        $attStats = $this->scanPublicDirectory('attendances');
        $facesStats = $this->scanPublicDirectory('faces');
        $refStats = $this->scanPublicDirectory('students');
        $refPhotosStats = $this->scanPublicDirectory('reference_photos');

        $protectedFiles = $facesStats['count'] + $refStats['count'] + $refPhotosStats['count'];
        $protectedBytes = $facesStats['bytes'] + $refStats['bytes'] + $refPhotosStats['bytes'];

        $logPath = storage_path('logs/laravel.log');
        $logBytes = file_exists($logPath) ? (int) @filesize($logPath) : 0;

        $symlinkOk = file_exists(public_path('storage'));

        $recommendations = [];
        if ($attStats['older_30_count'] > 0) {
            $recommendations[] = [
                'level'  => 'info',
                'target' => 'attendances_30',
                'title'  => "{$attStats['older_30_count']} foto presensi lebih dari 30 hari",
                'desc'   => 'Hapus foto lama (>30 hari) untuk menghemat ' . $this->formatBytes($attStats['older_30_bytes']) . ' tanpa menghapus data absensi.',
            ];
        }
        if ($logBytes > 1024 * 1024) {
            $recommendations[] = [
                'level'  => 'warning',
                'target' => 'logs',
                'title'  => 'Ukuran laravel.log saat ini ' . $this->formatBytes($logBytes),
                'desc'   => 'Disarankan membersihkan log sistem agar penyimpanan tetap ringan.',
            ];
        }
        if ($diskUsedPercent >= 85) {
            $fallbackTarget = $attStats['older_30_count'] > 0
                ? 'attendances_30'
                : ($logBytes > 0 ? 'logs' : ($attStats['count'] > 0 ? 'attendances_all' : null));
            $recommendations[] = [
                'level'  => 'danger',
                'target' => $fallbackTarget,
                'title'  => "Kapasitas disk sudah mencapai {$diskUsedPercent}% (tersisa " . $this->formatBytes($diskFree) . ')',
                'desc'   => 'Segera lakukan pembersihan file log sistem atau foto presensi lama untuk menjaga performa server.',
            ];
        }
        if (empty($recommendations)) {
            $recommendations[] = [
                'level'  => 'ok',
                'target' => null,
                'title'  => 'Penyimpanan dalam kondisi optimal',
                'desc'   => 'Belum ada penumpukan foto presensi lama maupun file log berukuran besar.',
            ];
        }

        return response()->json([
            'disk' => [
                'total_bytes'  => $diskTotal,
                'free_bytes'   => $diskFree,
                'used_bytes'   => $diskUsed,
                'used_percent' => $diskUsedPercent,
                'total_human'  => $this->formatBytes($diskTotal),
                'free_human'   => $this->formatBytes($diskFree),
                'used_human'   => $this->formatBytes($diskUsed),
            ],
            'attendances' => array_merge($attStats, [
                'bytes_human'          => $this->formatBytes($attStats['bytes']),
                'older_30_bytes_human' => $this->formatBytes($attStats['older_30_bytes']),
                'older_60_bytes_human' => $this->formatBytes($attStats['older_60_bytes']),
                'older_90_bytes_human' => $this->formatBytes($attStats['older_90_bytes']),
            ]),
            'protected' => [
                'count'       => $protectedFiles,
                'bytes'       => $protectedBytes,
                'bytes_human' => $this->formatBytes($protectedBytes),
            ],
            'logs' => [
                'bytes'       => $logBytes,
                'bytes_human' => $this->formatBytes($logBytes),
            ],
            'database' => [
                'students'     => Student::count(),
                'attendances'  => Attendance::count(),
                'message_logs' => MessageDeliveryLog::count(),
            ],
            'symlink_ok'      => $symlinkOk,
            'recommendations' => $recommendations,
            'policy' => [
                'auto_clean_enabled' => Setting::get('storage_auto_clean_enabled', '0') === '1',
                'retention_days'     => (int) Setting::get('storage_retention_days', '60'),
            ],
        ]);
    }

    public function cleanup(Request $request)
    {
        $validated = $request->validate([
            'target' => 'required|in:attendances_30,attendances_60,attendances_90,attendances_all,logs',
        ]);

        $target = $validated['target'];

        if ($target === 'logs') {
            $logPath = storage_path('logs/laravel.log');
            $freed = file_exists($logPath) ? (int) @filesize($logPath) : 0;
            if (file_exists($logPath)) {
                @file_put_contents($logPath, '');
            }
            return response()->json([
                'status'        => 'success',
                'deleted_count' => $freed > 0 ? 1 : 0,
                'freed_bytes'   => $freed,
                'freed_human'   => $this->formatBytes($freed),
                'message'       => 'File laravel.log berhasil dibersihkan (' . $this->formatBytes($freed) . ' dibebaskan).',
            ]);
        }

        $days = match ($target) {
            'attendances_30' => 30,
            'attendances_60' => 60,
            'attendances_90' => 90,
            default          => 0,
        };

        $cutoff = $days > 0 ? now()->subDays($days)->timestamp : null;
        $disk = Storage::disk('public');
        $files = $disk->exists('attendances') ? $disk->allFiles('attendances') : [];

        $deleted = 0;
        $freed = 0;
        $deletedPaths = [];

        foreach ($files as $file) {
            $lastMod = $disk->lastModified($file);
            if ($cutoff === null || $lastMod < $cutoff) {
                $freed += (int) $disk->size($file);
                if ($disk->delete($file)) {
                    $deleted++;
                    $deletedPaths[] = $file;
                }
            }
        }

        if (!empty($deletedPaths)) {
            foreach (array_chunk($deletedPaths, 200) as $chunk) {
                Attendance::whereIn('photo_path', $chunk)->update(['photo_path' => null]);
            }
        }

        return response()->json([
            'status'        => 'success',
            'deleted_count' => $deleted,
            'freed_bytes'   => $freed,
            'freed_human'   => $this->formatBytes($freed),
            'message'       => "{$deleted} foto presensi dihapus (" . $this->formatBytes($freed) . " ruang dibebaskan). Data absensi tetap aman.",
        ]);
    }

    public function updateSettings(Request $request)
    {
        $validated = $request->validate([
            'auto_clean_enabled' => 'required|boolean',
            'retention_days'     => 'required|integer|in:30,60,90,180',
        ]);

        Setting::set('storage_auto_clean_enabled', $validated['auto_clean_enabled'] ? '1' : '0', false);
        Setting::set('storage_retention_days', (string) $validated['retention_days'], false);

        return response()->json([
            'status'  => 'success',
            'message' => 'Kebijakan retensi storage berhasil disimpan.',
        ]);
    }

    private function scanPublicDirectory(string $dir): array
    {
        $disk = Storage::disk('public');
        if (!$disk->exists($dir)) {
            return [
                'count'          => 0,
                'bytes'          => 0,
                'older_30_count' => 0,
                'older_30_bytes' => 0,
                'older_60_count' => 0,
                'older_60_bytes' => 0,
                'older_90_count' => 0,
                'older_90_bytes' => 0,
            ];
        }

        $t30 = now()->subDays(30)->timestamp;
        $t60 = now()->subDays(60)->timestamp;
        $t90 = now()->subDays(90)->timestamp;

        $stats = [
            'count'          => 0,
            'bytes'          => 0,
            'older_30_count' => 0,
            'older_30_bytes' => 0,
            'older_60_count' => 0,
            'older_60_bytes' => 0,
            'older_90_count' => 0,
            'older_90_bytes' => 0,
        ];

        foreach ($disk->allFiles($dir) as $file) {
            $size = (int) $disk->size($file);
            $mtime = $disk->lastModified($file);
            $stats['count']++;
            $stats['bytes'] += $size;

            if ($mtime < $t30) {
                $stats['older_30_count']++;
                $stats['older_30_bytes'] += $size;
            }
            if ($mtime < $t60) {
                $stats['older_60_count']++;
                $stats['older_60_bytes'] += $size;
            }
            if ($mtime < $t90) {
                $stats['older_90_count']++;
                $stats['older_90_bytes'] += $size;
            }
        }

        return $stats;
    }

    private function formatBytes(int|float $bytes): string
    {
        if ($bytes <= 0) {
            return '0 B';
        }
        $units = ['B', 'KB', 'MB', 'GB', 'TB'];
        $pow = (int) floor(log($bytes, 1024));
        $pow = min($pow, count($units) - 1);
        return round($bytes / (1024 ** $pow), 2) . ' ' . $units[$pow];
    }
}
