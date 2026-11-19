<?php

declare(strict_types=1);

use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;

it('preserves the temporary directory when buffering a large JSON request', function (): void {
    $identifier = (string) Str::ulid();
    $temporaryDirectory = storage_path('framework/testing/serve-' . $identifier);
    $probeName = 'serve-probe-' . $identifier . '.php';
    $probePath = public_path($probeName);
    File::ensureDirectoryExists($temporaryDirectory);

    File::put($probePath, <<<'PHP'
        <?php

        declare(strict_types=1);

        header('Content-Type: application/json');
        $body = file_get_contents('php://input');
        echo json_encode([
            'temporary_directory' => realpath(sys_get_temp_dir()),
            'body_hash' => is_string($body) ? hash('sha256', $body) : null,
        ]);
        PHP);

    $socket = stream_socket_server('tcp://127.0.0.1:0');
    if (false === $socket) {
        throw new RuntimeException('Could not reserve a development server port.');
    }
    $address = stream_socket_get_name($socket, false);
    fclose($socket);
    if (false === $address) {
        throw new RuntimeException('Could not determine the development server port.');
    }

    $process = new Process([
        PHP_BINARY, 'artisan', 'serve', '--host=127.0.0.1',
        '--port=' . Str::afterLast($address, ':'), '--tries=1',
    ], base_path(), [
        'APP_ENV' => 'testing',
        'TEMP' => $temporaryDirectory,
        'TMP' => $temporaryDirectory,
        'TMPDIR' => $temporaryDirectory,
    ], timeout: 30);

    try {
        $process->start();
        $started = $process->waitUntil(static fn(string $type, string $output): bool => str_contains($output, 'Server running on'));
        expect($started)->toBeTrue($process->getOutput() . $process->getErrorOutput());

        $body = json_encode(['revision' => 0, 'state' => ['padding' => str_repeat('x', 3 * 1024 * 1024)]], JSON_THROW_ON_ERROR);
        $response = Http::connectTimeout(5)->timeout(10)->withBody($body, 'application/json')
            ->put('http://' . $address . '/' . $probeName);

        expect($response->successful())->toBeTrue()
            ->and($response->json('temporary_directory'))->toBe(realpath($temporaryDirectory))
            ->and($response->json('body_hash'))->toBe(hash('sha256', $body));
    } finally {
        $process->stop(3);
        File::delete($probePath);
        File::deleteDirectory($temporaryDirectory);
    }
});
