<?php

declare(strict_types=1);

use App\Models\AccountNotification;
use App\Models\User;
use App\Support\WorkspaceBillValidation;
use App\Support\WorkspaceLedger;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

it('recomputes shares for every split method before accepting persisted bills', function (array $bill): void {
    expect(WorkspaceBillValidation::valid($bill))->toBeTrue();
    $bill['result']['shares']['You']++;
    $bill['result']['shares']['Ana']--;
    expect(WorkspaceBillValidation::valid($bill))->toBeFalse();
})->with([
    'equal rounding' => [[
        'amount' => 10001, 'participants' => ['You', 'Ana', 'Juan'], 'mode' => 'equal',
        'result' => ['total' => 10001, 'shares' => ['You' => 3334, 'Ana' => 3334, 'Juan' => 3333], 'paid' => ['You' => 10001, 'Ana' => 0, 'Juan' => 0], 'balances' => ['You' => 6667, 'Ana' => -3334, 'Juan' => -3333], 'transfers' => [['from' => 'Ana', 'to' => 'You', 'amount' => 3334], ['from' => 'Juan', 'to' => 'You', 'amount' => 3333]]],
    ]],
    'custom adjustments' => [[
        'amount' => 10000, 'participants' => ['You', 'Ana'], 'mode' => 'custom', 'custom_amounts' => ['You' => 6000, 'Ana' => 4000], 'fee' => 501, 'discount' => 201,
        'result' => ['total' => 10300, 'shares' => ['You' => 6180, 'Ana' => 4120], 'paid' => ['You' => 10300, 'Ana' => 0], 'balances' => ['You' => 4120, 'Ana' => -4120], 'transfers' => [['from' => 'Ana', 'to' => 'You', 'amount' => 4120]]],
    ]],
    'percentages' => [[
        'amount' => 10001, 'participants' => ['You', 'Ana', 'Juan'], 'mode' => 'percentage', 'percentages' => ['You' => 50, 'Ana' => 30, 'Juan' => 20],
        'result' => ['total' => 10001, 'shares' => ['You' => 5001, 'Ana' => 3000, 'Juan' => 2000], 'paid' => ['You' => 10001, 'Ana' => 0, 'Juan' => 0], 'balances' => ['You' => 5000, 'Ana' => -3000, 'Juan' => -2000], 'transfers' => [['from' => 'Ana', 'to' => 'You', 'amount' => 3000], ['from' => 'Juan', 'to' => 'You', 'amount' => 2000]]],
    ]],
    'itemized rounding' => [[
        'amount' => 1500, 'participants' => ['You', 'Ana'], 'mode' => 'itemized', 'fee' => 150, 'discount' => 50, 'items' => [['name' => 'Pizza', 'amount' => 1001, 'participants' => ['You', 'Ana']], ['name' => 'Drink', 'amount' => 499, 'participants' => ['Ana']]],
        'result' => ['total' => 1600, 'shares' => ['You' => 534, 'Ana' => 1066], 'paid' => ['You' => 1600, 'Ana' => 0], 'balances' => ['You' => 1066, 'Ana' => -1066], 'transfers' => [['from' => 'Ana', 'to' => 'You', 'amount' => 1066]]],
    ]],
]);

it('rejects receipts whose actual content does not match their declared type', function (): void {
    $token = User::factory()->create()->createToken('web', ['workspace:write'])->plainTextToken;
    $state = debtWorkspace();
    $state['debts'][0]['attachment'] = ['name' => 'receipt.pdf', 'data' => 'data:application/pdf;base64,' . base64_encode('<html>not a receipt</html>')];
    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertProblem(422);
});

it('does not allow an outstanding obligation to be hidden in the archive', function (): void {
    $token = User::factory()->create()->createToken('web', ['workspace:write'])->plainTextToken;
    $state = debtWorkspace();
    $state['debts'][0]['archived'] = true;
    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertProblem(422);
});

/** @return array<string, mixed> */
function emptyWorkspace(): array
{
    return ['version' => 1, 'profile' => ['name' => 'Juan Dela Cruz', 'display_name' => 'Juan', 'email' => 'juan@example.com'], 'debts' => [], 'groups' => [], 'bills' => [], 'reminders' => [], 'notifications' => []];
}

/** @return array<string, mixed> */
function debtWorkspace(): array
{
    return [...emptyWorkspace(), 'debts' => [['id' => 'loan', 'person' => 'Ana', 'description' => 'Dinner', 'amount' => 200000, 'direction' => 'lent', 'date' => '2026-11-14', 'status' => 'private', 'payments' => []]]];
}

it('round trips private and account reminder drafts without granting notification permissions', function (): void {
    $user = User::factory()->create();
    $token = $user->createToken('workspace', ['workspace:read', 'workspace:write'])->plainTextToken;
    $state = emptyWorkspace();
    $state['reminders'] = [
        ['id' => 'legacy', 'person' => 'Manual friend', 'title' => 'Private follow-up', 'message' => 'Keep this private', 'date' => now()->toDateString(), 'status' => 'scheduled', 'channel' => 'in-app'],
        ['id' => 'account-draft', 'person' => 'Registered friend', 'title' => 'Dinner', 'message' => 'Personalized draft', 'date' => now()->addDays(5)->toDateString(), 'status' => 'scheduled', 'channel' => 'in-app', 'account' => ['recipient_id' => (string) Str::ulid(), 'shared_debt_id' => (string) Str::ulid(), 'request_id' => (string) Str::uuid()]],
    ];
    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertOk()->assertJsonPath('data.state', $state);
    $this->getJson('/v1/workspace')->assertJsonPath('data.state', $state);
    expect(AccountNotification::query()->count())->toBe(0);
});

