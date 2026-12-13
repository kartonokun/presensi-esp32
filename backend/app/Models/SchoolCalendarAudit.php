<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SchoolCalendarAudit extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'user_id',
        'entity_type',
        'entity_id',
        'action',
        'data_before',
        'data_after',
        'created_at',
    ];

    protected $casts = [
        'data_before' => 'array',
        'data_after'  => 'array',
        'created_at'  => 'datetime',
    ];
}
