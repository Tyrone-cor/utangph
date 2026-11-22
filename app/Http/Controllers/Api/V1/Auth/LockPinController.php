<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Auth;

use App\Support\PinSecurity;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Knuckles\Scribe\Attributes\Authenticated;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Header;
use Knuckles\Scribe\Attributes\Response;

#[Group(name: 'Authentication')]
#[Endpoint(title: 'Lock PIN', description: 'Revoke the unlock credential supplied in X-PIN-Token. Call this when the application moves to the background or the user locks it, then discard the credential from memory. Returns no content; the bearer token stays signed in and can verify the PIN again.')]
#[Authenticated]
#[Header('X-PIN-Token', 'example-unlock-credential')]
#[Response(content: '', status: 204, description: 'The supplied unlock credential was revoked.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/unauthorized', 'title' => 'Unauthorized', 'status' => 401, 'detail' => 'Unauthenticated.'], status: 401, description: 'Authentication failed.')]
#[Response(content: ['type' => 'https://apiguide.dev/errors/forbidden', 'title' => 'Forbidden', 'status' => 403, 'detail' => 'Forbidden.'], status: 403, description: 'The token lacks auth:me.')]
final class LockPinController
{
    public function __invoke(Request $request, PinSecurity $pins): HttpResponse
    {
        $pins->lock($request->header('X-PIN-Token', ''));
        return response()->noContent()->header('Cache-Control', 'no-store');
    }
}
