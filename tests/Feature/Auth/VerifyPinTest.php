<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;

uses(RefreshDatabase::class);

it('verify pin successfully', function (): void {
    $user = User::factory()->create();
    $token = $user->createToken('test', ['*'])->plainTextToken;
    $this->withPinToken($token)->getJson('/v1/workspace')->assertProblem(423);
    $response = $this->postJson('/v1/auth/pin/verify', ['pin' => '123456'])->assertOk()->assertJsonStructure(['meta' => ['unlock_token', 'expires_at']]);
    $this->withPinToken($token, $response->json('meta.unlock_token'))->getJson('/v1/workspace')->assertOk();
});

it('requires authentication', function (): void {
    $this->postJson('/v1/auth/pin/verify', [])
        ->assertProblem(401);
});

it('requires the auth:me ability', function (): void {
    $token = User::factory()->create()->createToken('test', ['workspace:read'])->plainTextToken;

    $this->withToken($token)
        ->postJson('/v1/auth/pin/verify', [])
        ->assertProblem(403);
});

it('limits incorrect PINs across tokens, IP addresses and PIN change attempts', function (): void {
    $this->freezeTime();
    $user = User::factory()->create();
    $token = $user->createToken('first', ['*'])->plainTextToken;
    $second = $user->createToken('second', ['*'])->plainTextToken;
    $unlock = $this->withPinToken($token)->postJson('/v1/auth/pin/verify', ['pin' => '123456'])->json('meta.unlock_token');
    for ($i = 0; $i < 3; $i++) {
        $this->withPinToken($second)->postJson('/v1/auth/pin/verify', ['pin' => '999999'])->assertProblem(422)->assertJsonPath('detail', __('api.pin.incorrect'));
    }
    for ($i = 0; $i < 2; $i++) {
        $this->withPinToken($token, $unlock)->putJson('/v1/auth/pin', ['current_pin' => '999999', 'pin' => '012345', 'pin_confirmation' => '012345'])->assertProblem(422);
    }
    $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.123'])->withPinToken($second)
        ->postJson('/v1/auth/pin/verify', ['pin' => '123456'])->assertProblem(429)->assertHeader('Retry-After', '900');
    $this->travel(901)->seconds();
    $this->postJson('/v1/auth/pin/verify', ['pin' => '123456'])->assertOk();
});

it('binds unlock credentials to their sign-in token and expires them', function (): void {
    $this->freezeTime();
    $user = User::factory()->create();
    $token = $user->createToken('first', ['*'])->plainTextToken;
    $other = $user->createToken('second', ['*'])->plainTextToken;
    $secret = $this->withPinToken($token)->postJson('/v1/auth/pin/verify', ['pin' => '123456'])->json('meta.unlock_token');
    $this->withPinToken($other, $secret)->getJson('/v1/workspace')->assertProblem(423);
    $this->withPinToken($token, 'forged')->getJson('/v1/workspace')->assertProblem(423);
    $this->travel(721)->minutes();
    $this->withPinToken($token, $secret)->getJson('/v1/workspace')->assertProblem(423);
});

it('refuses an idempotent response replay after the application locks', function (): void {
    $user = User::factory()->create();
    $token = $user->createToken('test', ['*'])->plainTextToken;
    $secret = $this->withPinToken($token)->postJson('/v1/auth/pin/verify', ['pin' => '123456'])->json('meta.unlock_token');
    $input = ['name' => 'limited-key', 'abilities' => ['auth:me']];
    $this->withPinToken($token, $secret)->withHeader('Idempotency-Key', 'pin-replay-test')->postJson('/v1/auth/tokens', $input)->assertCreated();
    $this->deleteJson('/v1/auth/pin/unlock')->assertNoContent();
    $this->postJson('/v1/auth/tokens', $input)->assertProblemType('https://utangph.com/problems/pin-verification-required', 423);
});

it('blocks direct access to every protected feature before model binding or idempotency replay', function (): void {
    $user = User::factory()->create();
    $token = $user->createToken('test', ['*'])->plainTextToken;
    $this->withPinToken($token);
    $count = 0;
    foreach (Route::getRoutes() as $route) {
        if ( ! in_array('auth:sanctum', $route->gatherMiddleware(), true) || in_array($route->getName(), ['v1.auth.me', 'v1.auth.logout', 'v1.auth.pin.setup', 'v1.auth.pin.verify', 'v1.auth.pin.lock'], true)) {
            continue;
        }
        $path = preg_replace_callback('/\{([^}]+)\}/', static fn(array $matches): string => match ($matches[1]) {
            'token_id' => '1',
            'token' => str_repeat('a', 64),
            default => '01aaaaaaaaaaaaaaaaaaaaaaaa',
        }, $route->uri());
        expect($path)->toBeString();
        $this->json($route->methods()[0], '/' . $path)->assertProblemType('https://utangph.com/problems/pin-verification-required', 423);
        $count++;
    }
    expect($count)->toBeGreaterThan(30);
});
