<?php

declare(strict_types=1);
use App\Models\SharedDebt;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

it('lists only the senders reminders across cursor pages', function (): void {
    Queue::fake();
    $this->travelTo(now()->startOfSecond());
    $sender = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $sender->id, 'creditor_id' => $sender->id, 'status' => 'acknowledged']);
    $this->withUnlockedToken($sender->createToken('test', ['debts:remind', 'debts:read'])->plainTextToken);
    $input = ['debt_id' => $debt->id, 'recipient_id' => $debt->debtor_id, 'client_id' => (string) Str::uuid(), 'message' => 'Hi Juan, please update me about dinner.', 'timezone' => 'Asia/Manila', 'delivery' => 'later', 'scheduled_at' => now()->addHour()->toAtomString()];

    $first = $this->postJson('/v1/reminders', $input)->assertCreated()->json('data.id');
    $second = $this->postJson('/v1/reminders', [...$input, 'client_id' => (string) Str::uuid()])->assertCreated()->json('data.id');
    $response = $this->getJson('/v1/reminders?per_page=1')->assertOk()->assertJsonCount(1)->assertJsonPath('0.id', $second);
    expect($response->headers->get('Link'))->toContain('rel="next"');
    app('auth')->forgetGuards();
    $this->withUnlockedToken($debt->debtor->createToken('recipient', ['debts:read'])->plainTextToken)->getJson('/v1/reminders')->assertOk()->assertExactJson([]);
    expect($first)->not->toBe($second);
});
it('requires authentication', function (): void {
    $this->getJson('/v1/reminders')->assertProblem(401);
});
it('requires the read ability', function (): void {
    $this->withUnlockedToken(User::factory()->create()->createToken('test', ['auth:me'])->plainTextToken)->getJson('/v1/reminders')->assertProblem(403);
});
