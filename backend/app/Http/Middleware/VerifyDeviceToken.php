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
        $device = $token ? Device::where('device_token', $token)->where('is_active', true)->first() : null;

        if (!$device) {
            return response()->json(['status' => 'failed', 'message' => 'Unauthorized or Device Inactive'], 401);
        }

        // Attach the resolved Device model so controllers can read it without a second query
        $request->attributes->set('device', $device);

        return $next($request);
    }
}
