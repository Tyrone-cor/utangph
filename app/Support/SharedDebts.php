<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\AccountNotification;
use App\Models\DebtInvitation;
use App\Models\SharedDebt;
use App\Models\SharedPayment;
use App\Models\User;
use Closure;
use Illuminate\Contracts\Database\Query\Builder;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final readonly class SharedDebts
{
    public function __construct(private SourceDebts $sources, private AccountNotices $notices) {}

    public function visible(User $user, string $id): SharedDebt
    {
        return SharedDebt::forUser($user)->with(['creator', 'creditor', 'debtor', 'payments'])->findOrFail($id);
    }

    /** @param array<string, mixed> $data */
    public function create(User $actor, array $data, bool $notify = true): SharedDebt
    {
        return DB::transaction(function () use ($actor, $data, $notify): SharedDebt {
            abort_unless($actor->hasVerifiedEmail(), 403, __('api.sharing.invitation_recipient'));
            $sourceId = $data['source_record_id'] ?? null;
            if (is_string($sourceId)) {
                $this->sources->lock($actor);
            }
            User::query()->whereKey($actor->id)->lockForUpdate()->firstOrFail();
            $clientId = Arr::string($data, 'client_id');
            $existing = SharedDebt::query()->where('creator_id', $actor->id)->where('client_id', $clientId)->first();
            if (null !== $existing) {
                $counterpartyId = $existing->creditor_id === $actor->id ? $existing->debtor_id : $existing->creditor_id;
                $same = $counterpartyId === Arr::string($data, 'counterparty_id') && $existing->source_record_id === $sourceId;
                if (null === $sourceId) {
                    $same = $same && $existing->description === Arr::string($data, 'description') && $existing->amount === Arr::integer($data, 'amount') && ($existing->creditor_id === $actor->id ? 'lent' : 'borrowed') === Arr::string($data, 'direction') && $existing->date->toDateString() === Arr::string($data, 'date') && $existing->due_date?->toDateString() === ($data['due_date'] ?? null);
                }
                abort_unless($same, 409, __('api.sharing.retry_conflict'));
                return $this->visible($actor, $existing->id);
            }
            $counterparty = User::query()->findOrFail(Arr::string($data, 'counterparty_id'));
            abort_unless($counterparty->hasVerifiedEmail(), 422, __('api.sharing.invitation_recipient'));
            abort_if($counterparty->id === $actor->id, 422, __('api.sharing.self_link'));
            $description = Arr::string($data, 'description');
            $amount = Arr::integer($data, 'amount');
            $direction = Arr::string($data, 'direction');
            $date = Arr::string($data, 'date');
            $dueDate = $data['due_date'] ?? null;
            $signature = null;
            if (is_string($sourceId)) {
                $record = $this->sources->find($actor, $sourceId);
                abort_if($notify && DebtInvitation::query()->where('creator_id', $actor->id)->where('source_record_id', $sourceId)->whereNull('claimed_by')->whereNull('revoked_at')->where('expires_at', '>', now())->exists(), 409, __('api.sharing.already_linked'));
                abort_if(SharedDebt::query()->where('creator_id', $actor->id)->where('source_record_id', $sourceId)->where(fn(Builder $q) => $q->where('status', 'pending')->orWhereNotNull('source_linked_at'))->exists(), 409, __('api.sharing.already_linked'));
                $description = Arr::string($record, 'description');
                $amount = $this->sources->outstanding($record);
                $direction = Arr::string($record, 'direction');
                $date = Arr::string($record, 'date');
                $dueDate = $record['due_date'] ?? null;
                $signature = $this->sources->signature($record);
            }
            $debt = SharedDebt::query()->create([
                'creator_id' => $actor->id, 'creditor_id' => 'lent' === $direction ? $actor->id : $counterparty->id,
                'debtor_id' => 'lent' === $direction ? $counterparty->id : $actor->id,
                'client_id' => $clientId, 'source_record_id' => $sourceId, 'source_signature' => $signature,
                'active_source_key' => is_string($sourceId) ? hash('sha256', $actor->id . ':' . $sourceId) : null,
                'description' => $description, 'amount' => $amount, 'date' => $date, 'due_date' => $dueDate,
            ]);
            $debt->load(['creator', 'creditor', 'debtor', 'payments']);
            if ($notify) {
                $this->notices->send($debt, $actor, $counterparty->id, 'proposed', 'proposed:' . $debt->id);
            }
            SecurityAudit::log('debt.proposed', ['user_id' => $actor->id, 'debt_id' => $debt->id, 'counterparty_id' => $counterparty->id]);
            return $debt;
        });
    }

    public function respond(User $actor, SharedDebt $debt, string $action): SharedDebt
    {
        return $this->locked($actor, $debt, function (SharedDebt $locked) use ($actor, $action): SharedDebt {
            $expected = match ($action) {
                'accept' => 'acknowledged', 'reject' => 'rejected', default => 'cancelled',
            };
            if ('cancel' === $action) {
                abort_unless((in_array($locked->status, ['pending', 'cancelled'], true) && $actor->id === $locked->creator_id) || ('pending' !== $locked->status && $actor->id === $locked->creditor_id), 403, __('api.sharing.forbidden_action'));
            } else {
                abort_unless($actor->hasVerifiedEmail(), 403, __('api.sharing.invitation_recipient'));
                abort_if($actor->id === $locked->creator_id, 403, __('api.sharing.counterparty_only'));
            }
            if ($locked->status === $expected) {
                return $locked;
            }
            abort_unless('pending' === $locked->status || ('cancel' === $action && 'acknowledged' === $locked->status), 409, __('api.sharing.closed'));
            if ('accept' === $action && null !== $locked->source_record_id) {
                $source = $this->sources->find($locked->creator, $locked->source_record_id);
                abort_unless(hash_equals($locked->source_signature ?? '', $this->sources->signature($source)), 409, __('api.sharing.source_changed'));
                $locked->source_linked_at = now();
            }
            abort_if('cancel' === $action && $locked->payments->where('status', 'submitted')->isNotEmpty(), 409, __('api.sharing.pending_payments'));
            $locked->status = $expected;
            if ('accept' === $action) {
                $locked->acknowledged_at = now();
            }
            if (in_array($action, ['reject', 'cancel'], true)) {
                $locked->active_source_key = null;
            }
            $locked->save();
            $this->notices->send($locked, $actor, $this->other($locked, $actor), $expected, $expected . ':' . $locked->id);
            SecurityAudit::log('debt.' . $expected, ['user_id' => $actor->id, 'debt_id' => $locked->id]);
            return $locked;
        });
    }

    /** @param array<string, mixed> $data */
    public function payment(User $actor, SharedDebt $debt, array $data): SharedDebt
    {
        return $this->locked($actor, $debt, function (SharedDebt $locked) use ($actor, $data): SharedDebt {
            abort_unless('acknowledged' === $locked->status, 409, __('api.sharing.not_acknowledged'));
            $clientId = Arr::string($data, 'client_id');
            $existing = $locked->payments->first(fn(SharedPayment $p): bool => $p->client_id === $clientId && $p->submitted_by === $actor->id);
            if (null !== $existing) {
                abort_unless($existing->amount === Arr::integer($data, 'amount') && $existing->date->toDateString() === Arr::string($data, 'date') && $existing->method === Arr::string($data, 'method') && $existing->reference === ($data['reference'] ?? null) && $existing->attachment === ($data['attachment'] ?? null), 409, __('api.sharing.retry_conflict'));
                return $locked;
            }
            $amount = Arr::integer($data, 'amount');
            $pending = $locked->paymentTotal('submitted');
            if ($amount > $locked->outstanding() - $pending) {
                throw ValidationException::withMessages(['amount' => __('api.sharing.overpaid')]);
            }
            $reference = $data['reference'] ?? null;
            $hash = is_string($reference) && '' !== $reference ? hash('sha256', mb_strtolower(mb_trim($reference))) : null;
            if (null !== $hash && $locked->payments->contains('reference_hash', $hash)) {
                throw ValidationException::withMessages(['reference' => __('api.sharing.duplicate_reference')]);
            }
            $date = Arr::string($data, 'date');
            if ($date < $locked->date->toDateString() || $date > now('Asia/Manila')->toDateString()) {
                throw ValidationException::withMessages(['date' => __('api.sharing.payment_date')]);
            }
            $confirmed = $actor->id === $locked->creditor_id;
            $locked->payments()->create([
                'submitted_by' => $actor->id, 'reviewed_by' => $confirmed ? $actor->id : null, 'client_id' => $clientId,
                'amount' => $amount, 'method' => Arr::string($data, 'method'), 'date' => $date,
                'status' => $confirmed ? 'confirmed' : 'submitted', 'reference' => $reference, 'reference_hash' => $hash,
                'attachment' => $data['attachment'] ?? null, 'reviewed_at' => $confirmed ? now() : null,
            ]);
            $locked->load('payments');
            $this->notices->send($locked, $actor, $this->other($locked, $actor), $confirmed ? 'payment_confirmed' : 'payment_submitted', 'payment:' . $locked->id . ':' . $clientId . ':' . $actor->id);
            SecurityAudit::log('debt.payment.recorded', ['user_id' => $actor->id, 'debt_id' => $locked->id]);
            return $locked;
        });
    }

    public function review(User $actor, SharedDebt $debt, string $paymentId, string $action): SharedDebt
    {
        return $this->locked($actor, $debt, function (SharedDebt $locked) use ($actor, $paymentId, $action): SharedDebt {
            abort_unless($actor->id === $locked->creditor_id, 403, __('api.sharing.creditor_only'));
            abort_unless('acknowledged' === $locked->status, 409, __('api.sharing.closed'));
            $payment = $locked->payments->firstWhere('id', $paymentId);
            abort_if(null === $payment, 404);
            $status = 'confirm' === $action ? 'confirmed' : 'disputed';
            if ($payment->status === $status) {
                return $locked;
            }
            abort_unless('submitted' === $payment->status, 409, __('api.sharing.payment_reviewed'));
            abort_if('confirmed' === $status && $payment->amount > $locked->outstanding(), 409, __('api.sharing.overpaid'));
            $payment->update(['status' => $status, 'reviewed_by' => $actor->id, 'reviewed_at' => now()]);
            $locked->load('payments');
            $this->notices->send($locked, $actor, $locked->debtor_id, 'confirmed' === $status ? 'payment_confirmed' : 'payment_disputed', 'review:' . $paymentId);
            SecurityAudit::log('debt.payment.' . $status, ['user_id' => $actor->id, 'debt_id' => $locked->id, 'payment_id' => $paymentId]);
            return $locked;
        });
    }

    public function remind(User $actor, SharedDebt $debt, ?string $message = null, ?string $clientId = null, ?string $recipientId = null, bool $reuseRecent = true): AccountNotification
    {
        return $this->locked($actor, $debt, function (SharedDebt $locked) use ($actor, $message, $clientId, $recipientId, $reuseRecent): AccountNotification {
            abort_unless($actor->id === $locked->creditor_id, 403, __('api.sharing.creditor_only'));
            abort_unless($actor->hasVerifiedEmail() && $locked->debtor->hasVerifiedEmail(), 403, __('api.sharing.verify_reminder'));
            abort_if(null !== $recipientId && $recipientId !== $locked->debtor_id, 422, __('api.sharing.reminder_recipient'));
            $eventKey = 'reminder:' . $locked->id . ':' . ($clientId ?? Str::ulid());
            if (null !== $clientId) {
                $existing = AccountNotification::query()->where('dedupe_key', hash('sha256', $locked->debtor_id . ':' . $eventKey))->first();
                if (null !== $existing) {
                    abort_if(null !== $message && $message !== $existing->payload['message'], 409, __('api.sharing.retry_conflict'));
                    return $existing;
                }
            }
            abort_unless('acknowledged' === $locked->status && 0 < $locked->outstanding(), 409, __('api.sharing.not_acknowledged'));
            $recent = AccountNotification::query()->where('debt_id', $locked->id)->where('recipient_id', $locked->debtor_id)->where('kind', 'reminder')->where('created_at', '>', now()->subMinutes(config()->integer('sharing.reminder_interval_minutes')))->orderByDesc('id')->first();
            if (null !== $recent) {
                abort_unless($reuseRecent, 409, __('api.sharing.reminder_recent'));
                abort_if(null !== $message && $message !== $recent->payload['message'], 409, __('api.sharing.reminder_recent'));
                return $recent;
            }
            $notice = $this->notices->send($locked, $actor, $locked->debtor_id, 'reminder', $eventKey, $message);
            SecurityAudit::log('debt.reminder.sent', ['user_id' => $actor->id, 'debt_id' => $locked->id, 'recipient_id' => $locked->debtor_id]);
            return $notice;
        });
    }

    private function other(SharedDebt $debt, User $actor): string
    {
        return $actor->id === $debt->creditor_id ? $debt->debtor_id : $debt->creditor_id;
    }

    /**
     * @template TResult
     * @param Closure(SharedDebt): TResult $callback
     * @return TResult
     */
    private function locked(User $actor, SharedDebt $debt, Closure $callback): mixed
    {
        return DB::transaction(function () use ($actor, $debt, $callback): mixed {
            if (null !== $debt->source_record_id) {
                $this->sources->lock($debt->creator);
            }
            $locked = SharedDebt::forUser($actor)->with(['creator', 'creditor', 'debtor', 'payments'])->lockForUpdate()->findOrFail($debt->id);
            return $callback($locked);
        });
    }
}
