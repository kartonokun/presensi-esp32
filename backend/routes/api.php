<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Middleware\EnsureAdminRole;
use App\Http\Middleware\VerifyDeviceToken;

use App\Http\Controllers\Api\AiController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\AttendanceLogController;
use App\Http\Controllers\Api\ManualAttendanceController;
use App\Http\Controllers\Api\EvaluationController;
use App\Http\Controllers\Api\SchoolCalendarController;
use App\Http\Controllers\Api\MessageLogController;
use App\Http\Controllers\Api\StorageController;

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
    $cutoff = now()->subSeconds(75);
    $devices = \App\Models\Device::where('is_active', true)
        ->select('id', 'name', 'location', 'type', 'is_online', 'ip_address', 'last_heartbeat_at')
        ->get()
        ->map(function ($d) use ($cutoff) {
            $online = (bool) $d->is_online && $d->last_heartbeat_at && $d->last_heartbeat_at->gte($cutoff);
            return [
                'id'         => $d->id,
                'name'       => $d->name,
                'location'   => $d->location,
                'type'       => $d->type,
                'is_online'  => $online,
                'ip_address' => $d->ip_address,
            ];
        });

    return response()->json($devices);
});

// Dashboard & Management Routes (Secured)
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/dashboard/stats', [DashboardController::class, 'stats']);
    Route::get('/attendance/today', [DashboardController::class, 'today']);
    Route::get('/attendance', [DashboardController::class, 'attendance']);
    Route::get('/attendance/export', [DashboardController::class, 'exportAttendance']);
    Route::get('/attendance/recap/weekly', [DashboardController::class, 'weeklyRecap']);
    Route::get('/attendance/recap/weekly/export', [DashboardController::class, 'exportWeeklyRecap']);
    Route::get('/attendance/recap/monthly', [DashboardController::class, 'monthlyRecap']);
    Route::get('/attendance/recap/monthly/export', [DashboardController::class, 'exportMonthlyRecap']);
    Route::get('/manual-attendance', [ManualAttendanceController::class, 'index']);
    Route::get('/manual-attendance/export', [ManualAttendanceController::class, 'export']);
    Route::post('/manual-attendance/correct', [ManualAttendanceController::class, 'correct']);
    Route::post('/manual-attendance/mass', [ManualAttendanceController::class, 'massUpdate']);
    // Evaluasi Kehadiran & Tindak Lanjut & Hari Libur
    Route::get('/evaluations', [EvaluationController::class, 'index']);
    Route::get('/evaluations/export', [EvaluationController::class, 'export']);
    Route::get('/evaluations/students/{student}', [EvaluationController::class, 'studentDetail']);
    Route::get('/evaluations/follow-ups', [EvaluationController::class, 'followUps']);
    Route::post('/evaluations/follow-ups', [EvaluationController::class, 'storeFollowUp']);
    Route::put('/evaluations/follow-ups/{followUp}', [EvaluationController::class, 'updateFollowUp']);
    Route::get('/evaluations/config', [EvaluationController::class, 'getConfig']);
    Route::post('/evaluations/config', [EvaluationController::class, 'updateConfig']);
    Route::post('/evaluations/academic-years', [EvaluationController::class, 'addAcademicYear']);
    Route::post('/evaluations/ai-analysis', [EvaluationController::class, 'aiAnalysis']);
    Route::get('/holidays', [EvaluationController::class, 'holidays']);
    Route::post('/holidays', [EvaluationController::class, 'storeHoliday']);
    Route::delete('/holidays/{holiday}', [EvaluationController::class, 'destroyHoliday']);
    // Kalender Akademik & Hari Libur (Pengaturan Sistem)
    Route::get('/calendar/overview', [SchoolCalendarController::class, 'overview']);
    Route::get('/calendar/date', [SchoolCalendarController::class, 'dateDetail']);
    Route::get('/calendar/periods', [SchoolCalendarController::class, 'periods']);
    Route::post('/calendar/periods', [SchoolCalendarController::class, 'storePeriod']);
    Route::put('/calendar/periods/{period}', [SchoolCalendarController::class, 'updatePeriod']);
    Route::delete('/calendar/periods/{period}', [SchoolCalendarController::class, 'destroyPeriod']);
    Route::post('/calendar/periods/{period}/activate', [SchoolCalendarController::class, 'activatePeriod']);
    Route::get('/calendar/weekly-holidays', [SchoolCalendarController::class, 'weeklyHolidays']);
    Route::post('/calendar/weekly-holidays', [SchoolCalendarController::class, 'updateWeeklyHolidays']);
    Route::post('/calendar/weekly-holidays/reset', [SchoolCalendarController::class, 'resetWeeklyHolidays']);
    Route::get('/calendar/special-holidays', [SchoolCalendarController::class, 'specialHolidays']);
    Route::post('/calendar/special-holidays', [SchoolCalendarController::class, 'storeSpecialHoliday']);
    Route::put('/calendar/special-holidays/{holiday}', [SchoolCalendarController::class, 'updateSpecialHoliday']);
    Route::delete('/calendar/special-holidays/{holiday}', [SchoolCalendarController::class, 'destroySpecialHoliday']);
    Route::get('/calendar/academic-events', [SchoolCalendarController::class, 'academicEvents']);
    Route::post('/calendar/academic-events', [SchoolCalendarController::class, 'storeAcademicEvent']);
    Route::put('/calendar/academic-events/{event}', [SchoolCalendarController::class, 'updateAcademicEvent']);
    Route::delete('/calendar/academic-events/{event}', [SchoolCalendarController::class, 'destroyAcademicEvent']);
    Route::get('/calendar/audits', [SchoolCalendarController::class, 'audits']);
    Route::get('/message-logs', [MessageLogController::class, 'index']);
    Route::get('/dashboard/trend', [DashboardController::class, 'attendanceTrend']);

    // Storage Management (Administrator only)
    Route::middleware(EnsureAdminRole::class)->group(function () {
        Route::get('/storage', [StorageController::class, 'index']);
        Route::post('/storage/cleanup', [StorageController::class, 'cleanup']);
        Route::post('/storage/settings', [StorageController::class, 'updateSettings']);
    });
    
    Route::get('/students', [DashboardController::class, 'students']);
    Route::get('/students/export', [DashboardController::class, 'exportStudents']);
    Route::post('/students', [DashboardController::class, 'store']);
    Route::put('/students/{id}', [DashboardController::class, 'update']);
    Route::delete('/students/{id}', [DashboardController::class, 'deleteStudent']);
    Route::get('/students/template/download', [DashboardController::class, 'downloadTemplate']);
    Route::post('/students/import', [DashboardController::class, 'importCsv']);
    Route::get('/students/promote/preview', [DashboardController::class, 'promotePreview']);
    Route::post('/students/promote', [DashboardController::class, 'promoteStudents']);
    // Face enroll & card register
    Route::post('/students/{student}/enroll-face', [DashboardController::class, 'enrollFace']);
    Route::delete('/students/{student}/enroll-face', [DashboardController::class, 'deleteEnrolledFace']);
    Route::post('/students/enroll-cam-request', [DashboardController::class, 'requestCamCapture']);
    Route::get('/students/enroll-cam-latest', [DashboardController::class, 'getLatestCamCapture']);
    Route::post('/students/register-card-request', [DashboardController::class, 'requestCardScan']);
    
    // Users Management (Administrator only)
    Route::middleware(EnsureAdminRole::class)->group(function () {
        Route::apiResource('users', \App\Http\Controllers\Api\UserController::class)->except(['show']);
    });
});

