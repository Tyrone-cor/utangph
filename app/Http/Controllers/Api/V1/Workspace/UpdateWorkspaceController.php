<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Workspace;

use App\Http\Payloads\V1\UpdateWorkspacePayload;
use App\Http\Requests\Workspace\UpdateWorkspaceRequest;
use App\Http\Resources\WorkspaceResource;
use App\Models\User;
use App\Support\SecurityAudit;
use App\Support\WorkspaceLedger;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;

#[Group(name: 'Workspace')]
#[Endpoint(
    title: 'Update Workspace',
    description: 'Persist the authenticated user\'s private financial workspace after an edit. Submit the revision returned by the last read so a stale tab cannot overwrite newer records; a conflict returns 409 and requires reloading before retrying. The ledger validates integer centavos, payment totals and references, encrypts the saved document, and returns the next revision; statuses represent the owner\'s bookkeeping rather than independent recipient verification.',
)]
#[Authenticated]
#[BodyParam(name: 'revision', type: 'integer', description: 'Revision from the last successful workspace response. Zero creates the first saved ledger.', required: true, example: 0)]
#[BodyParam(name: 'state', type: 'object', description: 'Version-one private ledger containing profile, debts, groups, bills, reminders and notifications. The optional profile.avatar is the account photo displayed throughout UtangPH, including account search and shared debts; use a JPEG, PNG or WebP data URL up to 5 MB (5,242,880 decoded bytes), or null to remove it. Other profile and financial fields remain private. Amounts are integer centavos and only confirmed payments reduce balances.', required: true)]
#[Response(content: ['data' => ['revision' => 1, 'state' => ['version' => 1, 'profile' => ['name' => 'Juan Dela Cruz', 'display_name' => 'Juan', 'email' => 'juan@example.com'], 'debts' => [], 'groups' => [], 'bills' => [], 'reminders' => [], 'notifications' => []]]], status: 200, description: 'Saved private ledger and incremented concurrency revision.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'Your workspace changed in another tab. Reload before saving again.'], status: 409, description: 'The submitted revision is stale. Reload the workspace and reapply the intended change.')]
#[Response(
    content: [
        'type' => 'https://apiguide.dev/errors/unauthorized',
        'title' => 'Unauthorized',
        'status' => 401,
        'detail' => 'Unauthenticated.',
    ],
    status: 401,
    description: 'Authentication failed.',
)]
#[Response(
    content: [
        'type' => 'https://apiguide.dev/errors/forbidden',
        'title' => 'Forbidden',
        'status' => 403,
        'detail' => 'Forbidden.',
    ],
    status: 403,
    description: 'Token is missing the workspace:write ability.',
)]
#[Response(
    content: [
        'type' => 'https://apiguide.dev/errors/validation-failed',
        'title' => 'Validation Failed',
        'status' => 422,
        'detail' => 'The financial records are inconsistent or invalid.',
        'errors' => ['state' => ['The financial records are inconsistent or invalid.']],
    ],
    status: 422,
    description: 'Invalid document shape, duplicate payment IDs, excess repayments or inconsistent bill totals.',
)]
final class UpdateWorkspaceController
{
    public function __invoke(UpdateWorkspaceRequest $request, #[CurrentUser] User $user, WorkspaceLedger $ledger): JsonResponse
    {
        $payload = UpdateWorkspacePayload::fromRequest($request);

        $saved = $ledger->write($user, $payload->revision, $payload->state);
        SecurityAudit::log('workspace.update.success', ['user_id' => $user->id, 'revision' => $saved['revision']]);
        return WorkspaceResource::make($saved)->response()->header('Cache-Control', 'private, no-store');
    }
}
