<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Models\PushSubscription;
use App\Support\SecurityAudit;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Throwable;

final class CheckExpoPushReceipt implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;
    public int $timeout = 25;

    public function __construct(public readonly string $subscriptionId, public readonly string $receiptId)
    {
        $this->onQueue(config()->string('sharing.push_queue'));
    }

    public function backoff(): int
    {
        return 300;
    }

    public function handle(): void
    {
        $subscription = PushSubscription::query()->find($this->subscriptionId);
        if (null === $subscription || ! $subscription->enabled) {
            return;
        }
        $request = Http::acceptJson()->timeout(15)->connectTimeout(5);
        $accessToken = config()->string('sharing.expo_push.access_token');
        if ('' !== $accessToken) {
            $request = $request->withToken($accessToken);
        }
        $response = $request->post('https://exp.host/--/api/v2/push/getReceipts', ['ids' => [$this->receiptId]]);
        $receipt = $response->json('data.' . $this->receiptId);
        if ( ! $response->successful() || ! is_array($receipt)) {
            throw new RuntimeException('Expo receipt unavailable.');
        }
        $details = $receipt['details'] ?? null;
        if (is_array($details) && 'DeviceNotRegistered' === ($details['error'] ?? null)) {
            $subscription->update(['enabled' => false, 'disabled_at' => now()]);
        }
        if ('ok' !== ($receipt['status'] ?? null)) {
            $error = is_array($details) ? ($details['error'] ?? null) : null;
            $known = ['DeviceNotRegistered', 'MessageTooBig', 'MessageRateExceeded', 'MismatchSenderId', 'InvalidCredentials'];
            SecurityAudit::log('push.receipt.failed', ['subscription_id' => $subscription->id, 'provider_error' => in_array($error, $known, true) ? $error : 'Unknown']);
        }
    }

    public function failed(?Throwable $exception): void
    {
        SecurityAudit::log('push.receipt.unavailable', ['subscription_id' => $this->subscriptionId]);
    }
}
