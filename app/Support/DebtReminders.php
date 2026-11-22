<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\AccountNotification;
use App\Models\DebtReminder;
use App\Models\SharedDebt;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final readonly class DebtReminders
{
    public function __construct(private SharedDebts $debts, private SourceDebts $sources) {}

    public function create(User $sender, string $debtId, string $recipientId, string $clientId, string $message, string $timezone, ?Carbon $scheduledAt): DebtReminder
    {
        return DB::transaction(function () use ($sender, $debtId, $recipientId, $clientId, $message, $timezone, $scheduledAt): DebtReminder {
            User::query()->whereKey($sender->id)->lockForUpdate()->firstOrFail();
            $hash = hash('sha256', json_encode([$debtId, $recipientId, $message, $timezone, $scheduledAt?->toAtomString()], JSON_THROW_ON_ERROR));
            $existing = DebtReminder::query()->where('sender_id', $sender->id)->where('client_id', $clientId)->first();
            if (null !== $existing) {
                abort_unless(hash_equals($existing->request_hash, $hash), 409, __('api.sharing.retry_conflict'));
                return $existing;
            }
            $debt = $this->debts->visible($sender, $debtId);
            $this->assertEligible($sender, $debt, $recipientId);
            if ($scheduledAt instanceof Carbon && ! $scheduledAt->isFuture()) {
                throw ValidationException::withMessages(['scheduled_at' => __('api.reminders.future')]);
            }
            $reminder = DebtReminder::query()->create([
                'sender_id' => $sender->id, 'recipient_id' => $recipientId, 'debt_id' => $debtId,
                'client_id' => $clientId, 'request_hash' => $hash, 'message' => $message, 'timezone' => $timezone,
                'scheduled_at' => $scheduledAt ?? now(), 'available_at' => $scheduledAt ?? now(),
            ]);
            if ( ! $scheduledAt instanceof Carbon) {
                $this->send($reminder, $sender, $debt);
            }
            SecurityAudit::log('debt.reminder.created', ['user_id' => $sender->id, 'reminder_id' => $reminder->id, 'recipient_id' => $recipientId]);
            return $reminder;
        }, 3);
    }

    public function update(User $sender, string $id, string $action, int $revision, ?string $message, ?string $timezone, ?Carbon $scheduledAt): DebtReminder
    {
        return DB::transaction(function () use ($sender, $id, $action, $revision, $message, $timezone, $scheduledAt): DebtReminder {
            $reminder = DebtReminder::query()->where('sender_id', $sender->id)->lockForUpdate()->findOrFail($id);
            if (('cancel' === $action && 'cancelled' === $reminder->status) || ('send' === $action && 'sent' === $reminder->status)) {
                return $reminder;
            }
            abort_unless('scheduled' === $reminder->status, 409, __('api.reminders.closed'));
            if ('update' === $action && $message === $reminder->message && $timezone === $reminder->timezone && $scheduledAt?->equalTo($reminder->scheduled_at)) {
                return $reminder;
            }
            abort_unless($revision === $reminder->revision, 409, __('api.reminders.conflict'));
            if ('cancel' === $action) {
                $reminder->update(['status' => 'cancelled', 'cancel_reason' => 'sender_cancelled', 'revision' => $revision + 1]);
            } elseif ('send' === $action) {
                $debt = $this->debts->visible($sender, $reminder->debt_id);
                $this->assertEligible($sender, $debt, $reminder->recipient_id);
                $this->send($reminder, $sender, $debt);
            } else {
                if ( ! $scheduledAt instanceof Carbon || ! $scheduledAt->isFuture()) {
                    throw ValidationException::withMessages(['scheduled_at' => __('api.reminders.future')]);
                }
                $this->assertEligible($sender, $this->debts->visible($sender, $reminder->debt_id), $reminder->recipient_id);
                $reminder->update(['message' => $message, 'timezone' => $timezone, 'scheduled_at' => $scheduledAt, 'available_at' => $scheduledAt, 'revision' => $revision + 1]);
            }
            SecurityAudit::log('debt.reminder.' . $action, ['user_id' => $sender->id, 'reminder_id' => $id]);
            return $reminder;
        }, 3);
    }

    public function deliver(string $id): void
    {
        DB::transaction(function () use ($id): void {
            $reminder = DebtReminder::query()->lockForUpdate()->find($id);
            if (null === $reminder || 'scheduled' !== $reminder->status || $reminder->available_at->isFuture() || $reminder->scheduled_at->isFuture()) {
                return;
            }
            $sender = User::query()->find($reminder->sender_id);
            $debt = SharedDebt::query()->with(['creator', 'creditor', 'debtor', 'payments'])->find($reminder->debt_id);
            if (null !== $debt) {
                if (null !== $debt->source_record_id) {
                    $this->sources->lock($debt->creator);
                }
                $debt = SharedDebt::query()->with(['creator', 'creditor', 'debtor', 'payments'])->lockForUpdate()->find($reminder->debt_id);
            }
            if (null === $sender || null === $debt || $sender->id !== $debt->creditor_id || $reminder->recipient_id !== $debt->debtor_id || ! $sender->hasVerifiedEmail() || ! $debt->debtor->hasVerifiedEmail() || 'acknowledged' !== $debt->status || 0 >= $debt->outstanding()) {
                $reminder->update(['status' => 'cancelled', 'cancel_reason' => 'debt_unavailable', 'revision' => $reminder->revision + 1]);
                return;
            }
            $recent = $this->recent($debt);
            if ($recent instanceof AccountNotification) {
                $reminder->update(['available_at' => $recent->created_at->copy()->addMinutes(config()->integer('sharing.reminder_interval_minutes'))]);
                return;
            }
            $this->send($reminder, $sender, $debt);
        }, 3);
    }

    private function assertEligible(User $sender, SharedDebt $debt, string $recipientId): void
    {
        abort_unless($sender->id === $debt->creditor_id, 403, __('api.sharing.creditor_only'));
        abort_unless($sender->hasVerifiedEmail() && $debt->debtor->hasVerifiedEmail(), 403, __('api.sharing.verify_reminder'));
        abort_unless($recipientId === $debt->debtor_id, 422, __('api.sharing.reminder_recipient'));
        abort_unless('acknowledged' === $debt->status && 0 < $debt->outstanding(), 409, __('api.sharing.not_acknowledged'));
    }

    private function recent(SharedDebt $debt): ?AccountNotification
    {
        return AccountNotification::query()->where('debt_id', $debt->id)->where('recipient_id', $debt->debtor_id)->where('kind', 'reminder')->where('created_at', '>', now()->subMinutes(config()->integer('sharing.reminder_interval_minutes')))->orderByDesc('id')->first();
    }

    private function send(DebtReminder $reminder, User $sender, SharedDebt $debt): void
    {
        $notice = $this->debts->remind($sender, $debt, $reminder->message, $reminder->id, $reminder->recipient_id, false);
        $reminder->update(['status' => 'sent', 'notification_id' => $notice->id, 'sent_at' => $notice->created_at, 'revision' => $reminder->revision + 1]);
    }
}
