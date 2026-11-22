<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('handles the generated account-scoped request', function (): void {
    $token = User::factory()->create()->createToken('test', ['debts:write'])->plainTextToken;
    $this->withUnlockedToken($token)->postJson('/v1/debts/01KAXQ6PH4B7MYFWKXJPT6KEK5/payments/01KAXQ6PH4B7MYFWKXJPT6KEK7/review', [])->assertProblem(422);
});

it('requires authentication', function (): void {
    $this->postJson('/v1/debts/01KAXQ6PH4B7MYFWKXJPT6KEK5/payments/01KAXQ6PH4B7MYFWKXJPT6KEK5/review', [])
        ->assertProblem(401);
});

it('requires the debts:write ability', function (): void {
    $token = User::factory()->create()->createToken('test', ['auth:me'])->plainTextToken;

    $this->withUnlockedToken($token)
        ->postJson('/v1/debts/01KAXQ6PH4B7MYFWKXJPT6KEK5/payments/01KAXQ6PH4B7MYFWKXJPT6KEK5/review', [])
        ->assertProblem(403);
});
