<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AttendanceAuditLog extends Model
{
    protected $fillable = [
        'attendance_id',
        'student_id',
        'user_id',
        'attendance_date',
        'action',
        'previous_status',
        'new_status',
        'officer_name',
        'notes',
        'actual_checkout_at',
        'wa_status',
        'wa_dedup_key',
    ];

    protected $casts = [
        'attendance_date' => 'date',
        'actual_checkout_at' => 'datetime',
    ];

    public function student()
    {
        return $this->belongsTo(Student::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function attendance()
    {
        return $this->belongsTo(Attendance::class);
    }
}
