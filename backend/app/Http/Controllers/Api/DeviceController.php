<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Device;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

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
            'location' => 'required|string|max:255',
        ]);

        $device = Device::create([
            'name' => $validated['name'],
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
            'location' => 'sometimes|string|max:255',
            'is_active' => 'sometimes|boolean',
        ]);

        $device->update($validated);

        return response()->json([
            'message' => 'Perangkat berhasil diperbarui',
            'device' => $device
        ]);
    }

    public function destroy(Device $device)
    {
        $device->delete();

        return response()->json([
            'message' => 'Perangkat berhasil dihapus'
        ]);
    }
}
