<?php

declare(strict_types=1);

use App\Jobs\DeliverAccountPush;
use App\Models\AccountNotification;
use App\Models\SharedDebt;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

it('edits schedules with revision protection and safely repeats a cancellation', function (): void {
    Queue::fake();
    $this->travelTo(now()->startOfSecond());
    $sender = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $sender->id, 'creditor_id' => $sender->id, 'status' => 'acknowledged']);
    $this->withUnlockedToken($sender->createToken('test', ['debts:remind', 'debts:read'])->plainTextToken);
    $input = ['debt_id' => $debt->id, 'recipient_id' => $debt->debtor_id, 'client_id' => (string) Str::uuid(), 'message' => 'Hi Juan, please update me about dinner.', 'timezone' => 'Asia/Manila', 'delivery' => 'later', 'scheduled_at' => now()->addHour()->toAtomString()];

    $id = $this->postJson('/v1/reminders', $input)->assertCreated()->json('data.id');
    $path = '/v1/reminders/' . $id;
    $edit = ['action' => 'update', 'revision' => 1, 'message' => 'Edited reminder', 'timezone' => 'America/New_York', 'scheduled_at' => now()->addDays(2)->toAtomString()];
    $this->putJson($path, $edit)->assertOk()->assertJsonPath('data.revision', 2)->assertJsonPath('data.message', 'Edited reminder');
    $this->putJson($path, $edit)->assertOk()->assertJsonPath('data.revision', 2);
    $this->putJson($path, [...$edit, 'message' => 'Stale change'])->assertProblem(409);
    $this->putJson($path, ['action' => 'cancel', 'revision' => 2])->assertOk()->assertJsonPath('data.status', 'cancelled');
    $this->putJson($path, ['action' => 'cancel', 'revision' => 2])->assertOk()->assertJsonPath('data.status', 'cancelled');
    $this->putJson($path, $edit)->assertProblem(409);
});

it('can send a scheduled reminder now without a duplicate on retry', function (): void {
    Queue::fake();
    $this->travelTo(now()->startOfSecond());
    $sender = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $sender->id, 'creditor_id' => $sender->id, 'status' => 'acknowledged']);
    $this->withUnlockedToken($sender->createToken('test', ['debts:remind', 'debts:read'])->plainTextToken);
    $input = ['debt_id' => $debt->id, 'recipient_id' => $debt->debtor_id, 'client_id' => (string) Str::uuid(), 'message' => 'Hi Juan, please update me about dinner.', 'timezone' => 'Asia/Manila', 'delivery' => 'later', 'scheduled_at' => now()->addHour()->toAtomString()];

    $id = $this->postJson('/v1/reminders', $input)->assertCreated()->json('data.id');
    $path = '/v1/reminders/' . $id;
    $this->putJson($path, ['action' => 'send', 'revision' => 1])->assertOk()->assertJsonPath('data.status', 'sent');
    $this->putJson($path, ['action' => 'send', 'revision' => 1])->assertOk()->assertJsonPath('data.status', 'sent');
    $this->putJson($path, ['action' => 'cancel', 'revision' => 2])->assertProblem(409);
    expect(AccountNotification::query()->count())->toBe(1);
    Queue::assertPushed(DeliverAccountPush::class, 1);
});

it('never exposes another senders reminder', function (): void {
    Queue::fake();
    $this->travelTo(now()->startOfSecond());
    $sender = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $sender->id, 'creditor_id' => $sender->id, 'status' => 'acknowledged']);
    $this->withUnlockedToken($sender->createToken('test', ['debts:remind', 'debts:read'])->plainTextToken);
    $input = ['debt_id' => $debt->id, 'recipient_id' => $debt->debtor_id, 'client_id' => (string) Str::uuid(), 'message' => 'Hi Juan, please update me about dinner.', 'timezone' => 'Asia/Manila', 'delivery' => 'later', 'scheduled_at' => now()->addHour()->toAtomString()];

    $id = $this->postJson('/v1/reminders', $input)->assertCreated()->json('data.id');
    app('auth')->forgetGuards();
    $this->withUnlockedToken($debt->debtor->createToken('other', ['debts:remind'])->plainTextToken)->putJson('/v1/reminders/' . $id, ['action' => 'cancel', 'revision' => 1])->assertProblem(404);
});
it('requires authentication', function (): void {
    $this->putJson('/v1/reminders/01KAXQ6PH4B7MYFWKXJPT6KEK8')->assertProblem(401);
});
it('requires the reminder ability', function (): void {
    $this->withUnlockedToken(User::factory()->create()->createToken('test', ['auth:me'])->plainTextToken)->putJson('/v1/reminders/01KAXQ6PH4B7MYFWKXJPT6KEK8')->assertProblem(403);
});
