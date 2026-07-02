<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AttendanceController;
use App\Http\Middleware\VerifyDeviceToken;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

Route::middleware([VerifyDeviceToken::class])->group(function () {
    Route::post('/attendance/scan', [AttendanceController::class, 'scan']);
});
