<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('handles the generated account-scoped request', function (): void {
    $token = User::factory()->create()->createToken('test', ['notifications:read'])->plainTextToken;
    $this->withUnlockedToken($token)->getJson('/v1/notifications', [])->assertSuccessful();
});

it('requires authentication', function (): void {
    $this->getJson('/v1/notifications')
        ->assertProblem(401);
});

it('requires the notifications:read ability', function (): void {
    $token = User::factory()->create()->createToken('test', ['auth:me'])->plainTextToken;

    $this->withUnlockedToken($token)
        ->getJson('/v1/notifications')
        ->assertProblem(403);
});
