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
    ];

    public function attendances()
    {
        return $this->hasMany(Attendance::class);
    }
}
