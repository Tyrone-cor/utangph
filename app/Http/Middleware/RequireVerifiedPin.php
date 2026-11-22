<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\User;
use App\Problems\PinSetupRequired;
use App\Problems\PinVerificationRequired;
use App\Support\PinSecurity;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final readonly class RequireVerifiedPin
{
    public function __construct(private PinSecurity $pins) {}

    /** @param Closure(Request): Response $next */
    public function handle(Request $request, Closure $next): Response
    {
        if ( ! in_array('auth:sanctum', $request->route()?->gatherMiddleware() ?? [], true)) {
            return $next($request);
        }
        if ($request->routeIs('v1.auth.me', 'v1.auth.logout', 'v1.auth.pin.setup', 'v1.auth.pin.verify', 'v1.auth.pin.lock')) {
            return $next($request);
        }

        $user = $request->user();
        if ($user instanceof User) {
            if (null === $user->pin_hash) {
                throw new PinSetupRequired(detail: __('api.pin.setup_required'));
            }

            $token = $user->currentAccessToken();
            if ( ! $this->pins->unlocked($user, $token, $request->header('X-PIN-Token', ''))) {
                throw new PinVerificationRequired(detail: __('api.pin.verification_required'));
            }
        }

        return $next($request);
    }
}
