<?php

declare(strict_types=1);

use App\Jobs\CheckExpoPushReceipt;
use App\Jobs\DeliverAccountPush;
use App\Jobs\DeliverPushSubscription;
use App\Models\AccountNotification;
use App\Models\DebtInvitation;
use App\Models\PushSubscription;
use App\Models\SharedDebt;
use App\Models\User;
use App\Support\ProviderPushTransport;
use App\Support\PushTransport;
use App\Support\SharedDebts;
use App\Support\WorkspaceLedger;
use App\Webhooks\HostResolver;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Minishlink\WebPush\VAPID;

uses(RefreshDatabase::class);
beforeEach(function (): void {
    Queue::fake();
});

function linkingToken(User $user): string
{
    app('auth')->forgetGuards();
    return $user->createToken('sharing-test', config()->array('sanctum.abilities.default'))->plainTextToken;
}
/** @return array<string, mixed> */
function linkingProposal(User $counterparty): array
{
    return ['client_id' => (string) Str::uuid(), 'counterparty_id' => $counterparty->id, 'description' => 'Shared dinner', 'amount' => 50000, 'direction' => 'lent', 'date' => now('Asia/Manila')->toDateString()];
}
/** @return array<string, mixed> */
function linkingWorkspace(): array
{
    return ['version' => 1, 'profile' => ['name' => 'Private Owner', 'display_name' => 'Private nickname', 'email' => 'private@example.test'], 'debts' => [['id' => 'manual-1', 'person' => 'Unregistered Juan', 'description' => 'Old dinner', 'amount' => 50000, 'direction' => 'lent', 'date' => now()->subDays(10)->toDateString(), 'status' => 'private', 'notes' => 'Private family note', 'payments' => [['id' => 'old-receipt', 'amount' => 10000, 'method' => 'Cash', 'date' => now()->subDays(5)->toDateString(), 'status' => 'confirmed']]]], 'groups' => [], 'bills' => [], 'reminders' => [], 'notifications' => []];
}

it('uses public identity and exact verified email without exposing workspace contacts or email', function (): void {
    $actor = User::factory()->create();
    $juan = User::factory()->create(['username' => 'juan_cruz', 'public_name' => 'Juan Public', 'email' => 'juan@example.test']);
    User::factory()->unverified()->create(['username' => 'juan_unverified', 'public_name' => 'Juan Waiting']);
    app(WorkspaceLedger::class)->write($juan, 0, linkingWorkspace());
    $this->withUnlockedToken(linkingToken($actor))->getJson('/v1/users/search?q=juan')->assertOk()->assertJsonCount(2)->assertJsonPath('0.id', $juan->id)->assertJsonPath('0.display_name', 'Juan Public')->assertJsonMissingPath('0.email')->assertJsonPath('0.avatar', null)->assertJsonPath('0.email_verified', true)->assertJsonPath('1.email_verified', false);
    $this->getJson('/v1/users/search?q=juan%40example.test')->assertJsonPath('0.id', $juan->id);
    $this->getJson('/v1/users/search?q=juan_cr')->assertJsonCount(0);
    $this->getJson('/v1/users/search?q=juan%40example')->assertJsonCount(0);
    $this->getJson('/v1/users/search?q=ju')->assertProblem(422);
    $this->getJson('/v1/users/search?q=private')->assertJsonCount(0);
});

it('requires explicit public profile changes and protects unique usernames and image content', function (): void {
    $owner = User::factory()->create();
    $taken = User::factory()->create(['username' => 'reserved_name']);
    $this->withUnlockedToken(linkingToken($owner))->putJson('/v1/account/profile', ['username' => $taken->username, 'display_name' => 'New Name', 'avatar' => null])->assertProblem(422);
    $this->putJson('/v1/account/profile', ['username' => 'new_name', 'display_name' => 'New Name', 'avatar' => 'data:image/png;base64,' . base64_encode('not an image')])->assertProblem(422);
    $this->putJson('/v1/account/profile', ['username' => 'new_name', 'display_name' => 'New Name', 'avatar' => null])->assertOk()->assertJsonPath('data.username', 'new_name');
    $this->getJson('/v1/auth/me')->assertOk()->assertJsonPath('data.username', 'new_name');
    expect($owner->refresh()->name)->not->toBe('New Name');
});

