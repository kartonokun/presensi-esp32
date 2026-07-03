<?php

namespace App\Events;

use App\Models\Attendance;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class AttendanceScanned implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Attendance $attendance)
    {
        $this->attendance = $attendance->load('student', 'device');
    }

    public function broadcastOn(): array
    {
        return [
            new Channel('attendance'),
        ];
    }

    public function broadcastAs(): string
    {
        return 'attendance.scanned';
    }

    public function broadcastWith(): array
    {
        return [
            'id'          => $this->attendance->id,
            'student'     => $this->attendance->student->name,
            'class'       => $this->attendance->student->class_name,
            'device'      => $this->attendance->device->location,
            'type'        => $this->attendance->type,
            'status'      => $this->attendance->status,
            'scanned_at'  => $this->attendance->scanned_at instanceof \DateTime ? $this->attendance->scanned_at->format('c') : (string) $this->attendance->scanned_at,
            'photo_url'   => $this->attendance->photo_url,
            'device_id'   => $this->attendance->device_id,
        ];
    }
}
