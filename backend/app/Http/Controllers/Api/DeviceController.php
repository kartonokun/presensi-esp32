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
        return response()->json([
            'devices' => Device::orderBy('created_at', 'desc')->get()
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'type' => 'required|in:esp32_cam,esp32,esp8266',
            'location' => 'required|string|max:255',
        ]);

        $device = Device::create([
            'name' => $validated['name'],
            'type' => $validated['type'],
            'location' => $validated['location'],
            'device_token' => Str::random(32), // Auto generate secure token
            'is_active' => true,
        ]);

        return response()->json([
            'message' => 'Perangkat berhasil ditambahkan',
            'device' => $device
        ], 201);
    }

    public function update(Request $request, Device $device)
    {
        $validated = $request->validate([
            'name' => 'sometimes|string|max:255',
            'type' => 'sometimes|in:esp32_cam,esp32,esp8266',
            'location' => 'sometimes|string|max:255',
            'is_active' => 'sometimes|boolean',
        ]);

        $device->update($validated);

        return response()->json([
            'message' => 'Perangkat berhasil diperbarui',
            'device' => $device
        ]);
    }




    public function generateToken(Device $device)
    {
        $device->device_token = Str::random(32);
        $device->save();

        return response()->json([
            'message' => 'Token API perangkat berhasil diperbarui',
            'device' => $device
        ]);
    }

    public function online(Device $device)
    {
        DeviceConnected::dispatch($device);

        return response()->json([
            'status' => 'success',
            'message' => 'Device marked online',
            'device' => $device
        ]);
    }

    public function offline(Device $device)
    {
        DeviceDisconnected::dispatch($device);

        return response()->json([
            'status' => 'success',
            'message' => 'Device marked offline',
            'device' => $device
        ]);
    }

    /**
     * Mark device as online using device token (for ESP32 WebSocket auth)
     */
    public function onlineByToken(Request $request)
    {
        $token = $request->header('X-Device-Token');
        
        if (!$token) {
            return response()->json([
                'status' => 'failed',
                'message' => 'Device token required'
            ], 400);
        }

        $device = Device::where('device_token', $token)->first();

        if (!$device) {
            return response()->json([
                'status' => 'failed',
                'message' => 'Device not found'
            ], 404);
        }

        // Update is_online directly - instant response
        $device->update(['is_online' => true, 'last_heartbeat_at' => now()]);
        
        // Broadcast for real-time dashboard update (wrap in try-catch to prevent Reverb errors from crashing API)
        try {
            DeviceConnected::dispatch($device);
        } catch (\Exception $e) {
            Log::warning('Broadcasting DeviceConnected failed', ['error' => $e->getMessage()]);
            // Continue anyway - device is already marked online in database
        }

        return response()->json([
            'status' => 'success',
            'message' => 'Device marked online',
            'device' => $device
        ]);
    }

    /**
     * Mark device as offline using device token (for ESP32 WebSocket auth)
     */
    public function offlineByToken(Request $request)
    {
        $token = $request->header('X-Device-Token');
        
        if (!$token) {
            return response()->json([
                'status' => 'failed',
                'message' => 'Device token required'
            ], 400);
        }

        $device = Device::where('device_token', $token)->first();

        if (!$device) {
            return response()->json([
                'status' => 'failed',
                'message' => 'Device not found'
            ], 404);
        }

        // Update is_online directly - instant response
        $device->update(['is_online' => false]);
        
        // Broadcast for real-time dashboard update (wrap in try-catch to prevent Reverb errors from crashing API)
        try {
            DeviceDisconnected::dispatch($device);
        } catch (\Exception $e) {
            Log::warning('Broadcasting DeviceDisconnected failed', ['error' => $e->getMessage()]);
            // Continue anyway - device is already marked offline in database
        }

        return response()->json([
            'status' => 'success',
            'message' => 'Device marked offline',
            'device' => $device
        ]);
    }
}
