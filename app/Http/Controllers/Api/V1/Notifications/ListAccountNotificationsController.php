<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Notifications;

use App\Http\Payloads\V1\ListAccountNotificationsPayload;
use App\Http\Requests\Notifications\ListAccountNotificationsRequest;
use App\Http\Resources\AccountNotificationResource;
use App\Models\AccountNotification;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use JustSteveKing\Toolbox\Pagination\CursorPage;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Knuckles\Scribe\Attributes\ResponseField;

#[Group(name: 'Notifications')]
#[Endpoint(title: 'List Account Notifications', description: 'List in-app notifications addressed to the authenticated account. Call this when opening the notification feed and while refreshing the signed-in workspace. Returns a newest-first cursor page containing the sender, debt context and internal navigation URL without exposing other accounts notifications.')]
#[Authenticated]
#[Response(content: [['id' => '01KAXQ6PH4B7MYFWKXJPT6KEK7', 'debt_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK5', 'sender_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK4', 'kind' => 'reminder', 'title' => 'Payment reminder', 'message' => 'Juan sent a reminder.', 'sender_name' => 'Juan Cruz', 'outstanding' => 50000, 'description' => 'Dinner', 'url' => '/utang/linked-01KAXQ6PH4B7MYFWKXJPT6KEK5', 'read_at' => null, 'created_at' => '2026-11-15T00:00:00+00:00']], status: 200, description: 'Successful account-scoped operation.')]
#[ResponseField('[].read_at', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped record was not found.'], status: 404, description: 'The account-scoped record was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The record state conflicts with this operation.'], status: 409, description: 'The record state conflicts with this operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/gone', 'title' => 'Gone', 'status' => 410, 'detail' => 'The invitation is expired or revoked.'], status: 410, description: 'The invitation is expired or revoked.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'The supplied account or financial fields are invalid.', 'errors' => ['field' => ['The field is invalid.']]], status: 422, description: 'The supplied account or financial fields are invalid.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class ListAccountNotificationsController
{
    /** @return CursorPage<int, AccountNotification> */
    public function __invoke(ListAccountNotificationsRequest $request, #[CurrentUser] User $user): CursorPage
    {
        ListAccountNotificationsPayload::fromRequest($request);
        return CursorPage::of(AccountNotification::query()->where('recipient_id', $user->id)->orderByDesc('id')->cursorPaginate($request->integer('per_page', 25)), AccountNotificationResource::class);
    }
}
