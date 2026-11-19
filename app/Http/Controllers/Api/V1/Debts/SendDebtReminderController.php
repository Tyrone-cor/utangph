<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Debts;

use App\Http\Payloads\V1\SendDebtReminderPayload;
use App\Http\Requests\Debts\SendDebtReminderRequest;
use App\Http\Resources\AccountNotificationResource;
use App\Models\User;
use App\Support\SharedDebts;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Header;
use Knuckles\Scribe\Attributes\Response;
use Knuckles\Scribe\Attributes\ResponseField;

#[Group(name: 'Debts')]
#[Endpoint(title: 'Send Debt Reminder', description: 'Send a personalized payment reminder to the verified debtor of an acknowledged outstanding shared debt. The verified creditor may supply a plain-text message and stable client identifier, and a selected recipient must match the debt; private contacts and unrelated users are never delivery targets. Returns the actual recipient notification, reuses logical retries and reminders within the configured interval, and queues permitted device push after commit.')]
#[Authenticated]
#[BodyParam('message', 'string', 'Optional personalized plain-text reminder, up to 2000 characters. Omit it to use the standard contextual message.', required: false, example: 'Hi Juan, could you update me about our dinner balance? Thank you!')]
#[BodyParam('client_id', 'string', 'Optional UUID for a logical send. Reuse it for retries of the same reminder and message.', required: false, example: '24b9ff08-2b6b-4345-9e60-7adc5c50b5dd')]
#[BodyParam('recipient_id', 'string', 'Selected verified account ULID, when provided. It must match the debtor already recorded on this shared debt.', required: false, example: '01KAXQ6PH4B7MYFWKXJPT6KEK4')]
#[Header('Idempotency-Key', '"debt-request-1"')]
#[Response(content: ['data' => ['id' => '01KAXQ6PH4B7MYFWKXJPT6KEK7', 'debt_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK5', 'sender_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK4', 'kind' => 'reminder', 'title' => 'Payment reminder', 'message' => 'Juan sent a reminder.', 'sender_name' => 'Juan Cruz', 'outstanding' => 50000, 'description' => 'Dinner', 'url' => '/utang/linked-01KAXQ6PH4B7MYFWKXJPT6KEK5', 'read_at' => null, 'created_at' => '2026-11-15T00:00:00+00:00']], status: 200, description: 'Successful account-scoped operation.')]
#[ResponseField('data.read_at', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped record was not found.'], status: 404, description: 'The account-scoped record was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The record state conflicts with this operation.'], status: 409, description: 'The record state conflicts with this operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/gone', 'title' => 'Gone', 'status' => 410, 'detail' => 'The invitation is expired or revoked.'], status: 410, description: 'The invitation is expired or revoked.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'The supplied account or financial fields are invalid.', 'errors' => ['field' => ['The field is invalid.']]], status: 422, description: 'The supplied account or financial fields are invalid.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class SendDebtReminderController
{
    public function __invoke(SendDebtReminderRequest $request, #[CurrentUser] User $user, SharedDebts $debts): JsonResponse
    {
        $payload = SendDebtReminderPayload::fromRequest($request);
        return AccountNotificationResource::make($debts->remind($user, $debts->visible($user, $payload->debt), $payload->message, $payload->clientId, $payload->recipientId))->response()->setStatusCode(200);
    }
}
