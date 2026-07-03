<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class UnregisteredCardScanned implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public string $rfidUid,
        public int $deviceId,
        public string $deviceName,
    ) {}

    public function broadcastOn(): array
    {
        return [
            new Channel('attendance'),
        ];
    }

    public function broadcastAs(): string
    {
        return 'unregistered.scanned';
    }

    public function broadcastWith(): array
    {
        return [
            'rfid_uid'    => $this->rfidUid,
            'device_id'   => $this->deviceId,
            'device_name' => $this->deviceName,
        ];
    }
}
