<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Debts;

use App\Http\Payloads\V1\CreateDebtPayload;
use App\Http\Requests\Debts\CreateDebtRequest;
use App\Http\Resources\SharedDebtResource;
use App\Models\SharedDebt;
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
use Knuckles\Scribe\Attributes\ResponseFromApiResource;

#[Group(name: 'Debts')]
#[Endpoint(title: 'Create Debt', description: 'Propose a debt to one selected registered account using stable creditor and debtor identities. Call this after the sender confirms the intended account; an existing private record can supply only its remaining balance. Returns a pending shared record which affects neither party balance until the counterparty accepts.')]
#[Authenticated]
#[Header('Idempotency-Key', '"debt-request-1"')]
#[BodyParam('client_id', type: 'string', description: 'Stable UUID for this logical write, reused for retries.', required: true, example: '2f27ac10-a792-44bc-88ab-c7b074388057')]
#[BodyParam('counterparty_id', type: 'string', description: 'Selected registered account ULID; never a typed display name.', required: true, example: '01KAXQ6PH4B7MYFWKXJPT6KEK4')]
#[BodyParam('source_record_id', type: 'string', description: 'Optional owner private record ID for an explicit remaining-balance transfer.', required: false, example: null)]
#[BodyParam('description', type: 'string', description: 'Validated description for this operation.', required: true, example: 'Dinner')]
#[BodyParam('amount', type: 'integer', description: 'Amount in integer centavos.', required: true, example: 50000)]
#[BodyParam('direction', type: 'string', description: 'lent means the creator is creditor; borrowed means the creator is debtor.', required: true, example: 'lent')]
#[BodyParam('date', type: 'string', description: 'Validated date for this operation.', required: true, example: '2026-11-15')]
#[BodyParam('due_date', type: 'string', description: 'Validated due date for this operation.', required: false, example: null)]
#[ResponseFromApiResource(SharedDebtResource::class, model: SharedDebt::class, status: 201, factoryStates: ['documentation'])]
#[ResponseField('data.creditor.avatar', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[ResponseField('data.debtor.avatar', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[ResponseField('data.due_date', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[ResponseField('data.acknowledged_at', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[ResponseField('data.source_record_id', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[ResponseField('data.source_linked_at', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped record was not found.'], status: 404, description: 'The account-scoped record was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The record state conflicts with this operation.'], status: 409, description: 'The record state conflicts with this operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/gone', 'title' => 'Gone', 'status' => 410, 'detail' => 'The invitation is expired or revoked.'], status: 410, description: 'The invitation is expired or revoked.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'The supplied account or financial fields are invalid.', 'errors' => ['field' => ['The field is invalid.']]], status: 422, description: 'The supplied account or financial fields are invalid.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class CreateDebtController
{
    public function __invoke(CreateDebtRequest $request, #[CurrentUser] User $user, SharedDebts $debts): JsonResponse
    {
        $payload = CreateDebtPayload::fromRequest($request);
        return SharedDebtResource::make($debts->create($user, $payload->data))->response()->setStatusCode(201);
    }
}
