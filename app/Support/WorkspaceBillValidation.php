<?php

declare(strict_types=1);

namespace App\Support;

final class WorkspaceBillValidation
{
    /** @param array<array-key, mixed> $bill */
    public static function valid(array $bill): bool
    {
        $people = $bill['participants'] ?? null;
        $amount = $bill['amount'] ?? null;
        $fee = $bill['fee'] ?? 0;
        $discount = $bill['discount'] ?? 0;
        $result = $bill['result'] ?? null;
        if ( ! is_array($people) || ! is_int($amount) || ! is_int($fee) || ! is_int($discount) || ! is_array($result)) {
            return false;
        }
        $people = array_values($people);
        $names = [];
        foreach ($people as $person) {
            if ( ! is_string($person) || '' === mb_trim($person) || in_array(mb_strtolower($person), $names, true)) {
                return false;
            }
            $names[] = mb_strtolower($person);
        }
        if ([] === $people) {
            return false;
        }
        $weights = self::weights($bill, $people, $amount);
        $total = $amount + $fee - $discount;
        if (null === $weights || 0 >= $total || ($result['total'] ?? null) !== $total) {
            return false;
        }
        $shares = self::allocate($total, $weights);
        $paid = array_fill(0, count($people), 0);
        $payers = $bill['payers'] ?? [['person' => $people[0], 'amount' => $total]];
        if ( ! is_array($payers)) {
            return false;
        }
        foreach ($payers as $payer) {
            if ( ! is_array($payer) || ! is_int($payer['amount'] ?? null)) {
                return false;
            }
            $index = array_search($payer['person'] ?? null, $people, true);
            if (false === $index) {
                return false;
            }
            $paid[$index] += $payer['amount'];
        }
        if (array_sum($paid) !== $total) {
            return false;
        }
        $remaining = [];
        foreach ($people as $index => $person) {
            foreach (['shares' => $shares[$index], 'paid' => $paid[$index], 'balances' => $paid[$index] - $shares[$index]] as $key => $expected) {
                $map = $result[$key] ?? null;
                if ( ! is_array($map) || count($map) !== count($people) || ($map[$person] ?? null) !== $expected) {
                    return false;
                }
            }
            $remaining[$person] = $paid[$index] - $shares[$index];
        }
        $transfers = $result['transfers'] ?? null;
        if ( ! is_array($transfers) || count($transfers) >= count($people)) {
            return false;
        }
        foreach ($transfers as $transfer) {
            if ( ! is_array($transfer) || ! is_string($transfer['from'] ?? null) || ! is_string($transfer['to'] ?? null) || ! is_int($transfer['amount'] ?? null)) {
                return false;
            }
            $from = $transfer['from'];
            $to = $transfer['to'];
            $value = $transfer['amount'];
            if ( ! isset($remaining[$from], $remaining[$to]) || 0 >= $value || $remaining[$from] > -$value || $remaining[$to] < $value) {
                return false;
            }
            $remaining[$from] += $value;
            $remaining[$to] -= $value;
        }
        return array_all($remaining, static fn(int $balance): bool => 0 === $balance);
    }

    /**
     * @param array<array-key, mixed> $bill
     * @param list<string> $people
     * @return list<int|float>|null
     */
    private static function weights(array $bill, array $people, int $amount): ?array
    {
        $mode = $bill['mode'] ?? null;
        if ('equal' === $mode) {
            return array_fill(0, count($people), 1);
        }
        if (in_array($mode, ['custom', 'percentage', 'percent'], true)) {
            $values = $bill['custom' === $mode ? 'custom_amounts' : 'percentages'] ?? null;
            if ( ! is_array($values)) {
                return null;
            }
            $weights = [];
            foreach ($people as $person) {
                $value = $values[$person] ?? 0;
                if (( ! is_int($value) && ! is_float($value)) || 0 > $value) {
                    return null;
                }
                $weights[] = $value;
            }
            $sum = array_sum($weights);
            return 'custom' === $mode ? ($sum === $amount ? $weights : null) : (0.000001 > abs($sum - 100) ? $weights : null);
        }
        $items = $bill['items'] ?? null;
        if ('itemized' !== $mode || ! is_array($items) || [] === $items) {
            return null;
        }
        $weights = array_fill(0, count($people), 0);
        $sum = 0;
        foreach ($items as $item) {
            if ( ! is_array($item) || ! is_int($item['amount'] ?? null) || ! is_array($item['participants'] ?? null) || [] === $item['participants']) {
                return null;
            }
            $assigned = [];
            foreach ($item['participants'] as $person) {
                if ( ! is_string($person)) {
                    return null;
                }
                $assigned[] = $person;
            }
            if (count(array_unique($assigned)) !== count($assigned)) {
                return null;
            }
            $shares = self::allocate($item['amount'], array_fill(0, count($assigned), 1));
            foreach ($assigned as $index => $person) {
                $target = array_search($person, $people, true);
                if (false === $target) {
                    return null;
                }
                $weights[$target] += $shares[$index];
            }
            $sum += $item['amount'];
        }
        return $sum === $amount ? array_values($weights) : null;
    }

    /**
     * @param list<int|float> $weights
     * @return list<int>
     */
    private static function allocate(int $total, array $weights): array
    {
        if (0 === array_sum($weights)) {
            $weights = array_fill(0, count($weights), 1);
        }
        $sum = array_sum($weights);
        $raw = array_map(static fn(int|float $weight): float => $total * $weight / $sum, $weights);
        $shares = array_map(intval(...), $raw);
        $order = array_keys($weights);
        usort($order, static fn(int $a, int $b): int => ($raw[$b] - $shares[$b]) <=> ($raw[$a] - $shares[$a]) ?: $a <=> $b);
        $remainder = $total - array_sum($shares);
        for ($index = 0; $remainder > 0; $index++, $remainder--) {
            $shares[$order[$index % count($order)]]++;
        }
        return array_values($shares);
    }
}
