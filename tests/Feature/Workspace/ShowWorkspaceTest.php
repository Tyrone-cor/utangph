<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('show workspace successfully', function (): void {
    $token = User::factory()->create()->createToken('web', ['workspace:read'])->plainTextToken;
    $this->withUnlockedToken($token)->getJson('/v1/workspace')->assertOk()
        ->assertExactJson(['data' => ['revision' => 0, 'state' => null, 'sharing_available' => true]])
        ->assertHeader('Cache-Control', 'no-store, private');
});

it('requires authentication', function (): void {
    $this->getJson('/v1/workspace')
        ->assertProblem(401);
});

it('requires the workspace:read ability', function (): void {
    $token = User::factory()->create()->createToken('test', ['auth:me'])->plainTextToken;

    $this->withUnlockedToken($token)
        ->getJson('/v1/workspace')
        ->assertProblem(403);
});
