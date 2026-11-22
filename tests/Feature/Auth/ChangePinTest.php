<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('change pin successfully', function (): void {
    $user = User::factory()->create();
    $token = $user->createToken('first', ['*'])->plainTextToken;
    $other = $user->createToken('second', ['*'])->plainTextToken;
    $firstUnlock = $this->withPinToken($token)->postJson('/v1/auth/pin/verify', ['pin' => '123456'])->json('meta.unlock_token');
    $otherUnlock = $this->withPinToken($other)->postJson('/v1/auth/pin/verify', ['pin' => '123456'])->json('meta.unlock_token');
    $response = $this->withPinToken($token, $firstUnlock)->putJson('/v1/auth/pin', ['current_pin' => '123456', 'pin' => '012345', 'pin_confirmation' => '012345'])->assertOk();
    $this->withPinToken($other, $otherUnlock)->getJson('/v1/workspace')->assertProblem(423);
    $this->withPinToken($token, $firstUnlock)->getJson('/v1/workspace')->assertProblem(423);
    $this->withPinToken($token, $response->json('meta.unlock_token'))->getJson('/v1/workspace')->assertOk();
    $this->postJson('/v1/auth/pin/verify', ['pin' => '123456'])->assertProblem(422);
    $this->postJson('/v1/auth/pin/verify', ['pin' => '012345'])->assertOk();
});

it('requires authentication', function (): void {
    $this->putJson('/v1/auth/pin', [])
        ->assertProblem(401);
});

it('requires the auth:me ability', function (): void {
    $token = User::factory()->create()->createToken('test', ['workspace:read'])->plainTextToken;

    $this->withToken($token)
        ->putJson('/v1/auth/pin', [])
        ->assertProblem(403);
});

it('requires the current PIN and matching confirmation without changing the hash on failure', function (): void {
    $user = User::factory()->create();
    $hash = $user->pin_hash;
    $token = $user->createToken('test', ['*'])->plainTextToken;
    $secret = $this->withPinToken($token)->postJson('/v1/auth/pin/verify', ['pin' => '123456'])->json('meta.unlock_token');
    $this->withPinToken($token, $secret)->putJson('/v1/auth/pin', ['current_pin' => '999999', 'pin' => '012345', 'pin_confirmation' => '012345'])->assertProblem(422);
    $this->putJson('/v1/auth/pin', ['current_pin' => '123456', 'pin' => '012345', 'pin_confirmation' => '000000'])->assertProblem(422);
    expect($user->refresh()->pin_hash)->toBe($hash);
});
