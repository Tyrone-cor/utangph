<?php

declare(strict_types=1);

use App\Models\SharedDebt;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

it('handles the generated account-scoped request', function (): void {
    $token = User::factory()->create()->createToken('test', ['users:read'])->plainTextToken;
    $this->withUnlockedToken($token)->getJson('/v1/users/search', [])->assertProblem(422);
});

it('requires authentication', function (): void {
    $this->getJson('/v1/users/search')
        ->assertProblem(401);
});

it('requires the users:read ability', function (): void {
    $token = User::factory()->create()->createToken('test', ['auth:me'])->plainTextToken;

    $this->withUnlockedToken($token)
        ->getJson('/v1/users/search')
        ->assertProblem(403);
});

it('finds a registered person by name without revealing usernames even when both accounts are unverified', function (): void {
    $actor = User::factory()->unverified()->create(['name' => 'Juan Sender']);
    $recipient = User::factory()->unverified()->create(['name' => 'Juan Dela Cruz']);
    $token = $actor->createToken('test', ['users:read'])->plainTextToken;

    $this->withUnlockedToken($token)->getJson('/v1/users/search?q=Juan%20Dela%20Cruz')
        ->assertOk()->assertExactJson([[
            'id' => $recipient->id,
            'display_name' => 'Juan Dela Cruz',
            'avatar' => null,
            'email_verified' => false,
        ]]);
    $this->getJson('/v1/users/search?q=Juan')->assertJsonCount(1)->assertJsonPath('0.id', $recipient->id);
    $this->getJson('/v1/users/search?q=' . $recipient->accountUsername())->assertOk()->assertJsonCount(0);
});

it('matches case insensitive trimmed public identities', function (string $search): void {
    $actor = User::factory()->create();
    $recipient = User::factory()->create(['name' => 'Private Legal Name', 'public_name' => 'Juan Public', 'username' => 'juan_cruz']);
    $token = $actor->createToken('test', ['users:read'])->plainTextToken;

    $this->withUnlockedToken($token)->getJson('/v1/users/search?q=' . rawurlencode($search))
        ->assertOk()->assertJsonCount(1)->assertJsonPath('0.id', $recipient->id)->assertJsonPath('0.email_verified', true);
})->with(['JUAN', '  Juan Public  ']);

it('searches only the displayed public name and keeps usernames private', function (): void {
    $actor = User::factory()->create(['name' => 'Juan Actor', 'username' => 'juan_actor']);
    $recipient = User::factory()->create(['name' => 'Private Legal Name', 'public_name' => 'Juan Public', 'username' => 'different_handle']);
    $token = $actor->createToken('test', ['users:read'])->plainTextToken;

    $this->withUnlockedToken($token)->getJson('/v1/users/search?q=juan')->assertJsonCount(1)->assertJsonPath('0.id', $recipient->id);
    $this->getJson('/v1/users/search?q=%40juan')->assertOk()->assertJsonCount(0);
    $this->getJson('/v1/users/search?q=private')->assertOk()->assertJsonCount(0);
    $this->getJson('/v1/users/search?q=different_handle')->assertOk()->assertJsonCount(0);
    $this->getJson('/v1/users/search?q=%40different_handle')->assertOk()->assertJsonCount(0);
});

it('looks up only exact verified emails and never returns email addresses', function (): void {
    $actor = User::factory()->create();
    $recipient = User::factory()->create(['email' => 'juan@example.test', 'username' => 'juan_cruz']);
    $unverified = User::factory()->unverified()->create(['email' => 'waiting@example.test', 'username' => 'waiting_user']);
    $token = $actor->createToken('test', ['users:read'])->plainTextToken;

    $this->withUnlockedToken($token)->getJson('/v1/users/search?q=%20JUAN%40EXAMPLE.TEST%20')->assertOk()->assertJsonCount(1)->assertJsonPath('0.id', $recipient->id)->assertJsonMissingPath('0.email')->assertJsonMissingPath('0.username');
    $this->getJson('/v1/users/search?q=juan%40example')->assertOk()->assertJsonCount(0);
    $this->getJson('/v1/users/search?q=juan%40')->assertOk()->assertJsonCount(0);
    $this->getJson('/v1/users/search?q=' . rawurlencode($unverified->email))->assertOk()->assertJsonCount(0);
});

it('escapes literal wildcards in public name searches', function (string $search): void {
    $actor = User::factory()->create();
    $recipient = User::factory()->create(['username' => 'juan_cruz', 'public_name' => 'Juan%_ Public']);
    User::factory()->create(['username' => 'juanxcruz', 'public_name' => 'Juan Other']);
    $token = $actor->createToken('test', ['users:read'])->plainTextToken;

    $this->withUnlockedToken($token)->getJson('/v1/users/search?q=' . rawurlencode($search))
        ->assertOk()->assertJsonCount(1)->assertJsonPath('0.id', $recipient->id);
})->with(['Juan%_', 'Juan%']);

it('rejects invalid and short normalized account queries', function (mixed $query): void {
    $token = User::factory()->create()->createToken('test', ['users:read'])->plainTextToken;
    $this->withUnlockedToken($token)->getJson('/v1/users/search?' . http_build_query(['q' => $query]))->assertProblem(422)->assertJsonValidationErrors('q');
})->with(['two letters' => ['  ju  '], 'blank' => ['   '], 'array input' => [['juan']]]);

it('still refuses to link an unverified recipient found by search', function (): void {
    $actor = User::factory()->create();
    $recipient = User::factory()->unverified()->create(['name' => 'Juan Waiting']);
    $token = $actor->createToken('test', ['users:read', 'debts:write'])->plainTextToken;
    $this->withUnlockedToken($token)->getJson('/v1/users/search?q=Juan')->assertJsonPath('0.email_verified', false);
    $this->postJson('/v1/debts', ['client_id' => (string) Str::uuid(), 'counterparty_id' => $recipient->id, 'description' => 'Shared dinner', 'amount' => 50000, 'direction' => 'lent', 'date' => now('Asia/Manila')->toDateString()])->assertProblem(422);
    expect(SharedDebt::query()->count())->toBe(0);
});
