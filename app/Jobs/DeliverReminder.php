<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Support\DebtReminders;
use App\Support\SecurityAudit;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

final class DeliverReminder implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $tries = 5;
    public int $timeout = 60;
    public int $uniqueFor = 300;

    public function __construct(public readonly string $reminderId) {}

    public function uniqueId(): string
    {
        return $this->reminderId;
    }

    /** @return list<int> */
    public function backoff(): array
    {
        return [30, 60, 120, 300];
    }

    public function handle(DebtReminders $reminders): void
    {
        $reminders->deliver($this->reminderId);
    }

    public function failed(?Throwable $exception): void
    {
        SecurityAudit::log('debt.reminder.delivery_failed', ['reminder_id' => $this->reminderId]);
    }
}
