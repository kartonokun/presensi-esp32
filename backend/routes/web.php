<?php

use Illuminate\Support\Facades\Route;

// Serve built React SPA from public/index.html in production (cPanel single-domain deploy)
Route::get('/{any?}', function () {
    $spaIndex = public_path('index.html');
    if (file_exists($spaIndex)) {
        return response(file_get_contents($spaIndex), 200, ['Content-Type' => 'text/html; charset=UTF-8']);
    }

    return view('welcome');
})->where('any', '^(?!api|storage|up).*$');
