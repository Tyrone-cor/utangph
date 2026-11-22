<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('handles the generated account-scoped request', function (): void {
    $token = User::factory()->create()->createToken('test', ['notifications:write'])->plainTextToken;
    $this->withUnlockedToken($token)->postJson('/v1/notifications/read', [])->assertProblem(422);
});

it('requires authentication', function (): void {
    $this->postJson('/v1/notifications/read', [])
        ->assertProblem(401);
});

it('requires the notifications:write ability', function (): void {
    $token = User::factory()->create()->createToken('test', ['auth:me'])->plainTextToken;

    $this->withUnlockedToken($token)
        ->postJson('/v1/notifications/read', [])
        ->assertProblem(403);
});
