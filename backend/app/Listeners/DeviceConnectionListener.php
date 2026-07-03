<?php

namespace App\Listeners;

use Illuminate\Support\Facades\Log;
use App\Events\DeviceConnected;
use App\Events\DeviceDisconnected;
use App\Models\Device;

class DeviceConnectionListener
{
    /**
     * Handle device connected event
     */
    public function handleConnected(DeviceConnected $event)
    {
        Log::info('[Device] Connected', [
            'device_id' => $event->device->id,
            'device_name' => $event->device->name,
        ]);

        // Broadcast to dashboard via WebSocket
        broadcast($event)->toOthers();
    }

    /**
     * Handle device disconnected event
     */
    public function handleDisconnected(DeviceDisconnected $event)
    {
        Log::info('[Device] Disconnected', [
            'device_id' => $event->device->id,
            'device_name' => $event->device->name,
        ]);

        // Broadcast to dashboard via WebSocket
        broadcast($event)->toOthers();
    }
}
