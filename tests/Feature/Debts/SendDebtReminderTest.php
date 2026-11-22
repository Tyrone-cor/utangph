<?php

declare(strict_types=1);

use App\Jobs\DeliverAccountPush;
use App\Models\AccountNotification;
use App\Models\SharedDebt;
use App\Models\User;
use App\Support\SharedDebts;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

it('handles the generated account-scoped request', function (): void {
    $token = User::factory()->create()->createToken('test', ['debts:remind'])->plainTextToken;
    $this->withUnlockedToken($token)->postJson('/v1/debts/01KAXQ6PH4B7MYFWKXJPT6KEK5/reminders', [])->assertProblem(404);
});

it('requires authentication', function (): void {
    $this->postJson('/v1/debts/01KAXQ6PH4B7MYFWKXJPT6KEK5/reminders', [])
        ->assertProblem(401);
});

it('requires the debts:remind ability', function (): void {
    $token = User::factory()->create()->createToken('test', ['auth:me'])->plainTextToken;

    $this->withUnlockedToken($token)
        ->postJson('/v1/debts/01KAXQ6PH4B7MYFWKXJPT6KEK5/reminders', [])
        ->assertProblem(403);
});

it('delivers a reminder from a verified creditor to the verified debtor for either loan direction', function (string $direction): void {
    $creditor = User::factory()->create();
    $debtor = User::factory()->create();
    $stranger = User::factory()->create();
    Queue::fake();
    $creator = 'lent' === $direction ? $creditor : $debtor;
    $counterparty = 'lent' === $direction ? $debtor : $creditor;
    $debt = app(SharedDebts::class)->create($creator, ['client_id' => (string) Str::uuid(), 'counterparty_id' => $counterparty->id, 'description' => 'Reminder regression dinner', 'amount' => 50000, 'direction' => $direction, 'date' => now('Asia/Manila')->toDateString()]);
    app(SharedDebts::class)->respond($counterparty, $debt, 'accept');
    Queue::fake();
    $token = $creditor->createToken('reminder', ['debts:remind'])->plainTextToken;
    $path = '/v1/debts/' . $debt->id . '/reminders';
    $notice = $this->withUnlockedToken($token)->postJson($path)->assertOk()->assertJsonPath('data.sender_id', $creditor->id)->assertJsonPath('data.outstanding', 50000)->assertJsonPath('data.description', 'Reminder regression dinner')->assertJsonPath('data.url', '/utang/linked-' . $debt->id)->json('data.id');
    expect(AccountNotification::query()->findOrFail($notice)->recipient_id)->toBe($debtor->id);
    Queue::assertPushed(DeliverAccountPush::class, 1);
    app('auth')->forgetGuards();
    $this->withUnlockedToken($debtor->createToken('recipient', ['notifications:read', 'debts:remind'])->plainTextToken)->getJson('/v1/notifications')->assertJsonFragment(['id' => $notice]);
    $this->postJson($path)->assertProblem(403);
    app('auth')->forgetGuards();
    $this->withUnlockedToken($stranger->createToken('stranger', ['notifications:read', 'debts:remind'])->plainTextToken)->getJson('/v1/notifications')->assertJsonCount(0);
    $this->postJson($path)->assertProblem(404);
})->with(['lent', 'borrowed']);

it('refuses reminders for unaccepted or inactive debts', function (string $status): void {
    Queue::fake();
    $creditor = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $creditor->id, 'creditor_id' => $creditor->id, 'status' => $status]);
    $this->withUnlockedToken($creditor->createToken('test', ['debts:remind'])->plainTextToken)->postJson('/v1/debts/' . $debt->id . '/reminders')->assertProblem(409);
    expect(AccountNotification::query()->count())->toBe(0);
    Queue::assertNothingPushed();
})->with(['pending', 'rejected', 'cancelled']);

