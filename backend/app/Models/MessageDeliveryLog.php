<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MessageDeliveryLog extends Model
{
    protected $fillable = [
        'student_id',
        'attendance_id',
        'channel',
        'provider',
        'recipient',
        'student_name',
        'class_name',
        'attendance_status',
        'source',
        'message_preview',
        'status',
        'response_detail',
        'sent_at',
    ];

    protected $casts = [
        'sent_at' => 'datetime',
    ];

    public function student()
    {
        return $this->belongsTo(Student::class);
    }

    public function attendance()
    {
        return $this->belongsTo(Attendance::class);
    }
}