it('shares pending proposals only with the counterparty and activates both balances on consent', function (string $direction): void {
    $sender = User::factory()->create();
    $recipient = User::factory()->create();
    $stranger = User::factory()->create();
    $input = [...linkingProposal($recipient), 'direction' => $direction];
    $created = $this->withUnlockedToken(linkingToken($sender))->postJson('/v1/debts', $input)->assertCreated()->assertJsonPath('data.status', 'pending')->assertJsonPath('data.outstanding', 0);
    $created->assertJsonMissingPath('data.creditor.username')->assertJsonMissingPath('data.debtor.username');
    $id = $created->json('data.id');
    $this->postJson('/v1/debts/' . $id . '/response', ['action' => 'accept'])->assertProblem(403);
    $this->postJson('/v1/debts/' . $id . '/reminders')->assertProblem('lent' === $direction ? 409 : 403);
    $this->withUnlockedToken(linkingToken($stranger))->getJson('/v1/debts/' . $id)->assertProblem(404);
    $this->getJson('/v1/debts')->assertJsonCount(0);
    $this->getJson('/v1/notifications')->assertJsonCount(0);
    $this->withUnlockedToken(linkingToken($recipient))->getJson('/v1/debts')->assertJsonPath('0.id', $id)->assertJsonPath('0.outstanding', 0)->assertJsonMissingPath('0.creditor.username')->assertJsonMissingPath('0.debtor.username');
    $this->getJson('/v1/notifications')->assertJsonCount(1)->assertJsonPath('0.sender_id', $sender->id);
    $accepted = $this->postJson('/v1/debts/' . $id . '/response', ['action' => 'accept'])->assertOk()->assertJsonPath('data.outstanding', 50000)->json('data');
    $this->postJson('/v1/debts/' . $id . '/response', ['action' => 'accept'])->assertOk();
    $this->withUnlockedToken(linkingToken($sender))->getJson('/v1/debts/' . $id)->assertJsonPath('data', $accepted);
    expect(AccountNotification::query()->count())->toBe(2);
    Queue::assertPushed(DeliverAccountPush::class, 2);
})->with(['lent', 'borrowed']);

it('deduplicates logical proposals and refuses changed replay terms or self linking', function (): void {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $input = linkingProposal($other);
    $id = $this->withUnlockedToken(linkingToken($owner))->postJson('/v1/debts', $input)->assertCreated()->json('data.id');
    $this->postJson('/v1/debts', $input)->assertCreated()->assertJsonPath('data.id', $id);
    $this->postJson('/v1/debts', [...$input, 'amount' => 60000])->assertProblem(409);
    $this->postJson('/v1/debts', [...$input, 'client_id' => (string) Str::uuid(), 'counterparty_id' => $owner->id])->assertProblem(422);
    expect(SharedDebt::query()->count())->toBe(1)->and(AccountNotification::query()->count())->toBe(1);
});

it('rejects invalid financial inputs and unverified senders atomically', function (string $case): void {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $input = linkingProposal($other);
    if ('string' === $case) {
        $input['amount'] = '50000';
    } elseif ('zero' === $case) {
        $input['amount'] = 0;
    } elseif ('fraction' === $case) {
        $input['amount'] = 1.5;
    } elseif ('future' === $case) {
        $input['date'] = now()->addDays(2)->toDateString();
    } elseif ('due' === $case) {
        $input['due_date'] = now()->subDays(2)->toDateString();
    } elseif ('missing' === $case) {
        $input['counterparty_id'] = (string) Str::ulid();
    } else {
        $owner->forceFill(['email_verified_at' => null])->save();
    }
    $this->withUnlockedToken(linkingToken($owner))->postJson('/v1/debts', $input)->assertProblem('missing' === $case ? 404 : ('unverified' === $case ? 403 : 422));
    expect(SharedDebt::query()->count())->toBe(0);
})->with(['string', 'zero', 'fraction', 'future', 'due', 'missing', 'unverified']);

