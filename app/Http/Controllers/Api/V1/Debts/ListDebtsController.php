<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Debts;

use App\Http\Payloads\V1\ListDebtsPayload;
use App\Http\Requests\Debts\ListDebtsRequest;
use App\Http\Resources\SharedDebtResource;
use App\Models\SharedDebt;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use JustSteveKing\Toolbox\Pagination\CursorPage;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Knuckles\Scribe\Attributes\ResponseField;

#[Group(name: 'Debts')]
#[Endpoint(title: 'List Debts', description: 'List shared debts in which the authenticated account is a creditor or debtor. Call this when opening or refreshing either ledger, including proposals awaiting consent. Returns a cursor page ordered newest first with the same payment state and outstanding balance for both parties.')]
#[Authenticated]
#[Response(content: [['id' => '01KAXQ6PH4B7MYFWKXJPT6KEK5', 'creator_id' => '01KAXQ6PH4B7MYFWKXJPT6KEK4', 'creditor' => ['id' => '01KAXQ6PH4B7MYFWKXJPT6KEK4', 'username' => 'juan_cruz', 'display_name' => 'Juan Cruz', 'avatar' => null], 'debtor' => ['id' => '01KAXQ6PH4B7MYFWKXJPT6KEK6', 'username' => 'maria', 'display_name' => 'Juan Cruz', 'avatar' => null], 'description' => 'Dinner', 'amount' => 50000, 'outstanding' => 0, 'status' => 'pending', 'date' => '2026-11-15', 'due_date' => null, 'acknowledged_at' => null, 'source_record_id' => null, 'source_linked_at' => null, 'payments' => [], 'created_at' => '2026-11-15T00:00:00+00:00', 'updated_at' => '2026-11-15T00:00:00+00:00']], status: 200, description: 'Successful account-scoped operation.')]
#[ResponseField('[].creditor.avatar', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[ResponseField('[].debtor.avatar', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[ResponseField('[].due_date', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[ResponseField('[].acknowledged_at', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[ResponseField('[].source_record_id', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[ResponseField('[].source_linked_at', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped record was not found.'], status: 404, description: 'The account-scoped record was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The record state conflicts with this operation.'], status: 409, description: 'The record state conflicts with this operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/gone', 'title' => 'Gone', 'status' => 410, 'detail' => 'The invitation is expired or revoked.'], status: 410, description: 'The invitation is expired or revoked.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'The supplied account or financial fields are invalid.', 'errors' => ['field' => ['The field is invalid.']]], status: 422, description: 'The supplied account or financial fields are invalid.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class ListDebtsController
{
    /** @return CursorPage<int, SharedDebt> */
    public function __invoke(ListDebtsRequest $request, #[CurrentUser] User $user): CursorPage
    {
        ListDebtsPayload::fromRequest($request);
        return CursorPage::of(SharedDebt::forUser($user)->with(['creator', 'creditor', 'debtor', 'payments'])->orderByDesc('id')->cursorPaginate($request->integer('per_page', 25)), SharedDebtResource::class);
    }
}
