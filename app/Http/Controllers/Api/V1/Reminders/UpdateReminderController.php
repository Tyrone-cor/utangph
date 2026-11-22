<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Reminders;

use App\Http\Payloads\V1\UpdateReminderPayload;
use App\Http\Requests\Reminders\UpdateReminderRequest;
use App\Http\Resources\DebtReminderResource;
use App\Models\User;
use App\Support\DebtReminders;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Header;
use Knuckles\Scribe\Attributes\Response;
use Knuckles\Scribe\Attributes\ResponseField;
use Knuckles\Scribe\Attributes\UrlParam;

#[Group(name: 'Reminders')]
#[Endpoint(title: 'Update Reminder', description: 'Edit a pending reminder, cancel it, or send it immediately. Submit the current revision to protect changes made on another device; sending and cancellation reuse completed results safely while sent reminders cannot be edited. Returns the authoritative reminder status, notification identifier and updated revision after the transaction commits.')]
#[Authenticated]
#[UrlParam('reminder', 'string', 'Sender-owned reminder ULID.', required: true, example: '01KAXQ6PH4B7MYFWKXJPT6KEK8')]
#[BodyParam('action', 'string', 'One of update, send or cancel.', required: true, example: 'update')]
#[BodyParam('revision', 'integer', 'Current reminder revision, used to reject stale edits.', required: true, example: 1)]
#[BodyParam('message', 'string', 'Plain-text reminder up to 2000 characters; required for creation or update.', required: false, example: 'Hi Juan, could you update me about dinner? Thank you!')]
#[BodyParam('timezone', 'string', 'IANA display time zone; required for creation or update.', required: false, example: 'Asia/Manila')]
#[BodyParam('scheduled_at', 'string', 'Future ISO 8601 instant with Z or a numeric offset; required for later delivery or update.', required: false, example: '2026-12-01T01:00:00+00:00')]
#[Header('Idempotency-Key', 'reminder-request-1')]
#[Response(content: ['data' => ['id' => '01KAXQ6PH4B7MYFWKXJPT6KEK8', 'sender_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK4', 'recipient_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK6', 'debt_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK5', 'client_id' => '24b9ff08-2b6b-4345-9e60-7adc5c50b5dd', 'message' => 'Hi Juan, could you update me about dinner? Thank you!', 'timezone' => 'Asia/Manila', 'scheduled_at' => '2026-12-01T01:00:00+00:00', 'available_at' => '2026-12-01T01:00:00+00:00', 'status' => 'scheduled', 'sent_at' => null, 'notification_id' => null, 'cancel_reason' => null, 'revision' => 1, 'created_at' => '2026-11-22T01:00:00+00:00']], status: 200, description: 'Persistent reminder with its current delivery status.')]
#[ResponseField('data.sent_at', 'string', 'Null until this delivery state applies.', nullable: true)]
#[ResponseField('data.notification_id', 'string', 'Null until this delivery state applies.', nullable: true)]
#[ResponseField('data.cancel_reason', 'string', 'Null until this delivery state applies.', nullable: true)]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped reminder or debt was not found.'], status: 404, description: 'The account-scoped reminder or debt was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The reminder changed, is closed, or a payment reminder was sent recently.'], status: 409, description: 'The reminder changed, is closed, or a payment reminder was sent recently.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'Choose a valid message, recipient and future date with an explicit offset.', 'errors' => ['scheduled_at' => ['Choose a future date and time.']]], status: 422, description: 'Choose a valid message, recipient and future date with an explicit offset.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class UpdateReminderController
{
    public function __invoke(UpdateReminderRequest $request, #[CurrentUser] User $user, DebtReminders $reminders): JsonResponse
    {
        $payload = UpdateReminderPayload::fromRequest($request);
        $reminder = $reminders->update($user, $payload->reminder, $payload->action, $payload->revision, $payload->message, $payload->timezone, $payload->scheduledAt);
        return DebtReminderResource::make($reminder)->response()->setStatusCode(200);
    }
}
