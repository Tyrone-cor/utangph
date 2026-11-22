<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('lock pin successfully', function (): void {
    $user = User::factory()->create();
    $token = $user->createToken('test', ['*'])->plainTextToken;
    $secret = $this->withPinToken($token)->postJson('/v1/auth/pin/verify', ['pin' => '123456'])->json('meta.unlock_token');
    $this->withPinToken($token, $secret)->deleteJson('/v1/auth/pin/unlock')->assertNoContent();
    $this->getJson('/v1/workspace')->assertProblem(423);
    $this->getJson('/v1/auth/me')->assertOk();
    $this->postJson('/v1/auth/pin/verify', ['pin' => '123456'])->assertOk();
});

it('requires authentication', function (): void {
    $this->deleteJson('/v1/auth/pin/unlock')
        ->assertProblem(401);
});

it('requires the auth:me ability', function (): void {
    $token = User::factory()->create()->createToken('test', ['workspace:read'])->plainTextToken;

    $this->withToken($token)
        ->deleteJson('/v1/auth/pin/unlock')
        ->assertProblem(403);
});
