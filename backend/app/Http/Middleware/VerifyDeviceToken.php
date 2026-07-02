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

        if (!$token || !Device::where('device_token', $token)->where('is_active', true)->exists()) {
            return response()->json(['status' => 'failed', 'message' => 'Unauthorized or Device Inactive'], 401);
        }

        return $next($request);
    }
}
