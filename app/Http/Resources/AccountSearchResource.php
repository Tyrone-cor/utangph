<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

final class AccountSearchResource extends JsonResource
{
    /** @return array{id: string, username: string, display_name: string, avatar: string|null, email_verified: bool} */
    public function toArray(Request $request): array
    {
        /** @var User $user */
        $user = $this->resource;
        return ['id' => $user->id, 'username' => $user->accountUsername(), 'display_name' => $user->accountName(), 'avatar' => $user->public_avatar, 'email_verified' => $user->hasVerifiedEmail()];
    }
}