it('reserves submitted payments and changes both balances only after creditor review', function (): void {
    $creditor = User::factory()->create();
    $debtor = User::factory()->create();
    $debt = app(SharedDebts::class)->create($creditor, linkingProposal($debtor));
    app(SharedDebts::class)->respond($debtor, $debt, 'accept');
    $input = ['client_id' => (string) Str::uuid(), 'amount' => 20000, 'method' => 'GCash', 'date' => now('Asia/Manila')->toDateString(), 'reference' => 'TX-42'];
    $path = '/v1/debts/' . $debt->id;
    $response = $this->withUnlockedToken(linkingToken($debtor))->postJson($path . '/payments', $input)->assertOk()->assertJsonPath('data.outstanding', 50000)->assertJsonPath('data.payments.0.status', 'submitted');
    $paymentId = $response->json('data.payments.0.id');
    $this->postJson($path . '/payments', $input)->assertOk()->assertJsonCount(1, 'data.payments');
    $this->postJson($path . '/payments', [...$input, 'amount' => 10000])->assertProblem(409);
    $this->postJson($path . '/payments', [...$input, 'client_id' => (string) Str::uuid(), 'amount' => 40000, 'reference' => 'TX-43'])->assertProblem(422);
    $this->postJson($path . '/payments/' . $paymentId . '/review', ['action' => 'confirm'])->assertProblem(403);
    $this->withUnlockedToken(linkingToken($creditor))->postJson($path . '/payments/' . $paymentId . '/review', ['action' => 'confirm'])->assertOk()->assertJsonPath('data.outstanding', 30000);
    $this->postJson($path . '/payments/' . $paymentId . '/review', ['action' => 'confirm'])->assertOk();
    $this->postJson($path . '/payments', [...$input, 'client_id' => (string) Str::uuid(), 'reference' => ' tx-42 '])->assertProblem(422);
    $this->postJson($path . '/payments', [...$input, 'client_id' => (string) Str::uuid(), 'amount' => 30000, 'reference' => 'TX-44'])->assertOk()->assertJsonPath('data.outstanding', 0)->assertJsonPath('data.payments.1.status', 'confirmed');
    $this->withUnlockedToken(linkingToken($debtor))->getJson($path)->assertJsonPath('data.outstanding', 0)->assertJsonCount(2, 'data.payments');
    $this->withUnlockedToken(linkingToken($creditor))->postJson($path . '/reminders')->assertProblem(409);
});

it('supports disputes and refuses cancellation while a payment is awaiting review', function (): void {
    $creditor = User::factory()->create();
    $debtor = User::factory()->create();
    $debt = app(SharedDebts::class)->create($creditor, linkingProposal($debtor));
    app(SharedDebts::class)->respond($debtor, $debt, 'accept');
    $input = ['client_id' => (string) Str::uuid(), 'amount' => 10000, 'method' => 'Cash', 'date' => now('Asia/Manila')->toDateString()];
    $path = '/v1/debts/' . $debt->id;
    $id = $this->withUnlockedToken(linkingToken($debtor))->postJson($path . '/payments', $input)->assertOk()->json('data.payments.0.id');
    $this->withUnlockedToken(linkingToken($creditor))->postJson($path . '/response', ['action' => 'cancel'])->assertProblem(409);
    $this->postJson($path . '/payments/' . $id . '/review', ['action' => 'dispute'])->assertOk()->assertJsonPath('data.outstanding', 50000);
    $this->postJson($path . '/payments/' . $id . '/review', ['action' => 'confirm'])->assertProblem(409);
    $this->withUnlockedToken(linkingToken($debtor))->postJson($path . '/payments', [...$input, 'client_id' => (string) Str::uuid()])->assertOk()->assertJsonCount(2, 'data.payments');
});

