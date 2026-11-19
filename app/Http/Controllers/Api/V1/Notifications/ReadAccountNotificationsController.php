<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Notifications;

use App\Http\Payloads\V1\ReadAccountNotificationsPayload;
use App\Http\Requests\Notifications\ReadAccountNotificationsRequest;
use App\Models\AccountNotification;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Arr;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Header;
use Knuckles\Scribe\Attributes\Response;

#[Group(name: 'Notifications')]
#[Endpoint(title: 'Read Account Notifications', description: 'Mark selected account notifications as read for the signed-in recipient. Call this when the user opens an entry or explicitly marks the visible feed as read. Returns the number of unread rows changed, ignoring IDs belonging to other recipients and making repeated reads harmless.')]
#[Authenticated]
#[Header('Idempotency-Key', '"debt-request-1"')]
#[BodyParam('ids', type: 'object', description: 'Notification ULIDs to mark as read.', required: true, example: ['01KAXQ6PH4B7MYFWKXJPT6KEK7'])]
#[Response(content: ['data' => ['updated' => 1]], status: 200, description: 'Successful account-scoped operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped record was not found.'], status: 404, description: 'The account-scoped record was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The record state conflicts with this operation.'], status: 409, description: 'The record state conflicts with this operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/gone', 'title' => 'Gone', 'status' => 410, 'detail' => 'The invitation is expired or revoked.'], status: 410, description: 'The invitation is expired or revoked.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'The supplied account or financial fields are invalid.', 'errors' => ['field' => ['The field is invalid.']]], status: 422, description: 'The supplied account or financial fields are invalid.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class ReadAccountNotificationsController
{
    public function __invoke(ReadAccountNotificationsRequest $request, #[CurrentUser] User $user): JsonResponse
    {
        $payload = ReadAccountNotificationsPayload::fromRequest($request);
        $updated = AccountNotification::query()->where('recipient_id', $user->id)->whereIn('id', Arr::array($payload->data, 'ids'))->whereNull('read_at')->update(['read_at' => now()]);
        return response()->json(['data' => ['updated' => $updated]]);
    }
}
