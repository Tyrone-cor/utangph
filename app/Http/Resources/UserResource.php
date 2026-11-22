<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

final class UserResource extends JsonResource
{
    /**
     * @return array{id: string, name: string, username: string, public_display_name: string, public_avatar: ?string, email: string, has_pin: bool, email_verified_at: ?string, created_at: ?string, updated_at: ?string}
     */
    public function toArray(Request $request): array
    {
        /** @var User $user */
        $user = $this->resource;

        return [
            'id' => $user->id,
            'name' => $user->name,
            'username' => $user->accountUsername(),
            'public_display_name' => $user->accountName(),
            'public_avatar' => $user->public_avatar,
            'email' => $user->email,
            'has_pin' => null !== $user->pin_hash,
            'email_verified_at' => $user->email_verified_at?->toAtomString(),
            'created_at' => $user->created_at?->toAtomString(),
            'updated_at' => $user->updated_at?->toAtomString(),
        ];
    }
}
