<?php

use Illuminate\Support\Facades\Route;

// Serve public storage files cleanly even when cPanel disables PHP symlink()
Route::get('/storage/{path}', function (string $path) {
    $baseDir = realpath(storage_path('app/public'));
    $fullPath = $baseDir ? realpath($baseDir . DIRECTORY_SEPARATOR . ltrim($path, '/\\')) : false;

    if (!$baseDir || !$fullPath || !str_starts_with($fullPath, $baseDir . DIRECTORY_SEPARATOR) || !is_file($fullPath)) {
        abort(404);
    }

    return response()->file($fullPath, [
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
