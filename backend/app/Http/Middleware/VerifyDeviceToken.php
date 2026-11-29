<?php

namespace App\Http\Middleware;

use App\Models\Device;
use Closure;
use Illuminate\Http\Request;

class VerifyDeviceToken
{
    public function handle(Request $request, Closure $next)
    {
        $token = $request->header('X-Device-Token');

        // Find device once and store it on the request — avoids a second DB query in controllers
        $device = Device::where('device_token', $token)->first();

        if (!$device) {
            return response()->json(['status' => 'failed', 'message' => 'Device tidak ditemukan'], 401);
        }

        if (!$device->is_active) {
            return response()->json(['status' => 'failed', 'message' => 'Device tidak aktif'], 403);
        }

        // Attach the resolved Device model so controllers can read it without a second query
        $request->attributes->set('device', $device);

        return $next($request);
    }
}
