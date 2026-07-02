<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Middleware\VerifyDeviceToken;

use App\Http\Controllers\Api\AiController;
use App\Http\Controllers\Api\DashboardController;

// Auth routes (public)
Route::post('/login', [AuthController::class, 'login']);

// Authenticated user routes
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/user', fn (Request $request) => $request->user());
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
});

// IoT Device routes
Route::middleware([VerifyDeviceToken::class])->group(function () {
    Route::post('/attendance/scan', [AttendanceController::class, 'scan']);
});

// Public Display routes
Route::get('/public/attendances/latest', [AttendanceController::class, 'publicLatest']);
Route::get('/public/devices', function () {
    return response()->json(\App\Models\Device::select('id', 'name', 'location')->get());
});

// React Dashboard routes (for simplification in MVP, no Auth on these read endpoints)
Route::get('/dashboard/stats', [DashboardController::class, 'stats']);
Route::get('/attendance/today', [DashboardController::class, 'today']);
Route::get('/attendance', [DashboardController::class, 'attendance']);
Route::get('/students', [DashboardController::class, 'students']);
Route::delete('/students/{id}', [DashboardController::class, 'deleteStudent']);
Route::get('/ai/recommendation', [AiController::class, 'getRecommendation']);

// Devices CRUD
use App\Http\Controllers\Api\DeviceController;
Route::get('/devices', [DeviceController::class, 'index']);
Route::post('/devices', [DeviceController::class, 'store']);
Route::put('/devices/{device}', [DeviceController::class, 'update']);
Route::delete('/devices/{device}', [DeviceController::class, 'destroy']);

// Settings
use App\Http\Controllers\Api\SettingController;
Route::get('/settings', [SettingController::class, 'index']);
Route::post('/settings', [SettingController::class, 'update']);
Route::get('/settings/api-keys', [SettingController::class, 'apiKeys']);
Route::post('/settings/api-keys', [SettingController::class, 'updateApiKeys']);
