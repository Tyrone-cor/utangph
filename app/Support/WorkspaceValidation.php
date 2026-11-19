<?php

declare(strict_types=1);

namespace App\Support;

use finfo;
use Illuminate\Contracts\Validation\Validator;

final class WorkspaceValidation
{
    /** @param array<string, mixed> $state */
    public static function check(array $state, Validator $validator): void
    {
        if ($validator->errors()->isNotEmpty()) {
            return;
        }
        $withoutProfilePhoto = $state;
        if (is_array($withoutProfilePhoto['profile'] ?? null)) {
            unset($withoutProfilePhoto['profile']['avatar']);
        }
        $encoded = json_encode($withoutProfilePhoto);
        if (false === $encoded || 6_000_000 < mb_strlen($encoded)) {
            $validator->errors()->add('state', __('api.workspace.too_large'));
            return;
        }
        $group_ids = self::ids($state['groups'] ?? []);
        $bill_ids = self::ids($state['bills'] ?? []);
        $debt_ids = self::ids($state['debts'] ?? []);
        if ( ! self::validGroups($state['groups'] ?? [])) {
            $validator->errors()->add('state', __('api.workspace.invalid_state'));
        }
        foreach (['reminders', 'notifications'] as $collection) {
            $rows = $state[$collection] ?? [];
            if ( ! is_array($rows)) {
                continue;
            }
            foreach ($rows as $row) {
                if (is_array($row) && ( ! self::reference($row, 'debt_id', $debt_ids) || ! self::reference($row, 'group_id', $group_ids))) {
                    $validator->errors()->add('state', __('api.workspace.invalid_state'));
                }
            }
        }
        foreach (['debts', 'groups', 'bills', 'reminders', 'notifications'] as $collection) {
            $rows = $state[$collection] ?? [];
            if (is_array($rows) && count(self::ids($rows)) !== count($rows)) {
                $validator->errors()->add('state', __('api.workspace.invalid_state'));
            }
        }
        $debts = $state['debts'] ?? [];
        $paymentIds = [];
        if (is_array($debts)) {
            foreach ($debts as $debt) {
                if ( ! is_array($debt) || ! is_int($debt['amount'] ?? null)) {
                    continue;
                }
                if ( ! self::reference($debt, 'group_id', $group_ids) || ! self::reference($debt, 'bill_id', $bill_ids)) {
                    $validator->errors()->add('state', __('api.workspace.invalid_state'));
                }
                $payments = $debt['payments'] ?? [];
                if (isset($debt['attachment']) && ! self::attachment($debt['attachment'])) {
                    $validator->errors()->add('state', __('api.workspace.invalid_state'));
                }
                $applied = 0;
                $confirmed = 0;
                $references = [];
                if ( ! is_array($payments)) {
                    continue;
                }
                foreach ($payments as $payment) {
                    if ( ! is_array($payment) || ! is_int($payment['amount'] ?? null) || ! is_string($payment['id'] ?? null)) {
                        continue;
                    }
                    $id = $payment['id'];
                    if (isset($payment['attachment']) && ! self::attachment($payment['attachment'])) {
                        $validator->errors()->add('state', __('api.workspace.invalid_state'));
                    }
                    if (isset($payment['date'], $debt['date']) && is_string($payment['date']) && is_string($debt['date']) && $payment['date'] < $debt['date']) {
                        $validator->errors()->add('state', __('api.workspace.invalid_state'));
                    }
                    $reference = $payment['reference'] ?? null;
                    if (isset($paymentIds[$id]) || (is_string($reference) && isset($references[mb_strtolower(mb_trim($reference))]))) {
                        $validator->errors()->add('state', __('api.workspace.invalid_state'));
                    }
                    $paymentIds[$id] = true;
                    if (is_string($reference) && '' !== $reference) {
                        $references[mb_strtolower(mb_trim($reference))] = true;
                    }
                    if (in_array($payment['status'] ?? null, ['confirmed', 'submitted'], true)) {
                        $applied += $payment['amount'];
                    }
                    if ('confirmed' === ($payment['status'] ?? null)) {
                        $confirmed += $payment['amount'];
                    }
                }
                if ($applied > $debt['amount']) {
                    $validator->errors()->add('state', __('api.workspace.overpaid'));
                }
                if (('cancelled' === ($debt['status'] ?? null) && $applied > $confirmed)
                    || (true === ($debt['archived'] ?? false) && 'cancelled' !== ($debt['status'] ?? null) && $confirmed < $debt['amount'])) {
                    $validator->errors()->add('state', __('api.workspace.invalid_state'));
                }
                if (isset($debt['due_date'], $debt['date']) && is_string($debt['due_date']) && is_string($debt['date']) && $debt['due_date'] < $debt['date']) {
                    $validator->errors()->add('state', __('api.workspace.invalid_state'));
                }
            }
        }
        $bills = $state['bills'] ?? [];
        if (is_array($bills)) {
            foreach ($bills as $bill) {
                if ( ! is_array($bill) || ! is_array($bill['result'] ?? null)) {
                    continue;
                }
                $result = $bill['result'];
                if (isset($bill['attachment']) && ! self::attachment($bill['attachment'])) {
                    $validator->errors()->add('state', __('api.workspace.invalid_state'));
                }
                if ( ! WorkspaceBillValidation::valid($bill)) {
                    $validator->errors()->add('state', __('api.workspace.invalid_state'));
                }
                $amount = $bill['amount'] ?? null;
                $fee = $bill['fee'] ?? 0;
                $discount = $bill['discount'] ?? 0;
                if ( ! is_int($amount) || ! is_int($fee) || ! is_int($discount)) {
                    continue;
                }
                if ( ! self::reference($bill, 'group_id', $group_ids) || ($result['total'] ?? null) !== $amount + $fee - $discount) {
                    $validator->errors()->add('state', __('api.workspace.invalid_state'));
                }
                foreach (['shares', 'paid'] as $key) {
                    $values = $result[$key] ?? [];
                    if ( ! is_array($values) || array_sum($values) !== ($result['total'] ?? null)) {
                        $validator->errors()->add('state', __('api.workspace.invalid_state'));
                    }
                }
            }
        }
    }