it('deduplicates repeated reminders until the cooldown expires', function (): void {
    $this->travelTo(now()->startOfSecond());
    Queue::fake();
    $creditor = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $creditor->id, 'creditor_id' => $creditor->id, 'status' => 'acknowledged', 'acknowledged_at' => now()]);
    $path = '/v1/debts/' . $debt->id . '/reminders';
    $this->withUnlockedToken($creditor->createToken('test', ['debts:remind'])->plainTextToken);
    $first = $this->postJson($path)->assertOk()->json('data.id');
    $this->postJson($path)->assertOk()->assertJsonPath('data.id', $first);
    expect(AccountNotification::query()->where('kind', 'reminder')->count())->toBe(1);
    $this->travel(config()->integer('sharing.reminder_interval_minutes'))->minutes();
    $second = $this->postJson($path)->assertOk()->json('data.id');
    expect($second)->not->toBe($first)->and(AccountNotification::query()->where('kind', 'reminder')->count())->toBe(2);
    Queue::assertPushed(DeliverAccountPush::class, 2);
});

it('delivers a personalized message as plain text and safely reuses a logical send after the cooldown', function (): void {
    Queue::fake();
    $creditor = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $creditor->id, 'creditor_id' => $creditor->id, 'status' => 'acknowledged', 'acknowledged_at' => now()]);
    $input = ['message' => 'Hi Juan! Pwede bang mag-update? <b>Salamat</b> 😊', 'client_id' => (string) Str::uuid(), 'recipient_id' => $debt->debtor_id];
    $path = '/v1/debts/' . $debt->id . '/reminders';
    $this->withUnlockedToken($creditor->createToken('test', ['debts:remind'])->plainTextToken);
    $id = $this->postJson($path, $input)->assertOk()->assertJsonPath('data.message', $input['message'])->json('data.id');
    $this->travel(61)->minutes();
    $this->postJson($path, $input)->assertOk()->assertJsonPath('data.id', $id)->assertJsonPath('data.message', $input['message']);
    $this->postJson($path, [...$input, 'message' => 'Changed logical send'])->assertProblem(409);
    expect(AccountNotification::query()->count())->toBe(1);
    expect((string) DB::table('account_notifications')->value('payload'))->not->toContain($input['message']);
    Queue::assertPushed(DeliverAccountPush::class, 1);
});

it('does not claim a different personalized message was delivered during cooldown', function (): void {
    Queue::fake();
    $creditor = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $creditor->id, 'creditor_id' => $creditor->id, 'status' => 'acknowledged']);
    $path = '/v1/debts/' . $debt->id . '/reminders';
    $this->withUnlockedToken($creditor->createToken('test', ['debts:remind'])->plainTextToken);
    $this->postJson($path, ['message' => 'First personal message'])->assertOk();
    $this->postJson($path, ['message' => 'Different personal message'])->assertProblem(409)->assertJsonPath('detail', __('api.sharing.reminder_recent'));
    expect(AccountNotification::query()->count())->toBe(1);
});

it('rejects invalid personalized messages', function (mixed $message): void {
    $creditor = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $creditor->id, 'creditor_id' => $creditor->id, 'status' => 'acknowledged']);
    $this->withUnlockedToken($creditor->createToken('test', ['debts:remind'])->plainTextToken)->postJson('/v1/debts/' . $debt->id . '/reminders', ['message' => $message])->assertProblem(422)->assertJsonValidationErrors('message');
    expect(AccountNotification::query()->count())->toBe(0);
})->with(['blank' => [''], 'whitespace' => ['   '], 'null' => [null], 'number' => [42], 'array' => [['hello']], 'too long' => [str_repeat('a', 2001)]]);

it('rejects a mismatched selected recipient or an unverified participant', function (string $case): void {
    Queue::fake();
    $creditor = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $creditor->id, 'creditor_id' => $creditor->id, 'status' => 'acknowledged']);
    $input = ['message' => 'Personal reminder', 'recipient_id' => $debt->debtor_id];
    if ('mismatch' === $case) {
        $input['recipient_id'] = User::factory()->create()->id;
    } elseif ('sender' === $case) {
        $creditor->forceFill(['email_verified_at' => null])->save();
    } else {
        $debt->debtor->forceFill(['email_verified_at' => null])->save();
    }
    $this->withUnlockedToken($creditor->createToken('test', ['debts:remind'])->plainTextToken)->postJson('/v1/debts/' . $debt->id . '/reminders', $input)->assertProblem('mismatch' === $case ? 422 : 403);
    expect(AccountNotification::query()->count())->toBe(0);
    Queue::assertNothingPushed();
})->with(['mismatch', 'sender', 'recipient']);
