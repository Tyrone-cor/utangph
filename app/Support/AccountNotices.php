<?php

declare(strict_types=1);

namespace App\Support;

use App\Jobs\DeliverAccountPush;
use App\Models\AccountNotification;
use App\Models\SharedDebt;
use App\Models\User;

final class AccountNotices
{
    public function send(SharedDebt $debt, User $sender, string $recipientId, string $kind, string $eventKey, ?string $message = null): AccountNotification
    {
        $key = hash('sha256', $recipientId . ':' . $eventKey);
        $existing = AccountNotification::query()->where('dedupe_key', $key)->first();
        if (null !== $existing) {
            return $existing;
        }
        $amount = number_format(('pending' === $debt->status ? $debt->amount : $debt->outstanding()) / 100, 2);
        $notification = AccountNotification::query()->create([
            'recipient_id' => $recipientId, 'sender_id' => $sender->id, 'debt_id' => $debt->id,
            'kind' => $kind, 'dedupe_key' => $key,
            'payload' => [
                'title' => __('api.sharing.title_' . $kind),
                'message' => $message ?? __('api.sharing.message', ['sender' => $sender->accountName(), 'amount' => $amount, 'description' => $debt->description]),
                'sender_name' => $sender->accountName(), 'outstanding' => 'pending' === $debt->status ? $debt->amount : $debt->outstanding(),
                'description' => $debt->description, 'url' => '/utang/linked-' . $debt->id,
            ],
        ]);
        DeliverAccountPush::dispatch($notification->id)->afterCommit();
        return $notification;
    }
}
