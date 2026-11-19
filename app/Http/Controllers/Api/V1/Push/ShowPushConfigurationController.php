<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Push;

use App\Http\Payloads\V1\ShowPushConfigurationPayload;
use App\Http\Requests\Push\ShowPushConfigurationRequest;
use App\Models\User;
use App\Support\AccountPush;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Knuckles\Scribe\Attributes\ResponseField;

#[Group(name: 'Push')]
#[Endpoint(title: 'Show Push Configuration', description: 'Read the public push capabilities configured for this deployment. Call this before asking for browser or mobile notification permission. Returns only feature availability and the public VAPID key, keeping private signing keys and Expo access credentials on the server.')]
#[Authenticated]
#[Response(content: ['data' => ['web_enabled' => false, 'web_public_key' => null, 'expo_enabled' => false]], status: 200, description: 'Successful account-scoped operation.')]
#[ResponseField('data.web_public_key', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped record was not found.'], status: 404, description: 'The account-scoped record was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The record state conflicts with this operation.'], status: 409, description: 'The record state conflicts with this operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/gone', 'title' => 'Gone', 'status' => 410, 'detail' => 'The invitation is expired or revoked.'], status: 410, description: 'The invitation is expired or revoked.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'The supplied account or financial fields are invalid.', 'errors' => ['field' => ['The field is invalid.']]], status: 422, description: 'The supplied account or financial fields are invalid.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class ShowPushConfigurationController
{
    public function __invoke(ShowPushConfigurationRequest $request, #[CurrentUser] User $user, AccountPush $push): JsonResponse
    {
        ShowPushConfigurationPayload::fromRequest($request);
        return response()->json(['data' => $push->configuration()]);
    }
}
