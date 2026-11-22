<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/** @return array<string, mixed> */
function integrityWorkspace(): array
{
    return [
        'version' => 1,
        'profile' => ['name' => 'QA Owner', 'display_name' => 'QA', 'email' => 'qa@example.test'],
        'debts' => [['id' => 'loan', 'person' => 'Ana', 'description' => 'Dinner', 'amount' => 10000, 'direction' => 'lent', 'date' => '2026-11-01', 'status' => 'private', 'payments' => []]],
        'groups' => [[
            'id' => 'trip', 'name' => 'Trip', 'category' => 'Travel', 'description' => 'Shared trip costs', 'members' => ['You', 'Ana'],
            'goals' => [[
                'id' => 'fund', 'title' => 'Trip fund', 'target' => 100000,
                'contributions' => [['id' => 'pledge', 'person' => 'Ana', 'amount' => 5000, 'date' => '2026-11-01', 'status' => 'pledged', 'reference' => 'TX-123']],
            ]],
        ]],
        'bills' => [], 'reminders' => [], 'notifications' => [],
    ];
}

it('persists contribution goals, manual reminders and notification links together', function (): void {
    $token = User::factory()->create()->createToken('qa', ['workspace:read', 'workspace:write'])->plainTextToken;
    $state = integrityWorkspace();
    $state['reminders'] = [['id' => 'followup', 'debt_id' => 'loan', 'person' => 'Ana', 'title' => 'Dinner', 'date' => '2026-11-20', 'status' => 'scheduled', 'channel' => 'in-app']];
    $state['notifications'] = [['id' => 'notice', 'debt_id' => 'loan', 'group_id' => 'trip', 'title' => 'Payment', 'message' => 'Check your ledger', 'date' => '2026-11-01T12:00:00Z', 'read' => false, 'type' => 'payment']];

    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertOk();
    $this->getJson('/v1/workspace')->assertJsonPath('data.state', $state);
});

it('rejects ambiguous nested identifiers without replacing a saved workspace', function (string $case): void {
    $token = User::factory()->create()->createToken('qa', ['workspace:read', 'workspace:write'])->plainTextToken;
    $state = integrityWorkspace();
    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertOk();
    $invalid = $state;
    if ('members' === $case) {
        $invalid['groups'][0]['members'][] = ' ana ';
    } elseif ('goals' === $case) {
        $invalid['groups'][0]['goals'][] = $invalid['groups'][0]['goals'][0];
    } elseif ('contributions' === $case) {
        $invalid['groups'][0]['goals'][0]['contributions'][] = [...$invalid['groups'][0]['goals'][0]['contributions'][0], 'reference' => 'another-reference'];
    } else {
        $invalid['groups'][0]['goals'][0]['contributions'][] = [...$invalid['groups'][0]['goals'][0]['contributions'][0], 'id' => 'second-pledge', 'reference' => ' tx-123 '];
    }

    $this->putJson('/v1/workspace', ['revision' => 1, 'state' => $invalid])->assertProblem(422);
    $this->getJson('/v1/workspace')->assertJsonPath('data.revision', 1)->assertJsonPath('data.state', $state);
})->with(['members', 'goals', 'contributions', 'references']);

it('rejects links to records that do not exist', function (string $collection, string $key): void {
    $token = User::factory()->create()->createToken('qa', ['workspace:write'])->plainTextToken;
    $state = integrityWorkspace();
    $state[$collection] = 'reminders' === $collection
        ? [['id' => 'followup', 'person' => 'Ana', 'title' => 'Dinner', 'date' => '2026-11-20', 'status' => 'scheduled', 'channel' => 'in-app', $key => 'missing']]
        : [['id' => 'notice', 'title' => 'Payment', 'message' => 'Check your ledger', 'date' => '2026-11-01T12:00:00Z', 'read' => false, 'type' => 'payment', $key => 'missing']];

    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertProblem(422);
    expect(DB::table('workspaces')->count())->toBe(0);
})->with([
    'reminder debt' => ['reminders', 'debt_id'],
    'notification debt' => ['notifications', 'debt_id'],
    'notification group' => ['notifications', 'group_id'],
]);

it('rejects invalid payment dates and duplicate references atomically', function (string $case): void {
    $token = User::factory()->create()->createToken('qa', ['workspace:write'])->plainTextToken;
    $state = integrityWorkspace();
    $payment = ['id' => 'payment', 'amount' => 1000, 'method' => 'GCash', 'date' => '2026-11-02', 'status' => 'confirmed', 'reference' => 'GCASH-1'];
    $state['debts'][0]['payments'] = 'date' === $case
        ? [[...$payment, 'date' => '2026-10-31']]
        : [$payment, [...$payment, 'id' => 'second', 'reference' => ' gcash-1 ']];

    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertProblem(422);
    expect(DB::table('workspaces')->count())->toBe(0);
})->with(['date', 'references']);

it('rejects numeric strings in persisted financial records', function (string $field): void {
    $token = User::factory()->create()->createToken('qa', ['workspace:write'])->plainTextToken;
    $state = integrityWorkspace();
    if ('version' === $field) {
        $state['version'] = '1';
    } elseif ('debt' === $field) {
        $state['debts'][0]['amount'] = '10000';
    } elseif ('payment' === $field) {
        $state['debts'][0]['payments'] = [['id' => 'payment', 'amount' => '1000', 'method' => 'Cash', 'date' => '2026-11-02', 'status' => 'confirmed']];
    } elseif ('goal' === $field) {
        $state['groups'][0]['goals'][0]['target'] = '100000';
    } else {
        $state['groups'][0]['goals'][0]['contributions'][0]['amount'] = '5000';
    }

    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertProblem(422);
    expect(DB::table('workspaces')->count())->toBe(0);
})->with(['version', 'debt', 'payment', 'goal', 'contribution']);

it('round-trips a genuine PNG receipt attached to a payment', function (): void {
    $token = User::factory()->create()->createToken('qa', ['workspace:read', 'workspace:write'])->plainTextToken;
    $state = integrityWorkspace();
    $attachment = ['name' => 'receipt.png', 'data' => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='];
    $state['debts'][0]['payments'] = [['id' => 'payment', 'amount' => 1000, 'method' => 'Cash', 'date' => '2026-11-02', 'status' => 'confirmed', 'attachment' => $attachment]];

    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertOk();
    $this->getJson('/v1/workspace')->assertJsonPath('data.state.debts.0.payments.0.attachment', $attachment);
});
