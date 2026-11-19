<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Invitations;

use App\Http\Payloads\V1\ManageDebtInvitationPayload;
use App\Http\Requests\Invitations\ManageDebtInvitationRequest;
use App\Models\User;
use App\Support\DebtInvitations;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Arr;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Header;
use Knuckles\Scribe\Attributes\Response;

#[Group(name: 'Invitations')]
#[Endpoint(title: 'Manage Debt Invitation', description: 'Create or revoke a time-limited invitation for one private manual debt. Use create only after confirming the intended recipient email, or revoke to release an unclaimed source record. Returns a secure claim URL whose token is stored only as a hash and which can be claimed only by the matching verified account.')]
#[Authenticated]
#[Header('Idempotency-Key', '"debt-request-1"')]
#[BodyParam('source_record_id', type: 'string', description: 'Optional owner private record ID for an explicit remaining-balance transfer.', required: true, example: null)]
#[BodyParam('action', type: 'string', description: 'Validated action for this operation.', required: true, example: 'create')]
#[BodyParam('email', type: 'string', description: 'Validated email for this operation.', required: false, example: 'maria@example.com')]
#[Response(content: ['data' => ['status' => 'pending', 'url' => 'https://app.example.com/invitations/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'expires_at' => '2026-11-22T00:00:00+00:00']], status: 200, description: 'Successful account-scoped operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped record was not found.'], status: 404, description: 'The account-scoped record was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The record state conflicts with this operation.'], status: 409, description: 'The record state conflicts with this operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/gone', 'title' => 'Gone', 'status' => 410, 'detail' => 'The invitation is expired or revoked.'], status: 410, description: 'The invitation is expired or revoked.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'The supplied account or financial fields are invalid.', 'errors' => ['field' => ['The field is invalid.']]], status: 422, description: 'The supplied account or financial fields are invalid.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class ManageDebtInvitationController
{
    public function __invoke(ManageDebtInvitationRequest $request, #[CurrentUser] User $user, DebtInvitations $invitations): JsonResponse
    {
        $payload = ManageDebtInvitationPayload::fromRequest($request);
        return response()->json(['data' => $invitations->manage($user, Arr::string($payload->data, 'source_record_id'), Arr::string($payload->data, 'action'), isset($payload->data['email']) ? Arr::string($payload->data, 'email') : null)]);
    }
}
