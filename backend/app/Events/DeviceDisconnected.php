<?php

namespace App\Events;

use App\Models\Device;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class DeviceDisconnected implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public Device $device,
    ) {
        // Database update is handled by controller before dispatching this event
        // This event is only responsible for broadcasting the status change
    }

    public function broadcastOn(): array
    {
        return [
            new Channel('devices'),
        ];
    }

    public function broadcastAs(): string
    {
        return 'device.disconnected';
    }

    public function broadcastWith(): array
    {
        return [
            'device_id' => $this->device->id,
            'device_name' => $this->device->name,
            'is_online' => false,
        ];
    }
}
