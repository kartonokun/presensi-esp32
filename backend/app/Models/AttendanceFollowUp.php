<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AttendanceFollowUp extends Model
{
    protected $fillable = [
        'student_id',
        'user_id',
        'period_type',
        'period_label',
        'academic_year',
        'attendance_rate',
        'category',
        'action_type',
        'officer_name',
        'notes',
        'action_date',
        'status',
        'updated_by',
    ];

    protected $casts = [
        'action_date'     => 'date:Y-m-d',
        'attendance_rate' => 'float',
    ];

    public function student()
    {
        return $this->belongsTo(Student::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
