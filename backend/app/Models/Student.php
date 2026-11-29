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
    ];

    /**
     * URL foto referensi wajah siswa (nullable).
     */
    public function getReferencePhotoUrlAttribute(): ?string
    {
        if (!$this->reference_photo_path) return null;
        return asset('storage/' . $this->reference_photo_path);
    }

    public function attendances()
    {
        return $this->hasMany(Attendance::class);
    }
}
