<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Invitations;

use App\Http\Payloads\V1\ShowDebtInvitationPayload;
use App\Http\Requests\Invitations\ShowDebtInvitationRequest;
use App\Models\User;
use App\Support\DebtInvitations;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Knuckles\Scribe\Attributes\ResponseField;
use Knuckles\Scribe\Attributes\UrlParam;

#[Group(name: 'Invitations')]
#[Endpoint(title: 'Show Debt Invitation', description: 'Preview a manual debt invitation as its intended verified email recipient. Call this after signing in through the invitation URL and before agreeing to its terms. Returns only the inviter identity, financial proposal and expiry; the private source notes and earlier payment evidence remain private.')]
#[Authenticated]
#[UrlParam('token', type: 'string', description: 'The opaque 64-character invitation token from the privately shared claim URL.', example: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')]
#[Response(content: ['data' => ['sender' => ['id' => '01KAXQ6PH4B7MYFWKXJPT6KEK4', 'username' => 'juan_cruz', 'display_name' => 'Juan Cruz', 'avatar' => null], 'description' => 'Dinner', 'amount' => 50000, 'direction' => 'borrowed', 'date' => '2026-11-15', 'due_date' => null, 'expires_at' => '2026-11-22T00:00:00+00:00', 'debt_id' => null]], status: 200, description: 'Successful account-scoped operation.')]
#[ResponseField('data.sender.avatar', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[ResponseField('data.due_date', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[ResponseField('data.debt_id', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped record was not found.'], status: 404, description: 'The account-scoped record was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The record state conflicts with this operation.'], status: 409, description: 'The record state conflicts with this operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/gone', 'title' => 'Gone', 'status' => 410, 'detail' => 'The invitation is expired or revoked.'], status: 410, description: 'The invitation is expired or revoked.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'The supplied account or financial fields are invalid.', 'errors' => ['field' => ['The field is invalid.']]], status: 422, description: 'The supplied account or financial fields are invalid.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class ShowDebtInvitationController
{
    public function __invoke(ShowDebtInvitationRequest $request, #[CurrentUser] User $user, DebtInvitations $invitations): JsonResponse
    {
        $payload = ShowDebtInvitationPayload::fromRequest($request);
        return response()->json(['data' => $invitations->preview($user, $payload->token)]);
    }
}
