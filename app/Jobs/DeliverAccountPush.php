<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Models\AccountNotification;
use App\Models\PushSubscription;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

final class DeliverAccountPush implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly string $notificationId)
    {
        $this->onQueue(config()->string('sharing.push_queue'));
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
}
