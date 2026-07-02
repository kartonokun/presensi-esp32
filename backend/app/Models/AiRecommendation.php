<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AiRecommendation extends Model
{
    protected $fillable = [
        'category',
        'recommendation',
        'raw_data',
        'generated_at',
    ];

    protected $casts = [
        'raw_data' => 'array',
        'generated_at' => 'datetime',
    ];
}
