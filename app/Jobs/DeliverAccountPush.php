<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Models\AccountNotification;
use App\Models\PushSubscription;
use App\Support\SecurityAudit;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

final class DeliverAccountPush implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $uniqueFor = 300;
    public int $tries = 4;
    public int $timeout = 30;

    public function __construct(public readonly string $notificationId)
    {
        $this->onQueue(config()->string('sharing.push_queue'));
    }

    /** @return list<int> */
    public function backoff(): array
    {
        return [30, 60, 120];
    }

    public function uniqueId(): string
    {
        return $this->notificationId;
    }

    public function handle(): void
    {
        $notice = AccountNotification::query()->find($this->notificationId);
        if (null === $notice) {
            return;
        }
        foreach (PushSubscription::query()->where('user_id', $notice->recipient_id)->where('enabled', true)->get() as $subscription) {
            DeliverPushSubscription::dispatch($notice->id, $subscription->id)->afterCommit();
        }
    }

    public function failed(?Throwable $exception): void
    {
        SecurityAudit::log('push.fanout.failed', ['notification_id' => $this->notificationId]);
    }
}
