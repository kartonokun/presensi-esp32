<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Device extends Model
{
    protected $fillable = [
        'name',
        'type',
        'device_token',
        'location',
        'is_active',
    ];

    public function attendances()
    {
        return $this->hasMany(Attendance::class);
    }
}
