<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Student extends Model
{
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
