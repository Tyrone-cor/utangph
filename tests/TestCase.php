<?php

declare(strict_types=1);

namespace Tests;

use App\Models\User;
use App\Support\PinSecurity;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Laravel\Sanctum\PersonalAccessToken;

abstract class TestCase extends BaseTestCase
{
    public function withPinToken(string $token, string $unlock = ''): static
    {
        app('auth')->forgetGuards();
        return $this->withToken($token)->withHeader('X-PIN-Token', $unlock);
    }
    /** Prepare an explicitly unlocked fixture for tests of features behind the PIN gate. */
    public function withUnlockedToken(string $token, string $type = 'Bearer'): static
    {
        app('auth')->forgetGuards();
        $this->withToken($token, $type);
        $accessToken = PersonalAccessToken::findToken($token);
        if ($accessToken instanceof PersonalAccessToken && $accessToken->tokenable instanceof User) {
            $grant = app(PinSecurity::class)->issue($accessToken->tokenable, $accessToken);
            $this->withHeader('X-PIN-Token', $grant['meta']['unlock_token']);
        }
        return $this;
    }
}