it('delivers contextual reminders only to the debtor and deduplicates repeated sends', function (): void {
    $creditor = User::factory()->create();
    $debtor = User::factory()->create();
    $unrelated = User::factory()->create();
    $debt = app(SharedDebts::class)->create($creditor, linkingProposal($debtor));
    app(SharedDebts::class)->respond($debtor, $debt, 'accept');
    $path = '/v1/debts/' . $debt->id . '/reminders';
    $notice = $this->withUnlockedToken(linkingToken($creditor))->postJson($path)->assertOk()->assertJsonPath('data.sender_id', $creditor->id)->assertJsonPath('data.outstanding', 50000)->assertJsonPath('data.description', 'Shared dinner')->json('data.id');
    $this->postJson($path)->assertOk()->assertJsonPath('data.id', $notice);
    $this->withUnlockedToken(linkingToken($debtor))->getJson('/v1/notifications')->assertJsonPath('0.id', $notice)->assertJsonPath('0.url', '/utang/linked-' . $debt->id);
    $this->postJson($path)->assertProblem(403);
    $this->postJson('/v1/notifications/read', ['ids' => [$notice]])->assertOk()->assertJsonPath('data.updated', 1);
    $this->postJson('/v1/notifications/read', ['ids' => [$notice]])->assertJsonPath('data.updated', 0);
    $this->withUnlockedToken(linkingToken($unrelated))->getJson('/v1/notifications')->assertJsonCount(0);
    $this->postJson('/v1/notifications/read', ['ids' => [$notice]])->assertJsonPath('data.updated', 0);
    $this->postJson($path)->assertProblem(404);
    expect(AccountNotification::query()->where('kind', 'reminder')->count())->toBe(1);
});

it('transfers only remaining balance while preserving private history and preventing duplicate accounting', function (): void {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $state = linkingWorkspace();
    app(WorkspaceLedger::class)->write($owner, 0, $state);
    expect(SharedDebt::query()->count())->toBe(0);
    $input = [...linkingProposal($other), 'source_record_id' => 'manual-1'];
    $path = '/v1/debts/' . $this->withUnlockedToken(linkingToken($owner))->postJson('/v1/debts', $input)->assertCreated()->assertJsonPath('data.amount', 40000)->assertJsonPath('data.description', 'Old dinner')->json('data.id');
    $modified = $state;
    $modified['debts'][0]['amount'] = 60000;
    $this->putJson('/v1/workspace', ['revision' => 1, 'state' => $modified])->assertProblem(409);
    $this->withUnlockedToken(linkingToken($other))->postJson($path . '/response', ['action' => 'accept'])->assertOk()->assertJsonPath('data.outstanding', 40000)->assertJsonPath('data.source_record_id', null)->assertJsonCount(0, 'data.payments')->assertJsonMissingPath('data.notes');
    $this->withUnlockedToken(linkingToken($owner))->getJson($path)->assertJsonPath('data.source_record_id', 'manual-1');
    $this->getJson('/v1/workspace')->assertJsonPath('data.state', $state);
    $this->postJson('/v1/debts', [...$input, 'client_id' => (string) Str::uuid()])->assertProblem(409);
    $this->postJson($path . '/response', ['action' => 'cancel'])->assertOk();
    $this->putJson('/v1/workspace', ['revision' => 1, 'state' => $modified])->assertProblem(409);
    $this->putJson('/v1/workspace', ['revision' => 1, 'state' => $state])->assertOk();
});

it('releases a rejected private proposal for further manual edits', function (): void {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $state = linkingWorkspace();
    app(WorkspaceLedger::class)->write($owner, 0, $state);
    $debt = app(SharedDebts::class)->create($owner, [...linkingProposal($other), 'source_record_id' => 'manual-1']);
    $this->withUnlockedToken(linkingToken($other))->postJson('/v1/debts/' . $debt->id . '/response', ['action' => 'reject'])->assertOk();
    $state['debts'][0]['amount'] = 60000;
    $this->withUnlockedToken(linkingToken($owner))->putJson('/v1/workspace', ['revision' => 1, 'state' => $state])->assertOk();
});

