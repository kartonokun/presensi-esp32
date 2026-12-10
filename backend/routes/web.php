<?php

use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;

// Serve public storage files cleanly even when cPanel disables PHP symlink()
Route::get('/storage/{path}', function (string $path) {
    $cleanPath = ltrim(str_replace(['..', '\\'], ['', '/'], $path), '/');

    if ($cleanPath === '' || !Storage::disk('public')->exists($cleanPath)) {
        abort(404);
    }

    return Storage::disk('public')->response($cleanPath, null, [
        'Cache-Control' => 'public, max-age=86400',
    ]);
})->where('path', '.*');

// Serve built React SPA from public/index.html in production (cPanel single-domain deploy)
Route::get('/{any?}', function () {
    $spaIndex = public_path('index.html');
    if (file_exists($spaIndex)) {
        return response(file_get_contents($spaIndex), 200, ['Content-Type' => 'text/html; charset=UTF-8']);
    }

    return view('welcome');
})->where('any', '^(?!api|storage|up).*$');
