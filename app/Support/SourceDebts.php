<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\DebtInvitation;
use App\Models\SharedDebt;
use App\Models\User;
use Illuminate\Contracts\Database\Query\Builder;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

final readonly class SourceDebts
{
    public function __construct(private WorkspaceLedger $ledger) {}

    public function lock(User $owner): void
    {
        DB::table('workspaces')->where('user_id', $owner->id)->lockForUpdate()->first();
    }

    /** @return array<string, mixed> */
    public function find(User $owner, string $id): array
    {
        $state = $this->ledger->read($owner)['state'];
        $debts = $state['debts'] ?? [];
        if (is_array($debts)) {
            foreach ($debts as $debt) {
                if (is_array($debt) && ($debt['id'] ?? null) === $id) {
                    /** @var array<string, mixed> $debt */
                    return $debt;
                }
            }
        }
        abort(404, __('api.sharing.source_not_found'));
    }

    /** @param array<string, mixed> $record */
    public function outstanding(array $record): int
    {
        abort_if('cancelled' === ($record['status'] ?? null) || true === ($record['archived'] ?? false), 409, __('api.sharing.source_unavailable'));
        $amount = Arr::integer($record, 'amount');
        $payments = Arr::array($record, 'payments');
        foreach ($payments as $payment) {
            if ( ! is_array($payment)) {
                continue;
            }
            abort_if('submitted' === ($payment['status'] ?? null), 409, __('api.sharing.pending_payments'));
            if ('confirmed' === ($payment['status'] ?? null) && is_int($payment['amount'] ?? null)) {
                $amount -= $payment['amount'];
            }
        }
        abort_if(0 >= $amount, 409, __('api.sharing.source_unavailable'));
        return $amount;
    }

    /** @param array<string, mixed> $record */
    public function signature(array $record): string
    {
        $fields = [];
        foreach (['person', 'description', 'amount', 'direction', 'date', 'due_date', 'payments', 'group_id', 'bill_id', 'status', 'archived'] as $key) {
            $fields[$key] = $record[$key] ?? null;
        }
        return hash('sha256', json_encode($this->canonical($fields), JSON_THROW_ON_ERROR));
    }

    /** @param array<string, mixed> $state */
    public function assertWritable(User $owner, array $state): void
    {
        $ids = SharedDebt::query()->where('creator_id', $owner->id)->whereNotNull('source_record_id')
            ->where(fn(Builder $query) => $query->whereNotNull('source_linked_at')->orWhere('status', 'pending'))->pluck('source_record_id')->all();
        $ids = [...$ids, ...DebtInvitation::query()->where('creator_id', $owner->id)->whereNull('claimed_by')->whereNull('revoked_at')->where('expires_at', '>', now())->pluck('source_record_id')->all()];
        foreach (array_unique(array_filter($ids, is_string(...))) as $id) {
            $previous = $this->find($owner, $id);
            $candidate = null;
            $rows = $state['debts'] ?? [];
            if (is_array($rows)) {
                foreach ($rows as $row) {
                    if (is_array($row) && ($row['id'] ?? null) === $id) {
                        $candidate = $row;
                        break;
                    }
                }
            }
            /** @var array<string, mixed>|null $candidate */
            abort_if(null === $candidate || ! hash_equals($this->signature($previous), $this->signature($candidate)), 409, __('api.sharing.source_locked'));
        }
    }

    private function canonical(mixed $value): mixed
    {
        if ( ! is_array($value)) {
            return $value;
        }
        if ( ! array_is_list($value)) {
            ksort($value);
        }
        return array_map($this->canonical(...), $value);
    }
}
