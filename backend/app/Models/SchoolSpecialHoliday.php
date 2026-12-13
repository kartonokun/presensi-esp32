<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SchoolSpecialHoliday extends Model
{
    protected $fillable = [
        'name',
        'type',
        'start_date',
        'end_date',
        'notes',
        'is_active',
    ];

    protected $casts = [
        'start_date' => 'date:Y-m-d',
        'end_date'   => 'date:Y-m-d',
        'is_active'  => 'boolean',
    ];
}
