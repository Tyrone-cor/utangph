<?php

declare(strict_types=1);

use App\Jobs\DeliverAccountPush;
use App\Jobs\DeliverPushSubscription;
use App\Jobs\DeliverReminder;
use App\Models\AccountNotification;
use App\Models\DebtReminder;
use App\Models\SharedDebt;
use App\Models\User;
use App\Support\AccountPush;
use App\Support\DebtReminders;
use App\Support\ProviderPushTransport;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

it('recovers interrupted reminder push fanout and sends one visible Expo alert per device', function (): void {
    $this->travelTo(now()->startOfSecond());
    config(['sharing.expo_push.enabled' => true]);
    $sender = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $sender->id, 'creditor_id' => $sender->id, 'status' => 'acknowledged']);
    $subscription = app(AccountPush::class)->store($debt->debtor, 'expo', ['token' => 'ExponentPushToken[reminder_recovery]']);
    $notice = AccountNotification::factory()->create(['sender_id' => $sender->id, 'recipient_id' => $debt->debtor_id, 'debt_id' => $debt->id, 'kind' => 'reminder']);
    DebtReminder::query()->create([
        'sender_id' => $sender->id, 'recipient_id' => $debt->debtor_id, 'debt_id' => $debt->id,
        'client_id' => (string) Str::uuid(), 'request_hash' => hash('sha256', 'recovery'), 'message' => 'Reminder recovery',
        'timezone' => 'Asia/Manila', 'scheduled_at' => now(), 'available_at' => now(), 'sent_at' => now(),
        'status' => 'sent', 'notification_id' => $notice->id,
    ]);
    Queue::fake();
    $this->artisan('reminders:dispatch')->assertSuccessful();
    Queue::assertPushed(DeliverAccountPush::class, fn(DeliverAccountPush $job): bool => $job->notificationId === $notice->id);
    new DeliverAccountPush($notice->id)->handle();
    Queue::assertPushed(DeliverPushSubscription::class);
    Http::preventStrayRequests();
    Http::fake(['exp.host/--/api/v2/push/send' => Http::response(['data' => ['status' => 'ok', 'id' => 'recovery-receipt']])]);
    $job = new DeliverPushSubscription($notice->id, $subscription->id);
    $job->handle(app(ProviderPushTransport::class));
    $job->handle(app(ProviderPushTransport::class));
    Http::assertSentCount(1);
    Http::assertSent(fn(Request $request): bool => 'default' === $request['sound'] && 'debts' === $request['channelId'] && $notice->id === $request['tag'] && ! array_key_exists('ttl', $request->data()));
    expect(DB::table('push_deliveries')->whereNotNull('accepted_at')->count())->toBe(1);
});

it('delivers overdue reminders without an active sender and only once', function (): void {
    Queue::fake();
    $this->travelTo(now()->startOfSecond());
    $sender = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $sender->id, 'creditor_id' => $sender->id, 'status' => 'acknowledged']);
    $this->withUnlockedToken($sender->createToken('test', ['debts:remind', 'debts:read'])->plainTextToken);
    $input = ['debt_id' => $debt->id, 'recipient_id' => $debt->debtor_id, 'client_id' => (string) Str::uuid(), 'message' => 'Hi Juan, please update me about dinner.', 'timezone' => 'Asia/Manila', 'delivery' => 'later', 'scheduled_at' => now()->addHour()->toAtomString()];

    $id = $this->postJson('/v1/reminders', $input)->assertCreated()->json('data.id');
    app(DebtReminders::class)->deliver($id);
    expect(AccountNotification::query()->count())->toBe(0);
    $sender->tokens()->delete();
    $this->travel(2)->hours();
    $this->artisan('reminders:dispatch')->assertSuccessful();
    Queue::assertPushed(DeliverReminder::class, fn(DeliverReminder $job): bool => $job->reminderId === $id);
    $job = new DeliverReminder($id);
    $job->handle(app(DebtReminders::class));
    $job->handle(app(DebtReminders::class));
    $reminder = DebtReminder::query()->findOrFail($id);
    expect($reminder->status)->toBe('sent')->and($reminder->notification_id)->not->toBeNull();
    expect(AccountNotification::query()->count())->toBe(1);
    Queue::assertPushed(DeliverAccountPush::class, 1);
    app('auth')->forgetGuards();
    $this->withUnlockedToken($debt->debtor->createToken('offline-recipient', ['notifications:read'])->plainTextToken)->getJson('/v1/notifications')->assertJsonFragment(['id' => $reminder->notification_id, 'message' => $input['message']]);
});