    public static function attachment(mixed $attachment): bool
    {
        if ( ! is_array($attachment) || ! is_string($attachment['data'] ?? null) || ! is_string($attachment['name'] ?? null)) {
            return false;
        }
        $data = $attachment['data'];
        if (1 !== preg_match('/\Adata:(image\/(?:jpeg|png|webp)|application\/pdf);base64,(.+)\z/s', $data, $match)) {
            return false;
        }
        $bytes = base64_decode($match[2], true);
        if (false === $bytes || 614400 < mb_strlen($bytes, '8bit') || new finfo(FILEINFO_MIME_TYPE)->buffer($bytes) !== $match[1]) {
            return false;
        }
        $extension = mb_strtolower(pathinfo($attachment['name'], PATHINFO_EXTENSION));
        return in_array($extension, match ($match[1]) {
            'image/jpeg' => ['jpg', 'jpeg'],
            'image/png' => ['png'],
            'image/webp' => ['webp'],
            'application/pdf' => ['pdf'],
            default => [],
        }, true);
    }

    private static function validGroups(mixed $groups): bool
    {
        if ( ! is_array($groups)) {
            return false;
        }
        foreach ($groups as $group) {
            if ( ! is_array($group) || ! is_array($group['members'] ?? null) || ! is_array($group['goals'] ?? null)) {
                return false;
            }
            $members = [];
            foreach ($group['members'] as $member) {
                if ( ! is_string($member)) {
                    return false;
                }
                $members[] = mb_strtolower(mb_trim($member));
            }
            if (count(array_unique($members)) !== count($members) || count(self::ids($group['goals'])) !== count($group['goals'])) {
                return false;
            }
            foreach ($group['goals'] as $goal) {
                if ( ! is_array($goal) || ! is_array($goal['contributions'] ?? null)) {
                    return false;
                }
                $contributions = $goal['contributions'];
                if (count(self::ids($contributions)) !== count($contributions)) {
                    return false;
                }
                $references = [];
                foreach ($contributions as $contribution) {
                    if ( ! is_array($contribution)) {
                        return false;
                    }
                    $reference = $contribution['reference'] ?? null;
                    if ( ! is_string($reference) || '' === mb_trim($reference)) {
                        continue;
                    }
                    $reference = mb_strtolower(mb_trim($reference));
                    if (isset($references[$reference])) {
                        return false;
                    }
                    $references[$reference] = true;
                }
            }
        }
        return true;
    }

    /** @return array<string, true> */
    private static function ids(mixed $rows): array
    {
        $ids = [];
        if (is_array($rows)) {
            foreach ($rows as $row) {
                if (is_array($row) && is_string($row['id'] ?? null)) {
                    $ids[$row['id']] = true;
                }
            }
        }
        return $ids;
    }

    /**
     * @param array<array-key, mixed> $row
     * @param array<string, true> $ids
     */
    private static function reference(array $row, string $key, array $ids): bool
    {
        $id = $row[$key] ?? null;
        return null === $id || (is_string($id) && isset($ids[$id]));
    }
}
