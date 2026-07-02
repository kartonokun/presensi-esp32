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

// React Dashboard routes (for simplification in MVP, no Auth on these read endpoints)
Route::get('/dashboard/stats', [DashboardController::class, 'stats']);
Route::get('/attendance/today', [DashboardController::class, 'today']);
Route::get('/attendance', [DashboardController::class, 'attendance']);
Route::get('/students', [DashboardController::class, 'students']);
Route::delete('/students/{id}', [DashboardController::class, 'deleteStudent']);
Route::get('/ai/recommendation', [AiController::class, 'getRecommendation']);
