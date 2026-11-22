<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Account;

use App\Http\Payloads\V1\UpdateAccountProfilePayload;
use App\Http\Requests\Account\UpdateAccountProfileRequest;
use App\Http\Resources\AccountProfileResource;
use App\Models\User;
use App\Support\SecurityAudit;
use App\Support\WorkspaceLedger;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\BodyParam;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Knuckles\Scribe\Attributes\ResponseField;
use Knuckles\Scribe\Attributes\ResponseFromApiResource;

#[Group(name: 'Account')]
#[Endpoint(title: 'Update Account Profile', description: 'Update your private username and the display name shown in account search and shared ledgers. The photo is the same account photo used by My profile; changing or removing it also updates the saved workspace photo and advances its revision when necessary. Returns your account identity including your username, which is accessible only through your own account.')]
#[Authenticated]
#[BodyParam('username', type: 'string', description: 'Private username visible only to the account owner.', required: true, example: 'juan_cruz')]
#[BodyParam('display_name', type: 'string', description: 'Validated display name for this operation.', required: true, example: 'Juan Cruz')]
#[BodyParam('avatar', type: 'string', description: 'Account photo as a JPEG, PNG or WebP data URL with decoded image content up to 5 MB (5,242,880 bytes), or null to remove the photo throughout the application.', required: true, example: null)]
#[ResponseFromApiResource(AccountProfileResource::class, model: User::class, status: 200, factoryStates: ['documentation'])]
#[ResponseField('data.avatar', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped record was not found.'], status: 404, description: 'The account-scoped record was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The record state conflicts with this operation.'], status: 409, description: 'The record state conflicts with this operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/gone', 'title' => 'Gone', 'status' => 410, 'detail' => 'The invitation is expired or revoked.'], status: 410, description: 'The invitation is expired or revoked.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'The supplied account or financial fields are invalid.', 'errors' => ['field' => ['The field is invalid.']]], status: 422, description: 'The supplied account or financial fields are invalid.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class UpdateAccountProfileController
{
    public function __invoke(UpdateAccountProfileRequest $request, #[CurrentUser] User $user, WorkspaceLedger $ledger): JsonResponse
    {
        $payload = UpdateAccountProfilePayload::fromRequest($request);
        DB::transaction(static function () use ($user, $payload, $ledger): void {
            $avatar = null === $payload->data['avatar'] ? null : Arr::string($payload->data, 'avatar');
            $ledger->updateAvatar($user, $avatar);
            $user->update(['username' => Arr::string($payload->data, 'username'), 'public_name' => Arr::string($payload->data, 'display_name')]);
        });
        SecurityAudit::log('account.public_identity.updated', ['user_id' => $user->id]);
        return AccountProfileResource::make($user)->response();
    }
}
