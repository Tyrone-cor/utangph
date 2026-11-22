<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;

uses(RefreshDatabase::class);

it('setup pin successfully', function (): void {
    $user = User::factory()->withoutPin()->create();
    $token = $user->createToken('existing-client', ['*'])->plainTextToken;
    $this->withPinToken($token)->getJson('/v1/workspace')->assertProblemType('https://utangph.com/problems/pin-setup-required', 423);
    $this->getJson('/v1/auth/me')->assertOk()->assertJsonPath('data.has_pin', false);
    $response = $this->postJson('/v1/auth/pin/setup', ['pin' => '012345', 'pin_confirmation' => '012345'])
        ->assertOk()->assertHeader('Cache-Control', 'no-store, private')->assertJsonPath('data.has_pin', true);
    expect(Hash::check('012345', $user->refresh()->pin_hash ?? ''))->toBeTrue();
    expect($user->toArray())->not->toHaveKeys(['pin_hash', 'pin_version']);
    $this->withPinToken($token, $response->json('meta.unlock_token'))->getJson('/v1/workspace')->assertOk();
});

it('requires authentication', function (): void {
    $this->postJson('/v1/auth/pin/setup', [])
        ->assertProblem(401);
});

it('requires the auth:me ability', function (): void {
    $token = User::factory()->create()->createToken('test', ['workspace:read'])->plainTextToken;

    $this->withToken($token)
        ->postJson('/v1/auth/pin/setup', [])
        ->assertProblem(403);
});

it('does not allow setup to overwrite an existing PIN', function (): void {
    $user = User::factory()->create();
    $hash = $user->pin_hash;
    $this->withPinToken($user->createToken('test', ['auth:me'])->plainTextToken)
        ->postJson('/v1/auth/pin/setup', ['pin' => '999999', 'pin_confirmation' => '999999'])->assertProblem(409);
    expect($user->refresh()->pin_hash)->toBe($hash);
});

it('validates exactly six ASCII digits and confirmation', function (mixed $pin, mixed $confirmation): void {
    $user = User::factory()->withoutPin()->create();
    $this->withPinToken($user->createToken('test', ['auth:me'])->plainTextToken)
        ->postJson('/v1/auth/pin/setup', ['pin' => $pin, 'pin_confirmation' => $confirmation])->assertProblem(422);
    expect($user->refresh()->pin_hash)->toBeNull();
})->with([
    ['12345', '12345'], ['1234567', '1234567'], ['12345a', '12345a'], ['１２３４５６', '１２３４５６'],
    ['123456', '654321'], [123456, 123456], [' 123456', ' 123456'], [null, null], ['123456', null],
]);

it('requires a confirmed PIN at registration and never returns it', function (): void {
    Notification::fake();
    $input = ['name' => 'PIN User', 'email' => 'pin@example.test', 'password' => 'password123'];
    $this->postJson('/v1/auth/register', $input)->assertProblem(422);
    $this->postJson('/v1/auth/register', [...$input, 'pin' => '012345', 'pin_confirmation' => '654321'])->assertProblem(422);
    $response = $this->postJson('/v1/auth/register', [...$input, 'pin' => '012345', 'pin_confirmation' => '012345'])
        ->assertCreated()->assertJsonPath('data.has_pin', true)->assertJsonMissingPath('data.pin_hash')->assertJsonMissingPath('data.pin');
    $user = User::query()->where('email', $input['email'])->firstOrFail();
    expect(Hash::check('012345', $user->pin_hash ?? ''))->toBeTrue();
    $this->withPinToken($response->json('meta.token'))->getJson('/v1/workspace')->assertProblem(423);
});
