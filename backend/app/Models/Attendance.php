<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Attendance extends Model
{
    protected $fillable = [
        'student_id',
        'device_id',
        'type',
        'status',
        'source',
        'officer_name',
        'notes',
        'actual_checkout_at',
        'updated_by',
        'scanned_at',
        'photo_path',
    ];

    protected $casts = [
        'scanned_at' => 'datetime',
        'actual_checkout_at' => 'datetime',
    ];

    protected $appends = ['photo_url'];

    public function getPhotoUrlAttribute()
    {
        if ($this->photo_path) {
            // Note: Make sure to run php artisan storage:link
            return asset('storage/' . $this->photo_path);
        }
        return null;
    }

    public function student()
    {
        return $this->belongsTo(Student::class);
    }

    public function device()
    {
        return $this->belongsTo(Device::class);
    }
}
