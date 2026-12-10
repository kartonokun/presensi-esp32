<?php

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

$rootDir = dirname(__DIR__);
$envFile = $rootDir . '/.env';

if (!is_file($envFile)) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => '.env not found on server']);
    exit;
}

$expectedToken = '';
foreach (file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
    $line = trim($line);
    if ($line === '' || str_starts_with($line, '#')) {
        continue;
    }
    if (str_starts_with($line, 'CI_DEPLOY_TOKEN=')) {
        $expectedToken = trim(substr($line, strlen('CI_DEPLOY_TOKEN=')), " \t\n\r\0\x0B\"'");
        break;
    }
}

if ($expectedToken === '') {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'CI_DEPLOY_TOKEN is not configured in .env']);
    exit;
}

$providedToken = $_SERVER['HTTP_X_DEPLOY_TOKEN'] ?? ($_POST['token'] ?? '');
if (!is_string($providedToken) || $providedToken === '' || !hash_equals($expectedToken, $providedToken)) {
    http_response_code(403);
    echo json_encode(['status' => 'error', 'message' => 'Unauthorized deploy token']);
    exit;
}

$zipPath = $rootDir . '/deploy.zip';
if (!is_file($zipPath)) {
    http_response_code(404);
    echo json_encode(['status' => 'error', 'message' => 'deploy.zip not found']);
    exit;
}

if (!class_exists(ZipArchive::class)) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'PHP ZipArchive extension is not enabled']);
    exit;
}

$zip = new ZipArchive();
$openResult = $zip->open($zipPath);
if ($openResult !== true) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'Failed to open deploy.zip', 'code' => $openResult]);
    exit;
}

$extracted = $zip->extractTo($rootDir);
$zip->close();

if (!$extracted) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'Failed to extract deploy.zip']);
    exit;
}

@unlink($zipPath);

$requiredDirs = [
    $rootDir . '/storage/logs',
    $rootDir . '/storage/app/public',
    $rootDir . '/storage/framework/cache/data',
    $rootDir . '/storage/framework/sessions',
    $rootDir . '/storage/framework/views',
    $rootDir . '/bootstrap/cache',
];
foreach ($requiredDirs as $dir) {
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
}

$artisanResults = [];
try {
    require $rootDir . '/vendor/autoload.php';
    $app = require $rootDir . '/bootstrap/app.php';
    $kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
    $kernel->bootstrap();

    $kernel->call('migrate', ['--force' => true]);
    $artisanResults['migrate'] = trim($kernel->output());

    if (App\Models\User::count() === 0) {
        $kernel->call('db:seed', ['--force' => true]);
        $artisanResults['db_seed'] = trim($kernel->output());
    } else {
        $artisanResults['db_seed'] = 'skipped (users already exist)';
    }

    $publicStorage = $rootDir . '/public/storage';
    if (!file_exists($publicStorage) && function_exists('symlink')) {
        @symlink($rootDir . '/storage/app/public', $publicStorage);
    }

    $kernel->call('config:cache');
    $artisanResults['config_cache'] = trim($kernel->output());

    // Note: route:cache skips/fails when Closure routes exist in api.php/web.php, so ensure no stale route cache remains
    @unlink($rootDir . '/bootstrap/cache/routes-v7.php');
    $kernel->call('route:clear');
    $artisanResults['route_clear'] = trim($kernel->output());
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'status' => 'partial',
        'extracted' => true,
        'message' => 'Extracted deploy.zip, but Artisan failed: ' . $e->getMessage(),
    ]);
    exit;
}

echo json_encode([
    'status' => 'ok',
    'extracted' => true,
    'artisan' => $artisanResults,
]);
