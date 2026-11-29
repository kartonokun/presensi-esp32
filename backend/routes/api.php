<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Middleware\VerifyDeviceToken;

use App\Http\Controllers\Api\AiController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\AttendanceLogController;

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
    Route::get('/attendance', [AttendanceLogController::class, 'index']);
});

Route::get('/rfid/latest', [AttendanceController::class, 'getLatestRfid']);

// Public Display routes
Route::get('/public/attendances/latest', [AttendanceController::class, 'publicLatest']);
Route::get('/public/devices', function () {
    return response()->json(\App\Models\Device::select('id', 'name', 'location')->get());
});

// Dashboard & Management Routes (Secured)
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/dashboard/stats', [DashboardController::class, 'stats']);
    Route::get('/attendance/today', [DashboardController::class, 'today']);
    Route::get('/attendance', [DashboardController::class, 'attendance']);
    Route::get('/dashboard/trend', [DashboardController::class, 'attendanceTrend']);
    
    Route::get('/students', [DashboardController::class, 'students']);
    Route::post('/students', [DashboardController::class, 'store']);
    Route::put('/students/{id}', [DashboardController::class, 'update']);
    Route::delete('/students/{id}', [DashboardController::class, 'deleteStudent']);
    Route::get('/students/template/download', [DashboardController::class, 'downloadTemplate']);
    Route::post('/students/import', [DashboardController::class, 'importCsv']);
    // Face enroll
    Route::post('/students/{student}/enroll-face', [DashboardController::class, 'enrollFace']);
    Route::delete('/students/{student}/enroll-face', [DashboardController::class, 'deleteEnrolledFace']);
    
    // Users Management
    Route::apiResource('users', \App\Http\Controllers\Api\UserController::class)->except(['show']);
});

Route::get('/ai/recommendation', [AiController::class, 'getRecommendation']);

// Devices CRUD (protected)
use App\Http\Controllers\Api\DeviceController;
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/devices', [DeviceController::class, 'index']);
    Route::post('/devices', [DeviceController::class, 'store']);
    Route::put('/devices/{device}', [DeviceController::class, 'update']);
    Route::delete('/devices/{device}', [DeviceController::class, 'destroy']);
    Route::post('/devices/{device}/generate-token', [DeviceController::class, 'generateToken']);
    Route::post('/devices/{device}/online', [DeviceController::class, 'online']);
    Route::post('/devices/{device}/offline', [DeviceController::class, 'offline']);
    Route::get('/devices/{id}/status', [DeviceController::class, 'getStatus']);
});
// Public device heartbeat endpoints (authenticated by X-Device-Token header)
Route::post('/devices/online-by-token', [DeviceController::class, 'onlineByToken']);
Route::post('/devices/offline-by-token', [DeviceController::class, 'offlineByToken']);

// Settings
use App\Http\Controllers\Api\SettingController;
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/settings', [SettingController::class, 'index']);
    Route::post('/settings', [SettingController::class, 'update']);
    Route::get('/settings/api-keys', [SettingController::class, 'apiKeys']);
    Route::post('/settings/api-keys', [SettingController::class, 'updateApiKeys']);
});
Route::get('/settings/public', [SettingController::class, 'publicConfig']);
