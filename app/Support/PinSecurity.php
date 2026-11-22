<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\User;
use App\Problems\PinSetupRequired;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\Contracts\HasAbilities;
use Laravel\Sanctum\PersonalAccessToken;
use SensitiveParameter;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;

final class PinSecurity
{
    /** @return array{data: array{has_pin: true}, meta: array{unlock_token: string, expires_at: string}} */
    public function setup(User $user, PersonalAccessToken $token, #[SensitiveParameter] string $pin): array
    {
        return DB::transaction(function () use ($user, $token, $pin): array {
            $locked = User::query()->lockForUpdate()->findOrFail($user->id);
            abort_if(null !== $locked->pin_hash, 409, __('api.pin.already_set'));
            $locked->forceFill(['pin_hash' => Hash::make($pin), 'pin_version' => Str::random(64)])->save();
            SecurityAudit::log('auth.pin.setup', ['user_id' => $locked->id]);

            return $this->issue($locked, $token);
        });
    }
    public function persistentToken(HasAbilities $token): PersonalAccessToken
    {
        abort_unless($token instanceof PersonalAccessToken, 403, __('api.errors.forbidden'));
        return $token;
    }

    /** @return array{data: array{has_pin: true}, meta: array{unlock_token: string, expires_at: string}} */
    public function verify(User $user, PersonalAccessToken $token, #[SensitiveParameter] string $pin): array
    {
        $this->attempt($user);
        $this->check($user, $pin, 'pin');
        RateLimiter::clear($this->attemptKey($user));
        SecurityAudit::log('auth.pin.verified', ['user_id' => $user->id, 'token_id' => $token->id]);

        return $this->issue($user, $token);
    }

    /** @return array{data: array{has_pin: true}, meta: array{unlock_token: string, expires_at: string}} */
    public function change(User $user, PersonalAccessToken $token, #[SensitiveParameter] string $currentPin, #[SensitiveParameter] string $pin): array
    {
        // Count before opening the transaction: database-backed cache writes must survive a failed PIN check.
        $this->attempt($user);

        return DB::transaction(function () use ($user, $token, $currentPin, $pin): array {
            $locked = User::query()->lockForUpdate()->findOrFail($user->id);
            $this->check($locked, $currentPin, 'current_pin');
            $locked->forceFill(['pin_hash' => Hash::make($pin), 'pin_version' => Str::random(64)])->save();
            RateLimiter::clear($this->attemptKey($locked));
            SecurityAudit::log('auth.pin.changed', ['user_id' => $locked->id, 'token_id' => $token->id]);

            return $this->issue($locked, $token);
        });
    }

    /** @return array{data: array{has_pin: true}, meta: array{unlock_token: string, expires_at: string}} */
    public function issue(User $user, PersonalAccessToken $token): array
    {
        $secret = Str::random(64);
        $expires = now()->addMinutes(config()->integer('pin.unlock_minutes'));
        Cache::put($this->grantKey($secret), [$user->id, $token->id, $user->pin_version], $expires);

        return ['data' => ['has_pin' => true], 'meta' => ['unlock_token' => $secret, 'expires_at' => $expires->toAtomString()]];
    }

    public function unlocked(User $user, HasAbilities $token, #[SensitiveParameter] string $secret): bool
    {
        return $token instanceof PersonalAccessToken && 64 === mb_strlen($secret) && null !== $user->pin_version
            && Cache::get($this->grantKey($secret)) === [$user->id, $token->id, $user->pin_version];
    }

    public function lock(#[SensitiveParameter] string $secret): void
    {
        Cache::forget($this->grantKey($secret));
    }

    private function attempt(User $user): void
    {
        if (RateLimiter::increment($this->attemptKey($user), config()->integer('pin.lockout_seconds')) > config()->integer('pin.max_attempts')) {
            SecurityAudit::log('auth.pin.locked', ['user_id' => $user->id]);
            throw new TooManyRequestsHttpException(RateLimiter::availableIn($this->attemptKey($user)), __('api.pin.locked'));
        }
    }

    private function check(User $user, #[SensitiveParameter] string $pin, string $field): void
    {
        if (null === $user->pin_hash) {
            throw new PinSetupRequired(detail: __('api.pin.setup_required'));
        }

        if ( ! Hash::check($pin, $user->pin_hash)) {
            SecurityAudit::log('auth.pin.failed', ['user_id' => $user->id]);
            throw ValidationException::withMessages([$field => [__('api.pin.incorrect')]]);
        }
    }

    private function attemptKey(User $user): string
    {
        return 'pin-attempts:' . $user->id;
    }

    private function grantKey(#[SensitiveParameter] string $secret): string
    {
        return 'pin-grant:' . hash('sha256', $secret);
    }
}