it('binds invitations to a verified email, hashes tokens and accepts only once', function (): void {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $stranger = User::factory()->create();
    $state = linkingWorkspace();
    app(WorkspaceLedger::class)->write($owner, 0, $state);
    $url = $this->withUnlockedToken(linkingToken($owner))->postJson('/v1/debt-invitations', ['action' => 'create', 'source_record_id' => 'manual-1', 'email' => $other->email])->assertOk()->json('data.url');
    $token = basename($url);
    $path = '/v1/debt-invitations/' . $token;
    expect(DebtInvitation::query()->firstOrFail()->token_hash)->toBe(hash('sha256', $token))->and(DB::table('debt_invitations')->value('recipient_email'))->not->toBe($other->email);
    $this->withUnlockedToken(linkingToken($stranger))->getJson($path)->assertProblem(403);
    $other->forceFill(['email_verified_at' => null])->save();
    $this->withUnlockedToken(linkingToken($other))->getJson($path)->assertProblem(403);
    $other->forceFill(['email_verified_at' => now()])->save();
    $this->withUnlockedToken(linkingToken($other))->getJson($path)->assertOk()->assertJsonPath('data.amount', 40000)->assertJsonMissingPath('data.notes')->assertJsonMissingPath('data.sender.username');
    $id = $this->postJson($path . '/claim')->assertOk()->assertJsonPath('data.status', 'acknowledged')->assertJsonPath('data.outstanding', 40000)->json('data.id');
    $this->postJson($path . '/claim')->assertOk()->assertJsonPath('data.id', $id);
    expect(SharedDebt::query()->count())->toBe(1)->and(AccountNotification::query()->count())->toBe(1);
    $this->withUnlockedToken(linkingToken($owner))->getJson('/v1/workspace')->assertJsonPath('data.state', $state);
});

it('revokes and expires invitations without creating shared records', function (string $action): void {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    app(WorkspaceLedger::class)->write($owner, 0, linkingWorkspace());
    $url = $this->withUnlockedToken(linkingToken($owner))->postJson('/v1/debt-invitations', ['action' => 'create', 'source_record_id' => 'manual-1', 'email' => $other->email])->assertOk()->json('data.url');
    if ('revoke' === $action) {
        $this->postJson('/v1/debt-invitations', ['action' => 'revoke', 'source_record_id' => 'manual-1'])->assertOk();
    } else {
        $this->travel(8)->days();
    }
    $this->withUnlockedToken(linkingToken($other))->postJson('/v1/debt-invitations/' . basename($url) . '/claim')->assertProblem(410);
    expect(SharedDebt::query()->count())->toBe(0)->and(AccountNotification::query()->count())->toBe(0);
})->with(['revoke', 'expire']);

it('encrypts and reassigns device subscriptions to the current signed-in account', function (): void {
    config(['sharing.expo_push.enabled' => true]);
    $first = User::factory()->create();
    $second = User::factory()->create();
    $input = ['kind' => 'expo', 'credentials' => ['token' => 'ExponentPushToken[test_device]']];
    $id = $this->withUnlockedToken(linkingToken($first))->putJson('/v1/push/subscriptions', $input)->assertOk()->json('data.id');
    expect(DB::table('push_subscriptions')->value('credentials'))->not->toContain('test_device');
    $this->withUnlockedToken(linkingToken($second))->putJson('/v1/push/subscriptions', $input)->assertOk()->assertJsonPath('data.id', $id);
    $this->withUnlockedToken(linkingToken($first))->deleteJson('/v1/push/subscriptions/' . $id)->assertProblem(404);
    $this->withUnlockedToken(linkingToken($second))->deleteJson('/v1/push/subscriptions/' . $id)->assertNoContent();
    $this->putJson('/v1/push/subscriptions', ['kind' => 'expo', 'credentials' => ['token' => 'bad-token']])->assertProblem(422);
    $this->getJson('/v1/push/config')->assertJsonMissingPath('data.private_key')->assertJsonMissingPath('data.access_token');
});

