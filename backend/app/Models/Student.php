<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class Student extends Model
{
    protected static function booted(): void
    {
        $clearStudentCaches = function () {
            $tz = Setting::get('timezone', 'Asia/Jakarta');
            Cache::forget('dashboard_stats_overall');
            Cache::forget('ai_recommendation_data');
            Cache::forget('attendance_today_' . Carbon::today($tz)->format('Y-m-d'));
            Cache::increment('attendance_cache_version');
        };

        static::saved(function (Student $student) use ($clearStudentCaches) {
            if ($student->wasChanged(['name', 'class_name'])) {
                MessageDeliveryLog::where('student_id', $student->id)->update([
                    'student_name' => $student->name,
                    'class_name'   => $student->class_name,
                ]);
            }
            $clearStudentCaches();
        });

        static::deleted(function () use ($clearStudentCaches) {
            $clearStudentCaches();
        });
    }
    protected $fillable = [
        'name',
        'nisn',
        'class_name',
        'rfid_uid',
        'parent_whatsapp',
        'parent_telegram_chat_id',
        'reference_photo_path',
        'reference_photos',
    ];

    protected $casts = [
        'reference_photos' => 'array',
    ];

    /**
     * URL foto referensi wajah siswa (nullable).
     */
    public function getReferencePhotoUrlAttribute(): ?string
    {
        if (!$this->reference_photo_path) return null;
        return asset('storage/' . $this->reference_photo_path);
    }

    /**
     * Daftar seluruh path foto referensi wajah siswa (multi-pose + fallback single path).
     *
     * @return string[]
     */
    public function getReferencePhotosList(): array
    {
        $paths = [];
        $photos = is_array($this->reference_photos) ? $this->reference_photos : [];

        foreach (['front', 'left', 'right'] as $pose) {
            if (!empty($photos[$pose])) {
                $paths[] = $photos[$pose];
            }
        }

        foreach ($photos as $pose => $path) {
            if (!in_array($pose, ['front', 'left', 'right'], true) && !empty($path)) {
                $paths[] = $path;
            }
        }

        if ($this->reference_photo_path && !in_array($this->reference_photo_path, $paths, true)) {
            $paths[] = $this->reference_photo_path;
        }

        return $paths;
    }

    public function attendances()
    {
        return $this->hasMany(Attendance::class);
    }
}
