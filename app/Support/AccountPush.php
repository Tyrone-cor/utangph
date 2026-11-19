<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\PushSubscription;
use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class AccountPush
{
    /** @return array{web_enabled: bool, web_public_key: ?string, expo_enabled: bool} */
    public function configuration(): array
    {
        $web = config()->boolean('sharing.web_push.enabled') && '' !== config()->string('sharing.web_push.public_key') && '' !== config()->string('sharing.web_push.private_key');
        return ['web_enabled' => $web, 'web_public_key' => $web ? config()->string('sharing.web_push.public_key') : null, 'expo_enabled' => config()->boolean('sharing.expo_push.enabled')];
    }

    /** @param array<array-key, mixed> $credentials */
    public function store(User $user, string $kind, array $credentials): PushSubscription
    {
        abort_unless($this->configuration()['web' === $kind ? 'web_enabled' : 'expo_enabled'], 409, __('api.sharing.push_unavailable'));
        $token = Arr::string($credentials, 'web' === $kind ? 'endpoint' : 'token');
        if ('web' === $kind) {
            if ( ! $this->allowedEndpoint($token)) {
                throw ValidationException::withMessages(['credentials.endpoint' => __('api.sharing.push_endpoint')]);
            }
            $keys = Arr::array($credentials, 'keys');
            $publicKey = $this->decode(Arr::string($keys, 'p256dh'));
            $auth = $this->decode(Arr::string($keys, 'auth'));
            if (false === $publicKey || 65 !== mb_strlen($publicKey, '8bit') || "\x04" !== $publicKey[0] || false === $auth || 16 !== mb_strlen($auth, '8bit')) {
                throw ValidationException::withMessages(['credentials.keys' => __('api.sharing.push_keys')]);
            }
            $credentials = ['endpoint' => $token, 'keys' => $keys, 'contentEncoding' => 'aes128gcm'];
        } else {
            if (1 !== preg_match('/\A(?:Expo|Exponent)PushToken\[[a-zA-Z0-9_-]+\]\z/', $token)) {
                throw ValidationException::withMessages(['credentials.token' => __('api.sharing.push_token')]);
            }
            $credentials = ['token' => $token];
        }
        return DB::transaction(function () use ($user, $kind, $token, $credentials): PushSubscription {
            $hash = hash('sha256', $kind . ':' . $token);
            // A device belongs to only one signed-in account, including after an account switch.
            DB::table('push_subscriptions')->insertOrIgnore(['id' => (string) Str::ulid(), 'user_id' => $user->id, 'kind' => $kind, 'token_hash' => $hash, 'credentials' => encrypt(json_encode($credentials, JSON_THROW_ON_ERROR), false), 'enabled' => true, 'created_at' => now(), 'updated_at' => now()]);
            $subscription = PushSubscription::query()->where('token_hash', $hash)->lockForUpdate()->firstOrFail();
            $subscription->update(['user_id' => $user->id, 'credentials' => $credentials, 'enabled' => true, 'disabled_at' => null]);
            SecurityAudit::log('push.subscription.saved', ['user_id' => $user->id, 'subscription_id' => $subscription->id, 'kind' => $kind]);
            return $subscription;
        });
    }

    public function allowedEndpoint(string $endpoint): bool
    {
        $host = parse_url($endpoint, PHP_URL_HOST);
        if ( ! is_string($host) || 'https' !== parse_url($endpoint, PHP_URL_SCHEME) || null !== parse_url($endpoint, PHP_URL_USER) || null !== parse_url($endpoint, PHP_URL_PASS) || null !== parse_url($endpoint, PHP_URL_FRAGMENT) || ! in_array(parse_url($endpoint, PHP_URL_PORT), [null, 443], true)) {
            return false;
        }
        /** @var list<string> $allowed */
        $allowed = config('sharing.web_push.allowed_hosts');
        return Str::is($allowed, mb_strtolower($host));
    }

    private function decode(string $value): string|false
    {
        if (1 !== preg_match('/\A[A-Za-z0-9_-]+={0,2}\z/', $value)) {
            return false;
        }
        return base64_decode(strtr($value, '-_', '+/'), true);
    }
}
