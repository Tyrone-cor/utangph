<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Workspace;

use App\Http\Requests\Workspace\ShowWorkspaceRequest;
use App\Http\Resources\WorkspaceResource;
use App\Models\User;
use App\Support\WorkspaceLedger;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Knuckles\Scribe\Attributes\ResponseField;

#[Group(name: 'Workspace')]
#[Endpoint(
    title: 'Show Workspace',
    description: 'Load the authenticated user\'s private UtangPH ledger. Call this when opening the web workspace before recording changes. It returns the saved document and its concurrency revision, or a null state and revision zero for a new account; documents are encrypted at rest and no sample records are created.',
)]
#[Authenticated]
#[ResponseField(name: 'data.state', type: 'object', description: 'Version-one private client ledger. Null means this account has not saved a workspace.', nullable: true)]
#[Response(content: ['data' => ['revision' => 0, 'state' => null]], status: 200, description: 'Private workspace and current revision; null state means no records have been saved.')]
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
    description: 'Token is missing the workspace:read ability.',
)]
final class ShowWorkspaceController
{
    public function __invoke(ShowWorkspaceRequest $request, #[CurrentUser] User $user, WorkspaceLedger $ledger): JsonResponse
    {
        return WorkspaceResource::make($ledger->read($user))->response()->header('Cache-Control', 'private, no-store');
    }
}
