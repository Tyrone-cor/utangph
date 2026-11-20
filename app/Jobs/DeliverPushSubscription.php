<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Models\AccountNotification;
use App\Models\PushSubscription;
use App\Support\PushTransport;
use App\Support\SecurityAudit;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

final class DeliverPushSubscription implements ShouldQueue
{
    use Queueable;

    public int $tries = 4;
    public int $timeout = 30;

    public function __construct(public readonly string $notificationId, public readonly string $subscriptionId)
    {
        $this->onQueue(config()->string('sharing.push_queue'));
    }

    /** @return list<int> */
    public function backoff(): array
    {
        return [60, 300, 900];
    }

    public function handle(PushTransport $transport): void
    {
        DB::transaction(function () use ($transport): void {
            $notice = AccountNotification::query()->find($this->notificationId);
            $subscription = PushSubscription::query()->lockForUpdate()->find($this->subscriptionId);
            if (null === $notice || null === $subscription || ! $subscription->enabled || $subscription->user_id !== $notice->recipient_id) {
                return;
            }
            DB::table('push_deliveries')->insertOrIgnore(['id' => (string) Str::ulid(), 'notification_id' => $notice->id, 'subscription_id' => $subscription->id, 'created_at' => now(), 'updated_at' => now()]);
            $delivery = DB::table('push_deliveries')->where('notification_id', $notice->id)->where('subscription_id', $subscription->id)->lockForUpdate()->first();
            if (null === $delivery || null !== $delivery->accepted_at || null !== $delivery->failed_at) {
                return;
            }
            try {
                $result = $transport->send($subscription, $notice);
            } catch (Throwable) {
                // Provider exceptions can include secret subscription URLs. Keep them out of logs.
                throw new RuntimeException('Push transport unavailable.');
            }
            if ('retry' === $result['outcome']) {
                throw new RuntimeException('Push provider did not accept delivery.');
            }
            if ('expired' === $result['outcome']) {
                $subscription->update(['enabled' => false, 'disabled_at' => now()]);
            }
            DB::table('push_deliveries')->where('id', $delivery->id)->update(['accepted_at' => 'accepted' === $result['outcome'] ? now() : null, 'failed_at' => 'expired' === $result['outcome'] ? now() : null, 'updated_at' => now()]);
            if (null !== $result['receipt']) {
                CheckExpoPushReceipt::dispatch($subscription->id, $result['receipt'])->delay(now()->addMinutes(15))->afterCommit();
            }
        });
    }

    public function failed(?Throwable $exception): void
    {
        DB::table('push_deliveries')->where('notification_id', $this->notificationId)->where('subscription_id', $this->subscriptionId)->whereNull('accepted_at')->update(['failed_at' => now(), 'updated_at' => now()]);
        SecurityAudit::log('push.delivery.failed', ['notification_id' => $this->notificationId, 'subscription_id' => $this->subscriptionId]);
    }
}
