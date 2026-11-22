<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Payloads\V1\SetupPinPayload;
use App\Http\Requests\Auth\SetupPinRequest;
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
#[Endpoint(title: 'Setup PIN', description: 'Create a PIN for an existing account that has none. Call this after signing in when has_pin is false, sending six ASCII digits and their confirmation. Returns a short-lived unlock credential for this sign-in token; keep it only in memory and send it as X-PIN-Token on protected requests.')]
#[Authenticated]

#[BodyParam('pin', type: 'string', description: 'New PIN of exactly six ASCII digits; leading zeros are preserved.', required: true, example: '012345')]
#[BodyParam('pin_confirmation', type: 'string', description: 'Repeat the new PIN exactly.', required: true, example: '012345')]
#[Response(content: ['data' => ['has_pin' => true], 'meta' => ['unlock_token' => 'example-unlock-credential', 'expires_at' => '2026-11-22T18:00:00+00:00']], status: 200, description: 'PIN accepted. Keep the unlock token only in memory.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Unauthenticated.'], status: 401, description: 'Authentication failed.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'Forbidden.'], status: 403, description: 'The token lacks auth:me.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'The PIN must contain exactly six digits.'], status: 422, description: 'Invalid PIN format, confirmation or current PIN.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/rate-limit-exceeded', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'Too many PIN attempts. Try again in fifteen minutes.'], status: 429, description: 'Too many attempts; honor Retry-After.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'A PIN is already set. Use Change PIN.'], status: 409, description: 'The account already has a PIN.')]
final class SetupPinController
{
    public function __invoke(SetupPinRequest $request, #[CurrentUser] User $user, PinSecurity $pins): JsonResponse
    {
        $payload = SetupPinPayload::fromRequest($request);
        $token = $pins->persistentToken($user->currentAccessToken());
        return response()->json($pins->setup($user, $token, $payload->pin))->header('Cache-Control', 'no-store');
    }
}
