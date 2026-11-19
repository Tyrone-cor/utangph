<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Users;

use App\Http\Payloads\V1\SearchUsersPayload;
use App\Http\Requests\Users\SearchUsersRequest;
use App\Http\Resources\AccountSearchResource;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Arr;
use JustSteveKing\Toolbox\Pagination\CursorPage;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response;
use Knuckles\Scribe\Attributes\ResponseField;

#[Group(name: 'Users')]
#[Endpoint(title: 'Search Users', description: 'Find registered accounts by public display name or username prefix, or by exact verified email. Prefix a username with @ to search handles only and confirm the unique username with the person before proposing a shared debt. Results include email verification status so clients can explain why an account cannot yet be linked; private contact details and the signed-in account are excluded.')]
#[Authenticated]
#[Response(content: [['id' => '01KAXQ6PH4B7MYFWKXJPT6KEK4', 'username' => 'juan_cruz', 'display_name' => 'Juan Cruz', 'avatar' => null, 'email_verified' => true]], status: 200, description: 'Public identities matching the account search, including verification status.')]
#[ResponseField('[].avatar', 'string', 'Optional value; null while unavailable.', nullable: true)]
#[ResponseField('[].email_verified', 'boolean', 'Whether this account has verified its email and can receive a debt proposal.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Authentication is required.'], status: 401, description: 'Authentication is required.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'The token ability or account role does not permit this action.'], status: 403, description: 'The token ability or account role does not permit this action.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/not-found', 'title' => 'Not Found', 'status' => 404, 'detail' => 'The account-scoped record was not found.'], status: 404, description: 'The account-scoped record was not found.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/conflict', 'title' => 'Conflict', 'status' => 409, 'detail' => 'The record state conflicts with this operation.'], status: 409, description: 'The record state conflicts with this operation.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/gone', 'title' => 'Gone', 'status' => 410, 'detail' => 'The invitation is expired or revoked.'], status: 410, description: 'The invitation is expired or revoked.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/validation-failed', 'title' => 'Validation Failed', 'status' => 422, 'detail' => 'The supplied account or financial fields are invalid.', 'errors' => ['field' => ['The field is invalid.']]], status: 422, description: 'The supplied account or financial fields are invalid.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/too-many-requests', 'title' => 'Too Many Requests', 'status' => 429, 'detail' => 'The account rate limit was exceeded.'], status: 429, description: 'The account rate limit was exceeded.')]
final class SearchUsersController
{
    /** @return CursorPage<int, User> */
    public function __invoke(SearchUsersRequest $request, #[CurrentUser] User $user): CursorPage
    {
        $payload = SearchUsersPayload::fromRequest($request);
        $query = User::query()->where('id', '!=', $user->id);
        $term = mb_strtolower(Arr::string($payload->data, 'q'));
        $usernameOnly = str_starts_with($term, '@');
        if ($usernameOnly) {
            $term = mb_substr($term, 1);
        }
        if ( ! $usernameOnly && str_contains($term, '@')) {
            $query->whereNotNull('email_verified_at')->whereRaw('lower(email) = ?', [$term]);
        } else {
            $prefix = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $term) . '%';
            $query->where(function (Builder $identities) use ($prefix, $usernameOnly): void {
                $identities->whereRaw("lower(username) like ? escape '!'", [$prefix]);
                if ( ! $usernameOnly) {
                    $identities->orWhereRaw("lower(coalesce(public_name, name)) like ? escape '!'", [$prefix]);
                }
            });
        }
        return CursorPage::of($query->orderBy('id')->cursorPaginate(min(10, $request->integer('per_page', 10))), AccountSearchResource::class);
    }
}
