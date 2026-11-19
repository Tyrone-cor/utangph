<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\AccountNotification;
use App\Models\PushSubscription;

interface PushTransport
{
    /** @return array{outcome: 'accepted'|'expired'|'retry', receipt: ?string} */
    public function send(PushSubscription $subscription, AccountNotification $notification): array;
}