it('cancels delivery when the debt or verified recipient is no longer eligible', function (string $case): void {
    Queue::fake();
    $this->travelTo(now()->startOfSecond());
    $sender = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $sender->id, 'creditor_id' => $sender->id, 'status' => 'acknowledged']);
    $this->withUnlockedToken($sender->createToken('test', ['debts:remind', 'debts:read'])->plainTextToken);
    $input = ['debt_id' => $debt->id, 'recipient_id' => $debt->debtor_id, 'client_id' => (string) Str::uuid(), 'message' => 'Hi Juan, please update me about dinner.', 'timezone' => 'Asia/Manila', 'delivery' => 'later', 'scheduled_at' => now()->addHour()->toAtomString()];

    $id = $this->postJson('/v1/reminders', $input)->assertCreated()->json('data.id');
    if ('cancelled' === $case) {
        $debt->update(['status' => 'cancelled']);
    } elseif ('paid' === $case) {
        $debt->payments()->create(['submitted_by' => $sender->id, 'client_id' => (string) Str::uuid(), 'amount' => $debt->amount, 'method' => 'Cash', 'date' => now()->toDateString(), 'status' => 'confirmed']);
    } else {
        $debt->debtor->forceFill(['email_verified_at' => null])->save();
    }
    $this->travel(2)->hours();
    app(DebtReminders::class)->deliver($id);
    expect(DebtReminder::query()->findOrFail($id)->status)->toBe('cancelled');
    expect(AccountNotification::query()->count())->toBe(0);
    Queue::assertNothingPushed();
})->with(['cancelled', 'paid', 'unverified']);

it('honours edits and cancellations even when an old job is already queued', function (): void {
    Queue::fake();
    $this->travelTo(now()->startOfSecond());
    $sender = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $sender->id, 'creditor_id' => $sender->id, 'status' => 'acknowledged']);
    $this->withUnlockedToken($sender->createToken('test', ['debts:remind', 'debts:read'])->plainTextToken);
    $input = ['debt_id' => $debt->id, 'recipient_id' => $debt->debtor_id, 'client_id' => (string) Str::uuid(), 'message' => 'Hi Juan, please update me about dinner.', 'timezone' => 'Asia/Manila', 'delivery' => 'later', 'scheduled_at' => now()->addHour()->toAtomString()];

    $id = $this->postJson('/v1/reminders', $input)->assertCreated()->json('data.id');
    $this->putJson('/v1/reminders/' . $id, ['action' => 'update', 'revision' => 1, 'message' => 'Later message', 'timezone' => 'Asia/Manila', 'scheduled_at' => now()->addDays(2)->toAtomString()])->assertOk();
    $this->travel(2)->hours();
    app(DebtReminders::class)->deliver($id);
    expect(AccountNotification::query()->count())->toBe(0);
    $this->putJson('/v1/reminders/' . $id, ['action' => 'cancel', 'revision' => 2])->assertOk();
    $this->travel(3)->days();
    app(DebtReminders::class)->deliver($id);
    expect(AccountNotification::query()->count())->toBe(0);
});

it('defers a due reminder during cooldown without claiming an earlier notification was its delivery', function (): void {
    Queue::fake();
    $this->travelTo(now()->startOfSecond());
    $sender = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $sender->id, 'creditor_id' => $sender->id, 'status' => 'acknowledged']);
    $this->withUnlockedToken($sender->createToken('test', ['debts:remind', 'debts:read'])->plainTextToken);
    $input = ['debt_id' => $debt->id, 'recipient_id' => $debt->debtor_id, 'client_id' => (string) Str::uuid(), 'message' => 'Hi Juan, please update me about dinner.', 'timezone' => 'Asia/Manila', 'delivery' => 'later', 'scheduled_at' => now()->addHour()->toAtomString()];

    $id = $this->postJson('/v1/reminders', $input)->assertCreated()->json('data.id');
    $this->travel(59)->minutes();
    $this->postJson('/v1/reminders', [...$input, 'delivery' => 'now', 'client_id' => (string) Str::uuid(), 'message' => 'Immediate reminder'])->assertCreated();
    $this->travel(2)->minutes();
    app(DebtReminders::class)->deliver($id);
    $pending = DebtReminder::query()->findOrFail($id);
    expect($pending->status)->toBe('scheduled')->and($pending->notification_id)->toBeNull()->and($pending->available_at->isFuture())->toBeTrue();
    $this->travel(60)->minutes();
    app(DebtReminders::class)->deliver($id);
    expect(DebtReminder::query()->findOrFail($id)->status)->toBe('sent');
    expect(AccountNotification::query()->where('kind', 'reminder')->count())->toBe(2);
});
