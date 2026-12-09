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
        'ip_address',
        'is_active',
        'last_seen_at',
        'is_online',
        'last_heartbeat_at',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'is_online' => 'boolean',
        'last_seen_at' => 'datetime',
        'last_heartbeat_at' => 'datetime',
    ];

    protected $appends = ['is_online'];

    public function getIsOnlineAttribute()
    {
        // Return WebSocket connection status (real-time)
        // This is updated by DeviceConnected/DeviceDisconnected events
        return (bool) ($this->attributes['is_online'] ?? false);
    }

    public function attendances()
    {
        return $this->hasMany(Attendance::class);
    }
}
