<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\AccountNotification;
use App\Models\PushSubscription;
use App\Webhooks\HostResolver;
use GuzzleHttp\Psr7\HttpFactory;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;
use RuntimeException;

final readonly class ProviderPushTransport implements PushTransport
{
    public function __construct(private AccountPush $push, private HostResolver $resolver) {}

    public function send(PushSubscription $subscription, AccountNotification $notification): array
    {
        $payload = $notification->payload;
        $data = ['notification_id' => $notification->id, 'recipient_id' => $notification->recipient_id, 'debt_id' => $notification->debt_id, 'url' => Arr::string($payload, 'url')];
        if ('expo' === $subscription->kind) {
            if ( ! $this->push->configuration()['expo_enabled']) {
                return ['outcome' => 'retry', 'receipt' => null];
            }
            $request = Http::acceptJson()->timeout(15)->connectTimeout(5);
            $accessToken = config()->string('sharing.expo_push.access_token');
            if ('' !== $accessToken) {
                $request = $request->withToken($accessToken);
            }
            $response = $request->post('https://exp.host/--/api/v2/push/send', ['to' => Arr::string($subscription->credentials, 'token'), 'title' => Str::limit(Arr::string($payload, 'title'), 80), 'body' => Str::limit(Arr::string($payload, 'message'), 160), 'data' => $data, 'sound' => 'default', 'channelId' => 'debts', 'priority' => 'high', 'tag' => $notification->id, 'collapseId' => $notification->id, 'ttl' => 3600]);
            if ('DeviceNotRegistered' === $response->json('data.details.error')) {
                return ['outcome' => 'expired', 'receipt' => null];
            }
            $receipt = $response->json('data.id');
            return ['outcome' => $response->successful() && 'ok' === $response->json('data.status') && is_string($receipt) ? 'accepted' : 'retry', 'receipt' => is_string($receipt) ? $receipt : null];
        }
        $endpoint = Arr::string($subscription->credentials, 'endpoint');
        if ( ! $this->push->allowedEndpoint($endpoint)) {
            return ['outcome' => 'expired', 'receipt' => null];
        }
        if ( ! $this->push->configuration()['web_enabled']) {
            return ['outcome' => 'retry', 'receipt' => null];
        }
        $host = parse_url($endpoint, PHP_URL_HOST);
        if ( ! is_string($host)) {
            throw new RuntimeException('Invalid push provider host.');
        }
        $addresses = $this->resolver->addresses($host);
        if ([] === $addresses) {
            throw new RuntimeException('Push provider DNS unavailable.');
        }
        foreach ($addresses as $address) {
            if (false === filter_var($address, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
                throw new RuntimeException('Push provider must resolve to a public address.');
            }
        }
        $client = new WebPushHttpClient($host, $addresses[0]);
        $factory = new HttpFactory();
        $webPush = new WebPush(['VAPID' => ['subject' => config()->string('sharing.web_push.subject'), 'publicKey' => config()->string('sharing.web_push.public_key'), 'privateKey' => config()->string('sharing.web_push.private_key')]], ['TTL' => 3600], $client, $factory, $factory);
        $report = $webPush->sendOneNotification(Subscription::create($subscription->credentials), json_encode(['title' => Arr::string($payload, 'title'), 'body' => Arr::string($payload, 'message'), 'tag' => $notification->id, 'data' => $data], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
        return ['outcome' => $report->isSuccess() ? 'accepted' : ($report->isSubscriptionExpired() ? 'expired' : 'retry'), 'receipt' => null];
    }
}
