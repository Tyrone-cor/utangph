<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('handles the generated account-scoped request', function (): void {
    $token = User::factory()->create()->createToken('test', ['push:write'])->plainTextToken;
    $this->withUnlockedToken($token)->deleteJson('/v1/push/subscriptions/01KAXQ6PH4B7MYFWKXJPT6KEK7', [])->assertProblem(404);
});

it('requires authentication', function (): void {
    $this->deleteJson('/v1/push/subscriptions/01KAXQ6PH4B7MYFWKXJPT6KEK5')
        ->assertProblem(401);
});

it('requires the push:write ability', function (): void {
    $token = User::factory()->create()->createToken('test', ['auth:me'])->plainTextToken;

    $this->withUnlockedToken($token)
        ->deleteJson('/v1/push/subscriptions/01KAXQ6PH4B7MYFWKXJPT6KEK5')
        ->assertProblem(403);
});
