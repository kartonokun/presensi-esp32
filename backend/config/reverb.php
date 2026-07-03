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
            'allowed_origins' => ['localhost', '127.0.0.1', 'http://localhost:5173'],
            'disable_cors' => false,
            'allowed_origin_patterns' => [],
        ],
    ],
    'host' => env('REVERB_HOST', '0.0.0.0'),
    'port' => env('REVERB_PORT', 8080),
    'protocol' => env('REVERB_PROTOCOL', 'http'),
    'debug' => env('APP_DEBUG', false),
    
    // Performance tuning
    'max_connections' => 10000,
    'max_channels_per_connection' => 100,
    'max_events_per_minute' => 500,
    
    // Heartbeat & keepalive
    'heartbeat_interval' => 45,
    'heartbeat_timeout' => 60,
    
    // Connection management
    'connection_timeout' => 90,
    'shutdown_timeout' => 30,
];
