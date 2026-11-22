<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Debts;

use App\Http\Payloads\V1\ShowDebtPayload;
use App\Http\Requests\Debts\ShowDebtRequest;
use App\Http\Resources\SharedDebtResource;
use App\Models\SharedDebt;
use App\Models\User;
use App\Support\SharedDebts;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Knuckles\Scribe\Attributes\ResponseField;
use Knuckles\Scribe\Attributes\ResponseFromApiResource;

#[Group(name: 'Debts')]
#[Endpoint(title: 'Show Debt', description: 'Read one shared debt and its payment history as either participant. Use it when following a notification or reviewing an account-linked ledger entry. Returns public participant identities and shared financial fields; unrelated accounts receive no record.')]
#[Authenticated]
#[ResponseFromApiResource(SharedDebtResource::class, model: SharedDebt::class, status: 200, factoryStates: ['documentation'])]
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
final class ShowDebtController
{
    public function __invoke(ShowDebtRequest $request, #[CurrentUser] User $user, SharedDebts $debts): JsonResponse
    {
        $payload = ShowDebtPayload::fromRequest($request);
        return SharedDebtResource::make($debts->visible($user, $payload->debt))->response();
    }
}
