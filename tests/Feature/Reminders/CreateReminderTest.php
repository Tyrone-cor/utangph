<?php

declare(strict_types=1);

use App\Jobs\DeliverAccountPush;
use App\Models\AccountNotification;
use App\Models\DebtReminder;
use App\Models\SharedDebt;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

it('sends now through the existing notification and push flow', function (): void {
    Queue::fake();
    $this->travelTo(now()->startOfSecond());
    $sender = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $sender->id, 'creditor_id' => $sender->id, 'status' => 'acknowledged']);
    $this->withUnlockedToken($sender->createToken('test', ['debts:remind', 'debts:read'])->plainTextToken);
    $input = ['debt_id' => $debt->id, 'recipient_id' => $debt->debtor_id, 'client_id' => (string) Str::uuid(), 'message' => 'Hi Juan, please update me about dinner.', 'timezone' => 'Asia/Manila', 'delivery' => 'later', 'scheduled_at' => now()->addHour()->toAtomString()];

    $input['delivery'] = 'now';
    unset($input['scheduled_at']);
    $id = $this->postJson('/v1/reminders', $input)->assertCreated()->assertJsonPath('data.status', 'sent')->assertJsonPath('data.message', $input['message'])->json('data.notification_id');
    expect(AccountNotification::query()->findOrFail($id)->recipient_id)->toBe($debt->debtor_id);
    expect(DebtReminder::query()->count())->toBe(1);
    $this->postJson('/v1/reminders', $input)->assertCreated()->assertJsonPath('data.notification_id', $id);
    Queue::assertPushed(DeliverAccountPush::class, 1);
});

it('stores a future timestamp as UTC without sending early', function (): void {
    Queue::fake();
    $this->travelTo(now()->startOfSecond());
    $sender = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $sender->id, 'creditor_id' => $sender->id, 'status' => 'acknowledged']);
    $this->withUnlockedToken($sender->createToken('test', ['debts:remind', 'debts:read'])->plainTextToken);
    $input = ['debt_id' => $debt->id, 'recipient_id' => $debt->debtor_id, 'client_id' => (string) Str::uuid(), 'message' => 'Hi Juan, please update me about dinner.', 'timezone' => 'Asia/Manila', 'delivery' => 'later', 'scheduled_at' => now()->addHour()->toAtomString()];

    $input['scheduled_at'] = now()->addHour()->timezone('Asia/Manila')->toAtomString();
    $id = $this->postJson('/v1/reminders', $input)->assertCreated()->assertJsonPath('data.status', 'scheduled')->assertJsonPath('data.notification_id', null)->json('data.id');
    expect(DebtReminder::query()->findOrFail($id)->scheduled_at->equalTo(now()->addHour()))->toBeTrue();
    $this->getJson('/v1/reminders')->assertOk()->assertJsonPath('0.scheduled_at', now()->addHour()->utc()->toAtomString());
    expect((string) DB::table('debt_reminders')->value('message'))->not->toContain($input['message']);
    expect(AccountNotification::query()->count())->toBe(0);
    Queue::assertNothingPushed();
    $this->travel(2)->hours();
    $this->postJson('/v1/reminders', $input)->assertCreated()->assertJsonPath('data.id', $id);
    $this->postJson('/v1/reminders', [...$input, 'message' => 'A different reminder'])->assertProblem(409);
    expect(DebtReminder::query()->count())->toBe(1);
});

it('validates the scheduled instant and time zone', function (string $field, mixed $value): void {
    Queue::fake();
    $this->travelTo(now()->startOfSecond());
    $sender = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $sender->id, 'creditor_id' => $sender->id, 'status' => 'acknowledged']);
    $this->withUnlockedToken($sender->createToken('test', ['debts:remind', 'debts:read'])->plainTextToken);
    $input = ['debt_id' => $debt->id, 'recipient_id' => $debt->debtor_id, 'client_id' => (string) Str::uuid(), 'message' => 'Hi Juan, please update me about dinner.', 'timezone' => 'Asia/Manila', 'delivery' => 'later', 'scheduled_at' => now()->addHour()->toAtomString()];

    $input[$field] = $value;
    $this->postJson('/v1/reminders', $input)->assertProblem(422)->assertJsonValidationErrors($field);
    expect(DebtReminder::query()->count())->toBe(0);
})->with([
    ['scheduled_at', '2020-01-01T09:00:00+08:00'], ['scheduled_at', '2030-01-01T09:00:00'],
    ['scheduled_at', 'not a date'], ['scheduled_at', null], ['timezone', 'Invalid/Zone'],
    ['message', ''], ['message', str_repeat('a', 2001)], ['delivery', 'tomorrow'],
]);

it('restricts creation to the verified creditor and the correct debtor', function (string $case): void {
    Queue::fake();
    $this->travelTo(now()->startOfSecond());
    $sender = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $sender->id, 'creditor_id' => $sender->id, 'status' => 'acknowledged']);
    $this->withUnlockedToken($sender->createToken('test', ['debts:remind', 'debts:read'])->plainTextToken);
    $input = ['debt_id' => $debt->id, 'recipient_id' => $debt->debtor_id, 'client_id' => (string) Str::uuid(), 'message' => 'Hi Juan, please update me about dinner.', 'timezone' => 'Asia/Manila', 'delivery' => 'later', 'scheduled_at' => now()->addHour()->toAtomString()];

    $status = 403;
    if ('recipient' === $case) {
        $input['recipient_id'] = User::factory()->create()->id;
        $status = 422;
    } elseif ('stranger' === $case) {
        $sender = User::factory()->create();
        $this->withUnlockedToken($sender->createToken('other', ['debts:remind'])->plainTextToken);
        $status = 404;
    } elseif ('unverified' === $case) {
        $debt->debtor->forceFill(['email_verified_at' => null])->save();
    } else {
        $debt->update(['status' => 'cancelled']);
        $status = 409;
    }
    $this->postJson('/v1/reminders', $input)->assertProblem($status);
    expect(DebtReminder::query()->count())->toBe(0);
})->with(['recipient', 'stranger', 'unverified', 'inactive']);

it('requires authentication', function (): void {
    $this->postJson('/v1/reminders')->assertProblem(401);
});
it('requires the reminder ability', function (): void {
    $this->withUnlockedToken(User::factory()->create()->createToken('test', ['auth:me'])->plainTextToken)->postJson('/v1/reminders')->assertProblem(403);
});
