<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SchoolWeeklyHoliday extends Model
{
    protected $fillable = [
        'day_of_week',
        'day_name',
        'is_holiday',
    ];

    protected $casts = [
        'day_of_week' => 'integer',
        'is_holiday'  => 'boolean',
    ];
}
