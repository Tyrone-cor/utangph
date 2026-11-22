<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Reminders;

use App\Http\Payloads\V1\ListRemindersPayload;
use App\Http\Requests\Reminders\ListRemindersRequest;
use App\Http\Resources\DebtReminderResource;
use App\Models\DebtReminder;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use JustSteveKing\Toolbox\Pagination\CursorPage;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Knuckles\Scribe\Attributes\ResponseField;

#[Group(name: 'Reminders')]
#[Endpoint(title: 'List Reminders', description: 'List persistent reminders created by the signed-in sender across web and mobile. Refresh this cursor-paginated collection to see automatic delivery, cancellation and edited schedules without saving reminder projections into the private workspace. Returns scheduled, sent and cancelled reminders newest first with UTC delivery instants and the selected display time zone.')]
#[Authenticated]
#[Response(content: [['id' => '01KAXQ6PH4B7MYFWKXJPT6KEK8', 'sender_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK4', 'recipient_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK6', 'debt_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK5', 'client_id' => '24b9ff08-2b6b-4345-9e60-7adc5c50b5dd', 'message' => 'Hi Juan, could you update me about dinner? Thank you!', 'timezone' => 'Asia/Manila', 'scheduled_at' => '2026-12-01T01:00:00+00:00', 'available_at' => '2026-12-01T01:00:00+00:00', 'status' => 'scheduled', 'sent_at' => null, 'notification_id' => null, 'cancel_reason' => null, 'revision' => 1, 'created_at' => '2026-11-22T01:00:00+00:00']], status: 200, description: 'Persistent reminder page with its current delivery status.')]
#[ResponseField('[].sent_at', 'string', 'Null until this delivery state applies.', nullable: true)]
#[ResponseField('[].notification_id', 'string', 'Null until this delivery state applies.', nullable: true)]
#[ResponseField('[].cancel_reason', 'string', 'Null until this delivery state applies.', nullable: true)]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped reminder or debt was not found.'], status: 404, description: 'The account-scoped reminder or debt was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The reminder changed, is closed, or a payment reminder was sent recently.'], status: 409, description: 'The reminder changed, is closed, or a payment reminder was sent recently.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'Choose a valid message, recipient and future date with an explicit offset.', 'errors' => ['scheduled_at' => ['Choose a future date and time.']]], status: 422, description: 'Choose a valid message, recipient and future date with an explicit offset.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class ListRemindersController
{
    /** @return CursorPage<int, DebtReminder> */
    public function __invoke(ListRemindersRequest $request, #[CurrentUser] User $user): CursorPage
    {
        $payload = ListRemindersPayload::fromRequest($request);
        return CursorPage::of(DebtReminder::query()->where('sender_id', $user->id)->orderByDesc('id')->cursorPaginate($payload->perPage), DebtReminderResource::class);
    }
}