it('removes previously stored recipient usernames when reading a workspace', function (): void {
    $user = User::factory()->create();
    $token = $user->createToken('workspace', ['workspace:read'])->plainTextToken;
    $state = emptyWorkspace();
    $state['reminders'] = [['id' => 'old-account-draft', 'person' => 'Registered friend', 'account' => ['recipient_id' => (string) Str::ulid(), 'username' => 'private_handle']]];
    app(WorkspaceLedger::class)->write($user, 0, $state);

    $this->withUnlockedToken($token)->getJson('/v1/workspace')->assertOk()
        ->assertJsonMissingPath('data.state.reminders.0.account.username')
        ->assertJsonPath('data.state.reminders.0.person', 'Registered friend');
});

it('rejects incomplete account reminder metadata', function (): void {
    $token = User::factory()->create()->createToken('workspace', ['workspace:write'])->plainTextToken;
    $state = emptyWorkspace();
    $state['reminders'] = [['id' => 'invalid', 'person' => 'Friend', 'title' => 'Dinner', 'date' => now()->toDateString(), 'status' => 'scheduled', 'channel' => 'in-app', 'account' => []]];
    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertProblem(422);
});

it('persists encrypted records and returns the next revision', function (): void {
    $user = User::factory()->create();
    $token = $user->createToken('web', ['workspace:read', 'workspace:write'])->plainTextToken;
    $state = emptyWorkspace();
    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])
        ->assertOk()->assertJsonPath('data.revision', 1)->assertJsonPath('data.state.profile.display_name', 'Juan');
    $this->withUnlockedToken($token)->getJson('/v1/workspace')->assertOk()->assertJsonPath('data.state', $state);
    expect(DB::table('workspaces')->where('user_id', $user->id)->value('state'))->not->toContain('juan@example.com');
});

it('isolates the financial records of different accounts', function (): void {
    $a = User::factory()->create()->createToken('a', ['workspace:read', 'workspace:write'])->plainTextToken;
    $b = User::factory()->create()->createToken('b', ['workspace:read', 'workspace:write'])->plainTextToken;
    $this->withUnlockedToken($a)->putJson('/v1/workspace', ['revision' => 0, 'state' => debtWorkspace()])->assertOk();
    $this->app->make('auth')->forgetGuards();
    $this->withUnlockedToken($b)->getJson('/v1/workspace')->assertOk()->assertJsonPath('data.state', null);
    $this->withUnlockedToken($b)->putJson('/v1/workspace', ['revision' => 0, 'state' => emptyWorkspace()])->assertOk();
    $this->app->make('auth')->forgetGuards();
    $this->withUnlockedToken($a)->getJson('/v1/workspace')->assertJsonPath('data.state.debts.0.person', 'Ana');
});

it('rejects stale saves without overwriting newer records', function (): void {
    $token = User::factory()->create()->createToken('web', ['workspace:read', 'workspace:write'])->plainTextToken;
    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => debtWorkspace()])->assertOk();
    $this->putJson('/v1/workspace', ['revision' => 0, 'state' => emptyWorkspace()])->assertProblem(409);
    $this->getJson('/v1/workspace')->assertJsonPath('data.revision', 1)->assertJsonCount(1, 'data.state.debts');
});

it('rejects overpayments and duplicate payment IDs', function (array $payments): void {
    $token = User::factory()->create()->createToken('web', ['workspace:write'])->plainTextToken;
    $state = debtWorkspace();
    $state['debts'][0]['payments'] = $payments;
    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertProblem(422);
    expect(DB::table('workspaces')->count())->toBe(0);
})->with([
    'overpaid' => [[['id' => 'p', 'amount' => 200001, 'method' => 'Cash', 'date' => '2026-11-14', 'status' => 'confirmed']]],
    'duplicate' => [[['id' => 'p', 'amount' => 10000, 'method' => 'Cash', 'date' => '2026-11-14', 'status' => 'confirmed'], ['id' => 'p', 'amount' => 10000, 'method' => 'Cash', 'date' => '2026-11-14', 'status' => 'submitted']]],
]);

it('retains pending and disputed evidence without claiming confirmation', function (): void {
    $token = User::factory()->create()->createToken('web', ['workspace:read', 'workspace:write'])->plainTextToken;
    $state = debtWorkspace();
    $state['debts'][0]['payments'] = [['id' => 'pending', 'amount' => 50000, 'method' => 'GCash', 'date' => '2026-11-14', 'status' => 'submitted'], ['id' => 'disputed', 'amount' => 25000, 'method' => 'Maya', 'date' => '2026-11-14', 'status' => 'disputed']];
    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertOk()->assertJsonPath('data.state.debts.0.payments.0.status', 'submitted');
    $this->getJson('/v1/workspace')->assertJsonPath('data.state.debts.0.payments.1.status', 'disputed');
});

it('rejects invalid state and unrecognized document fields', function (): void {
    $token = User::factory()->create()->createToken('web', ['workspace:write'])->plainTextToken;
    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => [...emptyWorkspace(), 'owner_id' => 'someone-else']])->assertProblem(422);
    $state = debtWorkspace();
    $state['debts'][0]['amount'] = -1;
    $this->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertProblem(422);
});

it('requires authentication', function (): void {
    $this->putJson('/v1/workspace', [])
        ->assertProblem(401);
});

it('requires the workspace:write ability', function (): void {
    $token = User::factory()->create()->createToken('test', ['auth:me'])->plainTextToken;

    $this->withUnlockedToken($token)
        ->putJson('/v1/workspace', [])
        ->assertProblem(403);
});
