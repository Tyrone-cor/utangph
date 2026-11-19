<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Push;

use App\Http\Payloads\V1\StorePushSubscriptionPayload;
use App\Http\Requests\Push\StorePushSubscriptionRequest;
use App\Models\User;
use App\Support\AccountPush;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Arr;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;

#[Group(name: 'Push')]
#[Endpoint(title: 'Store Push Subscription', description: 'Register the current browser or Expo device for account push delivery after user permission. Call this with the platform subscription and refresh it when its token changes. Returns an opaque subscription ID bound to the signed-in account; provider endpoints are checked and the same device is reassigned safely on account switching.')]
#[Authenticated]
#[BodyParam('kind', type: 'string', description: 'Validated kind for this operation.', required: true, example: 'web')]
#[BodyParam('credentials', type: 'object', description: 'Platform subscription: web endpoint and keys, or Expo token.', required: true, example: ['endpoint' => 'https://fcm.googleapis.com/fcm/send/example', 'keys' => ['p256dh' => 'public-key', 'auth' => 'auth-secret']])]
#[Response(content: ['data' => ['id' => '01KAXQ6PH4B7MYFWKXJPT6KEK8', 'kind' => 'web', 'enabled' => true]], status: 200, description: 'Successful account-scoped operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped record was not found.'], status: 404, description: 'The account-scoped record was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The record state conflicts with this operation.'], status: 409, description: 'The record state conflicts with this operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/gone', 'title' => 'Gone', 'status' => 410, 'detail' => 'The invitation is expired or revoked.'], status: 410, description: 'The invitation is expired or revoked.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'The supplied account or financial fields are invalid.', 'errors' => ['field' => ['The field is invalid.']]], status: 422, description: 'The supplied account or financial fields are invalid.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class StorePushSubscriptionController
{
    public function __invoke(StorePushSubscriptionRequest $request, #[CurrentUser] User $user, AccountPush $push): JsonResponse
    {
        $payload = StorePushSubscriptionPayload::fromRequest($request);
        $subscription = $push->store($user, Arr::string($payload->data, 'kind'), Arr::array($payload->data, 'credentials'));
        return response()->json(['data' => ['id' => $subscription->id, 'kind' => $subscription->kind, 'enabled' => $subscription->enabled]]);
    }
}
