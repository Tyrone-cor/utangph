<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Jobs\DeliverAccountPush;
use App\Jobs\DeliverReminder;
use App\Models\DebtReminder;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Database\Query\Builder;

#[Signature('reminders:dispatch')]
#[Description('Queue due reminders, including overdue reminders after an outage')]
final class DispatchDueReminders extends Command
{
    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        foreach (DebtReminder::query()->where('status', 'scheduled')->where('available_at', '<=', now())->lazyById(100) as $reminder) {
            DeliverReminder::dispatch($reminder->id);
        }
        // Recover a push enqueue interrupted after the in-app notification committed.
        $pendingPush = DebtReminder::query()->where('status', 'sent')->whereNotNull('notification_id')->whereExists(function (Builder $subscriptions): void {
            $subscriptions->selectRaw('1')->from('push_subscriptions')
                ->whereColumn('push_subscriptions.user_id', 'debt_reminders.recipient_id')
                ->where('push_subscriptions.enabled', true)
                ->whereColumn('push_subscriptions.created_at', '<=', 'debt_reminders.sent_at')
                ->whereNotExists(function (Builder $deliveries): void {
                    $deliveries->selectRaw('1')->from('push_deliveries')
                        ->whereColumn('push_deliveries.notification_id', 'debt_reminders.notification_id')
                        ->whereColumn('push_deliveries.subscription_id', 'push_subscriptions.id');
                });
        });
        foreach ($pendingPush->lazyById(100) as $reminder) {
            if (null !== $reminder->notification_id) {
                DeliverAccountPush::dispatch($reminder->notification_id);
            }
        }
        return self::SUCCESS;
    }
}
