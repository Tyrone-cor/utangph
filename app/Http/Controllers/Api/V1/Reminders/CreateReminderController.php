<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Reminders;

use App\Http\Payloads\V1\CreateReminderPayload;
use App\Http\Requests\Reminders\CreateReminderRequest;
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

#[Group(name: 'Reminders')]
#[Endpoint(title: 'Create Reminder', description: 'Send a payment reminder now or schedule automatic delivery for a future instant. Call this after choosing a verified debtor of an accepted outstanding shared debt; provide a stable client UUID for retries and an ISO 8601 timestamp with an offset for later delivery. Returns the persistent sender-owned reminder, whose in-app notification and enabled device push are delivered together without either app remaining open.')]
#[Authenticated]
#[BodyParam('debt_id', 'string', 'Accepted shared debt ULID owed to the sender.', required: true, example: '01KAXQ6PH4B7MYFWKXJPT6KEK5')]
#[BodyParam('recipient_id', 'string', 'Verified debtor account ULID matching the debt.', required: true, example: '01KAXQ6PH4B7MYFWKXJPT6KEK6')]
#[BodyParam('client_id', 'string', 'Stable UUID for this creation; reuse unchanged on retries.', required: true, example: '24b9ff08-2b6b-4345-9e60-7adc5c50b5dd')]
#[BodyParam('delivery', 'string', 'Use now to send immediately, or later to schedule.', required: true, example: 'later')]
#[BodyParam('message', 'string', 'Plain-text reminder up to 2000 characters; required for creation or update.', required: true, example: 'Hi Juan, could you update me about dinner? Thank you!')]
#[BodyParam('timezone', 'string', 'IANA display time zone; required for creation or update.', required: true, example: 'Asia/Manila')]
#[BodyParam('scheduled_at', 'string', 'Future ISO 8601 instant with Z or a numeric offset; required for later delivery or update.', required: false, example: '2026-12-01T01:00:00+00:00')]
#[Header('Idempotency-Key', 'reminder-request-1')]
#[Response(content: ['data' => ['id' => '01KAXQ6PH4B7MYFWKXJPT6KEK8', 'sender_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK4', 'recipient_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK6', 'debt_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK5', 'client_id' => '24b9ff08-2b6b-4345-9e60-7adc5c50b5dd', 'message' => 'Hi Juan, could you update me about dinner? Thank you!', 'timezone' => 'Asia/Manila', 'scheduled_at' => '2026-12-01T01:00:00+00:00', 'available_at' => '2026-12-01T01:00:00+00:00', 'status' => 'scheduled', 'sent_at' => null, 'notification_id' => null, 'cancel_reason' => null, 'revision' => 1, 'created_at' => '2026-11-22T01:00:00+00:00']], status: 201, description: 'Persistent reminder with its current delivery status.')]
#[ResponseField('data.sent_at', 'string', 'Null until this delivery state applies.', nullable: true)]
#[ResponseField('data.notification_id', 'string', 'Null until this delivery state applies.', nullable: true)]
#[ResponseField('data.cancel_reason', 'string', 'Null until this delivery state applies.', nullable: true)]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped reminder or debt was not found.'], status: 404, description: 'The account-scoped reminder or debt was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The reminder changed, is closed, or a payment reminder was sent recently.'], status: 409, description: 'The reminder changed, is closed, or a payment reminder was sent recently.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'Choose a valid message, recipient and future date with an explicit offset.', 'errors' => ['scheduled_at' => ['Choose a future date and time.']]], status: 422, description: 'Choose a valid message, recipient and future date with an explicit offset.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class CreateReminderController
{
    public function __invoke(CreateReminderRequest $request, #[CurrentUser] User $user, DebtReminders $reminders): JsonResponse
    {
        $payload = CreateReminderPayload::fromRequest($request);
        $reminder = $reminders->create($user, $payload->debt, $payload->recipient, $payload->clientId, $payload->message, $payload->timezone, $payload->scheduledAt);
        return DebtReminderResource::make($reminder)->response()->setStatusCode(201);
    }
}