it('refuses unsafe push endpoints and malformed keys', function (string $endpoint): void {
    config(['sharing.web_push.enabled' => true, 'sharing.web_push.public_key' => 'configured', 'sharing.web_push.private_key' => 'secret']);
    $owner = User::factory()->create();
    $this->withUnlockedToken(linkingToken($owner))->putJson('/v1/push/subscriptions', ['kind' => 'web', 'credentials' => ['endpoint' => $endpoint, 'keys' => ['p256dh' => 'invalid', 'auth' => 'invalid']]])->assertProblem(422);
    expect(PushSubscription::query()->count())->toBe(0);
})->with(['http://fcm.googleapis.com/test', 'https://127.0.0.1/test', 'https://fcm.googleapis.com.evil.test/test', 'https://user@fcm.googleapis.com/test', 'https://fcm.googleapis.com:444/test', 'https://fcm.googleapis.com/test']);

it('deduplicates successful device delivery and skips reassigned devices', function (): void {
    $notice = AccountNotification::factory()->create();
    $subscription = PushSubscription::query()->create(['user_id' => $notice->recipient_id, 'kind' => 'expo', 'token_hash' => hash('sha256', 'device'), 'credentials' => ['token' => 'ExponentPushToken[test_device]']]);
    $transport = Mockery::mock(PushTransport::class);
    $transport->shouldReceive('send')->once()->andReturn(['outcome' => 'accepted', 'receipt' => null]);
    $job = new DeliverPushSubscription($notice->id, $subscription->id);
    $job->handle($transport);
    $job->handle($transport);
    expect(DB::table('push_deliveries')->whereNotNull('accepted_at')->count())->toBe(1);
    $subscription->update(['user_id' => User::factory()->create()->id]);
    $job->handle($transport);
});

it('sends contextual Expo payloads and disables expired devices after receipt checks', function (): void {
    config(['sharing.expo_push.enabled' => true]);
    $notice = AccountNotification::factory()->create();
    $subscription = PushSubscription::query()->create(['user_id' => $notice->recipient_id, 'kind' => 'expo', 'token_hash' => hash('sha256', 'device'), 'credentials' => ['token' => 'ExponentPushToken[test_device]']]);
    Http::preventStrayRequests();
    Http::fake(['exp.host/--/api/v2/push/send' => Http::response(['data' => ['status' => 'ok', 'id' => 'receipt-1']]), 'exp.host/--/api/v2/push/getReceipts' => Http::response(['data' => ['receipt-1' => ['status' => 'error', 'details' => ['error' => 'DeviceNotRegistered']]]])]);
    new DeliverPushSubscription($notice->id, $subscription->id)->handle(app(ProviderPushTransport::class));
    Queue::assertPushed(CheckExpoPushReceipt::class);
    Http::assertSent(fn(Request $request): bool => str_ends_with($request->url(), '/send') && 'ExponentPushToken[test_device]' === $request['to'] && $request['data']['debt_id'] === $notice->debt_id && 'debts' === $request['channelId'] && 'high' === $request['priority'] && $notice->id === $request['tag'] && $notice->id === $request['collapseId']);
    new CheckExpoPushReceipt($subscription->id, 'receipt-1')->handle();
    expect($subscription->refresh()->enabled)->toBeFalse();
});

it('keeps long Unicode reminder previews inside the push limit without changing the in-app message', function (): void {
    config(['sharing.expo_push.enabled' => true]);
    $notice = AccountNotification::factory()->create();
    $message = str_repeat('🌴 Salamat! ', 180);
    $notice->update(['payload' => [...$notice->payload, 'message' => $message]]);
    $subscription = PushSubscription::query()->create(['user_id' => $notice->recipient_id, 'kind' => 'expo', 'token_hash' => hash('sha256', 'unicode-device'), 'credentials' => ['token' => 'ExponentPushToken[unicode_device]']]);
    Http::preventStrayRequests();
    Http::fake(['exp.host/--/api/v2/push/send' => Http::response(['data' => ['status' => 'ok', 'id' => 'unicode-receipt']])]);
    new DeliverPushSubscription($notice->id, $subscription->id)->handle(app(ProviderPushTransport::class));
    Http::assertSent(fn(Request $request): bool => str_ends_with($request->url(), '/send') && mb_strlen(json_encode($request->data(), JSON_THROW_ON_ERROR), '8bit') <= 4096 && str_ends_with($request['body'], '...'));
    expect($notice->refresh()->payload['message'])->toBe($message);
});

