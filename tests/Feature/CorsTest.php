<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    config()->set('cors.allowed_origins', ['https://app.example.com']);
});

it('lets a browser send conditional request headers', function (): void {
    $allowed = (string) $this->call('OPTIONS', '/v1/auth/me', [], [], [], [
        'HTTP_ORIGIN' => 'https://app.example.com',
        'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'PATCH',
        'HTTP_ACCESS_CONTROL_REQUEST_HEADERS' => 'If-Match, If-None-Match',
    ])
        ->assertNoContent()
        ->assertHeader('Access-Control-Allow-Origin', 'https://app.example.com')
        ->headers->get('Access-Control-Allow-Headers');

    expect(array_map(mb_strtolower(...), array_map(mb_trim(...), explode(',', $allowed))))->toContain('if-match', 'if-none-match');
});

it('lets a browser read the ETag it has to send back', function (): void {
    $token = User::factory()->create()->createToken('test', ['auth:me'])->plainTextToken;

    $exposed = (string) $this->withUnlockedToken($token)
        ->getJson('/v1/auth/me', ['Origin' => 'https://app.example.com'])
        ->assertOk()
        ->assertETag()
        ->headers->get('Access-Control-Expose-Headers');

    expect(array_map(mb_strtolower(...), array_map(mb_trim(...), explode(',', $exposed))))->toContain('etag', 'last-modified');
});

it('allows browser authentication and idempotent writes through preflight', function (): void {
    $allowed = (string) $this->call('OPTIONS', '/v1/auth/tokens', [], [], [], [
        'HTTP_ORIGIN' => 'https://app.example.com',
        'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'POST',
        'HTTP_ACCESS_CONTROL_REQUEST_HEADERS' => 'Authorization, Content-Type, Accept-Language, Idempotency-Key',
    ])
        ->assertNoContent()
        ->assertHeader('Access-Control-Allow-Origin', 'https://app.example.com')
        ->assertHeaderMissing('Access-Control-Allow-Credentials')
        ->headers->get('Access-Control-Allow-Headers');

    expect(array_map(mb_strtolower(...), array_map(mb_trim(...), explode(',', $allowed))))
        ->toContain('authorization', 'content-type', 'accept-language', 'idempotency-key');
});

it('does not allow an unconfigured browser origin', function (array $origins): void {
    config()->set('cors.allowed_origins', $origins);

    $allowed = $this->call('OPTIONS', '/v1/auth/me', [], [], [], [
        'HTTP_ORIGIN' => 'https://untrusted.example.com',
        'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'GET',
        'HTTP_ACCESS_CONTROL_REQUEST_HEADERS' => 'Authorization',
    ])
        ->assertNoContent()
        ->headers->get('Access-Control-Allow-Origin');

    expect($allowed)->not->toBe('*')->not->toBe('https://untrusted.example.com');
})->with([
    'one allowed origin' => [['https://app.example.com']],
    'multiple allowed origins' => [['https://app.example.com', 'https://admin.example.com']],
]);

it('exposes authentication and rate limit headers on browser errors', function (): void {
    $exposed = (string) $this->getJson('/v1/auth/me', ['Origin' => 'https://app.example.com'])
        ->assertProblem(401)
        ->assertHeader('Access-Control-Allow-Origin', 'https://app.example.com')
        ->assertHeader('WWW-Authenticate', 'Bearer')
        ->headers->get('Access-Control-Expose-Headers');

    expect(array_map(mb_strtolower(...), array_map(mb_trim(...), explode(',', $exposed))))
        ->toContain('www-authenticate', 'retry-after', 'x-ratelimit-limit', 'x-ratelimit-remaining', 'x-request-id');
});
