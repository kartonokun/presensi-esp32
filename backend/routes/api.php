<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AttendanceController;
use App\Http\Middleware\VerifyDeviceToken;

use App\Http\Controllers\Api\AiController;
use App\Http\Controllers\Api\DashboardController;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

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
