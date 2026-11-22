<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Payloads\V1\VerifyPinPayload;
use App\Http\Requests\Auth\VerifyPinRequest;
use App\Models\User;
use App\Support\PinSecurity;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;

#[Group(name: 'Authentication')]
#[Endpoint(title: 'Verify PIN', description: 'Unlock an account using its six-digit PIN. Call this on every application launch or web refresh before fetching protected records. Returns an unlock credential bound to the current bearer token; five incorrect attempts trigger a fifteen-minute account-wide lockout.')]
#[Authenticated]

#[BodyParam('pin', type: 'string', description: 'The current six-digit PIN.', required: true, example: '012345')]
#[Response(content: ['data' => ['has_pin' => true], 'meta' => ['unlock_token' => 'example-unlock-credential', 'expires_at' => '2026-11-22T18:00:00+00:00']], status: 200, description: 'PIN accepted. Keep the unlock token only in memory.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Unauthenticated.'], status: 401, description: 'Authentication failed.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'Forbidden.'], status: 403, description: 'The token lacks auth:me.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'The PIN must contain exactly six digits.'], status: 422, description: 'Invalid PIN format, confirmation or current PIN.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/rate-limit-exceeded', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'Too many PIN attempts. Try again in fifteen minutes.'], status: 429, description: 'Too many attempts; honor Retry-After.')]
#[Response(content: ['type' => 'https://utangph.com/problems/pin-setup-required', 'title' => 'PIN Setup Required', 'status' => 423, 'detail' => 'Create a PIN before continuing.'], status: 423, description: 'PIN setup or verification is required.')]
final class VerifyPinController
{
    public function __invoke(VerifyPinRequest $request, #[CurrentUser] User $user, PinSecurity $pins): JsonResponse
    {
        $payload = VerifyPinPayload::fromRequest($request);
        $token = $pins->persistentToken($user->currentAccessToken());
        return response()->json($pins->verify($user, $token, $payload->pin))->header('Cache-Control', 'no-store');
    }
}