it('routes push fanout and receipt checks onto the configured push queue', function (): void {
    config(['sharing.push_queue' => 'mobile-push']);
    $notice = AccountNotification::factory()->create();
    PushSubscription::query()->create(['user_id' => $notice->recipient_id, 'kind' => 'expo', 'token_hash' => hash('sha256', 'queue-device'), 'credentials' => ['token' => 'ExponentPushToken[queue_device]']]);
    $job = new DeliverAccountPush($notice->id);
    expect($job->queue)->toBe('mobile-push');
    $job->handle();
    Queue::assertPushed(DeliverPushSubscription::class, fn(DeliverPushSubscription $delivery): bool => 'mobile-push' === $delivery->queue);
    expect(new CheckExpoPushReceipt('subscription', 'receipt')->queue)->toBe('mobile-push');
});

it('records safe Expo credential diagnostics without logging provider messages or tokens', function (string $providerError, string $expected): void {
    $owner = User::factory()->create();
    $subscription = PushSubscription::query()->create(['user_id' => $owner->id, 'kind' => 'expo', 'token_hash' => hash('sha256', 'receipt-device'), 'credentials' => ['token' => 'ExponentPushToken[private_device]']]);
    Log::spy();
    Http::preventStrayRequests();
    Http::fake(['exp.host/--/api/v2/push/getReceipts' => Http::response(['data' => ['receipt' => ['status' => 'error', 'message' => 'private provider detail', 'details' => ['error' => $providerError]]]])]);
    new CheckExpoPushReceipt($subscription->id, 'receipt')->handle();
    Log::shouldHaveReceived('info')->with('security.audit', Mockery::on(fn(array $context): bool => 'push.receipt.failed' === $context['event'] && $expected === $context['provider_error'] && ! str_contains(json_encode($context, JSON_THROW_ON_ERROR), 'private')))->once();
})->with([['InvalidCredentials', 'InvalidCredentials'], ['MismatchSenderId', 'MismatchSenderId'], ['private-unknown-error', 'Unknown']]);

it('encrypts and signs browser push through the real library and disables gone subscriptions', function (): void {
    $keys = VAPID::createVapidKeys();
    $device = VAPID::createVapidKeys();
    config(['sharing.web_push.enabled' => true, 'sharing.web_push.public_key' => $keys['publicKey'], 'sharing.web_push.private_key' => $keys['privateKey']]);
    app()->bind(HostResolver::class, fn(): HostResolver => new class implements HostResolver {
        public function addresses(string $host): array
        {
            return ['93.184.216.34'];
        }
    });
    $owner = User::factory()->create();
    $input = ['kind' => 'web', 'credentials' => ['endpoint' => 'https://fcm.googleapis.com/fcm/send/test-device', 'keys' => ['p256dh' => $device['publicKey'], 'auth' => mb_rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '=')]]];
    $id = $this->withUnlockedToken(linkingToken($owner))->putJson('/v1/push/subscriptions', $input)->assertOk()->json('data.id');
    $notice = AccountNotification::factory()->create(['recipient_id' => $owner->id]);
    Http::preventStrayRequests();
    Http::fake(['fcm.googleapis.com/*' => Http::sequence()->push('', 201)->push('', 410)]);
    $job = new DeliverPushSubscription($notice->id, $id);
    $job->handle(app(ProviderPushTransport::class));
    Http::assertSent(fn(Request $request): bool => $request->hasHeader('Content-Encoding', 'aes128gcm') && str_starts_with($request->header('Authorization')[0], 'vapid ') && ! str_contains($request->body(), 'Review this debt.'));
    $second = AccountNotification::factory()->create(['recipient_id' => $owner->id]);
    new DeliverPushSubscription($second->id, $id)->handle(app(ProviderPushTransport::class));
    expect(PushSubscription::query()->findOrFail($id)->enabled)->toBeFalse();
});
