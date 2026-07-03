<?php

return [
    'apps' => [
        [
            'id' => env('REVERB_APP_ID', 'presensi-app'),
            'name' => env('APP_NAME', 'Laravel'),
            'key' => env('REVERB_APP_KEY'),
            'secret' => env('REVERB_APP_SECRET'),
            'path' => env('REVERB_PATH_PREFIX', '/app'),
            'capacity' => null,
            'allowed_origins' => [],
            'disable_cors' => false,
            'allowed_origin_patterns' => [],
        ],
    ],
    'host' => env('REVERB_HOST', '0.0.0.0'),
    'port' => env('REVERB_PORT', 8080),
    'protocol' => env('REVERB_PROTOCOL', 'http'),
    'debug' => env('APP_DEBUG', false),
    'heartbeat_interval' => 45,
    'heartbeat_timeout' => 60,
];
