<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Device;
use App\Events\DeviceConnected;
use App\Events\DeviceDisconnected;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Log;

class DeviceController extends Controller
{
    public function index()
    {
        $devices = Device::orderBy('created_at', 'desc')->get();

        // Auto-offline: mark stale devices (no heartbeat in the last 75 seconds)
        $cutoff = now()->subSeconds(75);
        $staleIds = $devices
            ->filter(fn($d) => $d->is_online
                && (!$d->last_heartbeat_at || $d->last_heartbeat_at->lt($cutoff)))
            ->pluck('id');

        if ($staleIds->isNotEmpty()) {
            Device::whereIn('id', $staleIds)->update(['is_online' => false]);
            $devices->each(function ($d) use ($staleIds) {
                if ($staleIds->contains($d->id)) {
                    $d->is_online = false;
                }
            });
        }

        return response()->json(['devices' => $devices]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name'     => 'required|string|max:255',
            'type'     => 'required|in:esp32_cam,esp32,esp8266',
            'location' => 'required|string|max:255',
        ]);

        $device = Device::create([
            'name'         => $validated['name'],
            'type'         => $validated['type'],
            'location'     => $validated['location'],
            'device_token' => Str::random(32),
            'is_active'    => true,
        ]);

        return response()->json([
            'message' => 'Perangkat berhasil ditambahkan',
            'device'  => $device,
        ], 201);
    }

    public function update(Request $request, Device $device)
    {
        $validated = $request->validate([
            'name'      => 'sometimes|string|max:255',
            'type'      => 'sometimes|in:esp32_cam,esp32,esp8266',
            'location'  => 'sometimes|string|max:255',
            'is_active' => 'sometimes|boolean',
        ]);

        $device->update($validated);

        return response()->json([
            'message' => 'Perangkat berhasil diperbarui',
            'device'  => $device,
        ]);
    }

    public function destroy(Device $device)
    {
        $device->delete();

        return response()->json([
            'message' => 'Perangkat berhasil dihapus',
        ]);
    }

    public function generateToken(Device $device)
    {
        $device->device_token = Str::random(32);
        $device->save();

        return response()->json([
            'message' => 'Token API perangkat berhasil diperbarui',
            'device'  => $device,
        ]);
    }

    public function online(Device $device)
    {
        $device->update(['is_online' => true, 'last_heartbeat_at' => now()]);
        DeviceConnected::dispatch($device);

        return response()->json([
            'status'  => 'success',
            'message' => 'Device marked online',
            'device'  => $device,
        ]);
    }

    public function offline(Device $device)
    {
        $device->update(['is_online' => false]);
        DeviceDisconnected::dispatch($device);

        return response()->json([
            'status'  => 'success',
            'message' => 'Device marked offline',
            'device'  => $device,
        ]);
    }

    /**
     * Mark device as online using device token (for ESP32 heartbeat).
     */
    public function onlineByToken(Request $request)
    {
        $token = $request->header('X-Device-Token');

        if (!$token) {
            return response()->json(['status' => 'failed', 'message' => 'Device token required'], 400);
        }

        $device = Device::where('device_token', $token)->first();

        if (!$device) {
            return response()->json(['status' => 'failed', 'message' => 'Device not found'], 404);
        }

        if (!$device->is_active) {
            return response()->json(['status' => 'failed', 'message' => 'Device tidak aktif'], 403);
        }

        // Always refresh heartbeat timestamp and local IP so auto-offline & live stream stay accurate
        $device->update([
            'is_online'         => true,
            'last_heartbeat_at' => now(),
            'ip_address'        => $request->input('ip_address') ?: $request->ip(),
        ]);

        return response()->json([
            'status'  => 'success',
            'message' => 'Device marked online',
            'device'  => $device,
        ]);
    }

    /**
     * Mark device as offline using device token.
     */
    public function offlineByToken(Request $request)
    {
        $token = $request->header('X-Device-Token');

        if (!$token) {
            return response()->json(['status' => 'failed', 'message' => 'Device token required'], 400);
        }

        $device = Device::where('device_token', $token)->first();

        if (!$device) {
            return response()->json(['status' => 'failed', 'message' => 'Device not found'], 404);
        }

        $device->update(['is_online' => false]);

        return response()->json([
            'status'  => 'success',
            'message' => 'Device marked offline',
            'device'  => $device,
        ]);
    }

    public function getStatus(int $id)
    {
        $device = Device::findOrFail($id);

        // Auto-offline: if last heartbeat > 2 minutes, mark as offline
        if ($device->is_online
            && $device->last_heartbeat_at
            && $device->last_heartbeat_at->diffInMinutes(now()) > 2
        ) {
            $device->update(['is_online' => false]);
            return response()->json(['is_online' => false]);
        }

        return response()->json(['is_online' => (bool) $device->is_online]);
    }
}
