<?php

declare(strict_types=1);

use App\Models\User;
use App\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\PersonalAccessToken;

uses(RefreshDatabase::class);

it('registers a user and returns a bearer token', function (): void {
    $this->freezeTime();
    Notification::fake();

    $response = $this->postJson('/v1/auth/register', [
        'name' => 'Jane Doe',
        'email' => 'jane@example.com',
        'password' => 'password123',
        'pin' => '123456',
        'pin_confirmation' => '123456',
        'device_name' => 'test-suite',
    ]);

    $response
        ->assertCreated()
        ->assertHeader('Content-Type', 'application/json')
        ->assertJsonStructure([
            'meta' => ['token', 'token_type', 'expires_at'],
            'data' => ['id', 'name', 'email', 'email_verified_at', 'created_at', 'updated_at'],
        ])
        ->assertJsonPath('meta.token_type', 'Bearer')
        ->assertJsonPath('meta.expires_at', now()->addDays(30)->toAtomString())
        ->assertJsonPath('data.email', 'jane@example.com');

    $user = User::query()->where('email', 'jane@example.com')->first();

    expect($user)->not->toBeNull();
    expect(PersonalAccessToken::query()->count())->toBe(1);
    Notification::assertSentTo($user, VerifyEmail::class);
});

it('logs in and returns a bearer token lasting thirty days', function (string $deviceName): void {
    $this->freezeTime();

    User::factory()->create([
        'email' => 'john@example.com',
        'password' => 'password123',
    ]);

    $response = $this->postJson('/v1/auth/login', [
        'email' => 'john@example.com',
        'password' => 'password123',
        'device_name' => $deviceName,
    ]);

    $response
        ->assertOk()
        ->assertHeader('Content-Type', 'application/json')
        ->assertJsonPath('meta.token_type', 'Bearer')
        ->assertJsonPath('meta.expires_at', now()->addDays(30)->toAtomString())
        ->assertJsonPath('data.email', 'john@example.com');

    expect(PersonalAccessToken::query()->count())->toBe(1);
})->with(['web-browser', 'ios-app', 'android-app']);

it('issues scoped tokens without wildcard ability', function (): void {
    $response = $this->postJson('/v1/auth/register', [
        'name' => 'Scoped User',
        'email' => 'scoped@example.com',
        'password' => 'password123',
        'pin' => '123456',
        'pin_confirmation' => '123456',
        'device_name' => 'ios-app',
    ])->assertCreated();

    $plainToken = (string) $response->json('meta.token');
    $tokenId = explode('|', $plainToken, 2)[0] ?? null;

    expect($tokenId)->not->toBeNull();

    $token = PersonalAccessToken::query()->findOrFail((int) $tokenId);

    expect($token->abilities)->toContain('auth:me');
    expect($token->abilities)->toContain('auth:logout');
    expect($token->abilities)->toContain('auth:verification:send');
    expect($token->abilities)->not->toContain('*');
});

it('rejects invalid credentials', function (): void {
    User::factory()->create([
        'email' => 'john@example.com',
        'password' => 'password123',
    ]);

    $this->postJson('/v1/auth/login', [
        'email' => 'john@example.com',
        'password' => 'wrong-password',
        'device_name' => 'ios-app',
    ])->assertUnprocessable()->assertJsonValidationErrors(['email']);
});

it('returns the authenticated user for me endpoint', function (): void {
    $user = User::factory()->create([
        'email' => 'me@example.com',
    ]);

    $token = $user->createToken('test-suite')->plainTextToken;

    $this->withUnlockedToken($token)
        ->getJson('/v1/auth/me')
        ->assertOk()
        ->assertHeader('Content-Type', 'application/json')
        ->assertJsonPath('data.email', 'me@example.com');
});

it('answers a repeat me request with 304 when the etag still matches', function (): void {
    $user = User::factory()->create();
    $token = $user->createToken('test-suite')->plainTextToken;

    $first = $this->withUnlockedToken($token)
        ->getJson('/v1/auth/me')
        ->assertOk()
        ->assertETag();

    $this->withUnlockedToken($token)
        ->withHeaders(['If-None-Match' => (string) $first->headers->get('ETag')])
        ->getJson('/v1/auth/me')
        ->assertNotModified();
});

it('revokes current token on logout', function (): void {
    $user = User::factory()->create();
    $token = $user->createToken('test-suite');

    $this->withUnlockedToken($token->plainTextToken)
        ->postJson('/v1/auth/logout')
        ->assertNoContent();

    expect(PersonalAccessToken::query()->whereKey($token->accessToken->id)->exists())->toBeFalse();
});

it('requires sanctum auth for protected routes', function (): void {
    $this->getJson('/v1/auth/me')->assertUnauthorized();
});