Route::get('/ai/recommendation', [AiController::class, 'getRecommendation']);

// Devices CRUD (read for authenticated scan dropdown; write/manage Administrator only)
use App\Http\Controllers\Api\DeviceController;
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/devices', [DeviceController::class, 'index']);
    Route::get('/devices/{id}/status', [DeviceController::class, 'getStatus']);
    Route::middleware(EnsureAdminRole::class)->group(function () {
        Route::post('/devices', [DeviceController::class, 'store']);
        Route::put('/devices/{device}', [DeviceController::class, 'update']);
        Route::delete('/devices/{device}', [DeviceController::class, 'destroy']);
        Route::post('/devices/{device}/generate-token', [DeviceController::class, 'generateToken']);
        Route::post('/devices/{device}/online', [DeviceController::class, 'online']);
        Route::post('/devices/{device}/offline', [DeviceController::class, 'offline']);
    });
});
// Public device heartbeat endpoints (authenticated by X-Device-Token header)
Route::post('/devices/online-by-token', [DeviceController::class, 'onlineByToken']);
Route::post('/devices/offline-by-token', [DeviceController::class, 'offlineByToken']);

// Settings (Administrator only)
use App\Http\Controllers\Api\SettingController;
Route::middleware(['auth:sanctum', EnsureAdminRole::class])->group(function () {
    Route::get('/settings', [SettingController::class, 'index']);
    Route::post('/settings', [SettingController::class, 'update']);
    Route::get('/settings/api-keys', [SettingController::class, 'apiKeys']);
    Route::post('/settings/api-keys', [SettingController::class, 'updateApiKeys']);
    Route::post('/settings/test-connection', [SettingController::class, 'testApiKeyConnection']);
    Route::post('/settings/toggle-group', [SettingController::class, 'toggleApiKeyGroup']);
});
Route::get('/settings/public', [SettingController::class, 'publicConfig']);
