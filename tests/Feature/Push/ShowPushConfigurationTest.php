<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('handles the generated account-scoped request', function (): void {
    $token = User::factory()->create()->createToken('test', ['push:write'])->plainTextToken;
    $this->withUnlockedToken($token)->getJson('/v1/push/config', [])->assertSuccessful();
});

it('requires authentication', function (): void {
    $this->getJson('/v1/push/config')
        ->assertProblem(401);
});

it('requires the push:write ability', function (): void {
    $token = User::factory()->create()->createToken('test', ['auth:me'])->plainTextToken;

    $this->withUnlockedToken($token)
        ->getJson('/v1/push/config')
        ->assertProblem(403);
});
