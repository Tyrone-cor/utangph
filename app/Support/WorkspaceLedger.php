<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use LogicException;

final class WorkspaceLedger
{
    /** @return array{revision: int, state: array<string, mixed>|null} */
    public function read(User $user): array
    {
        $row = DB::table('workspaces')->where('user_id', $user->id)->first();
        if (null === $row) {
            return ['revision' => 0, 'state' => null];
        }

        $revision = $row->revision;
        if (is_string($revision) && ctype_digit($revision)) {
            $revision = filter_var($revision, FILTER_VALIDATE_INT);
        }
        if ( ! is_int($revision)) {
            throw new LogicException('Invalid workspace revision.');
        }
        if (null === $row->state) {
            return ['revision' => $revision, 'state' => null];
        }
        if ( ! is_string($row->state)) {
            throw new LogicException('Invalid workspace document.');
        }
        $decoded = json_decode(Crypt::decryptString($row->state), true, 32, JSON_THROW_ON_ERROR);
        if ( ! is_array($decoded)) {
            throw new LogicException('Invalid workspace document.');
        }
        foreach (array_keys(Arr::array($decoded, 'reminders', [])) as $index) {
            Arr::forget($decoded, 'reminders.' . $index . '.account.username');
        }
        /** @var array<string, mixed> $decoded */
        return ['revision' => $revision, 'state' => $decoded];
    }

    /**
     * @param array<string, mixed> $state
     * @return array{revision: int, state: array<string, mixed>}
     */
    public function write(User $user, int $revision, array $state): array
    {
        return DB::transaction(static function () use ($user, $revision, $state): array {
            DB::table('workspaces')->insertOrIgnore([
                'user_id' => $user->id,
                'revision' => 0,
                'state' => null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            DB::table('workspaces')->where('user_id', $user->id)->lockForUpdate()->first();
            app(SourceDebts::class)->assertWritable($user, $state);
            $profile = Arr::array($state, 'profile');
            if (array_key_exists('avatar', $profile)) {
                $avatar = null === $profile['avatar'] ? null : Arr::string($profile, 'avatar');
                $user->update(['public_avatar' => $avatar]);
            } elseif (null !== $user->refresh()->public_avatar) {
                $state['profile'] = [...$profile, 'avatar' => $user->public_avatar];
            }
            $encrypted = Crypt::encryptString(json_encode($state, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
            $updated = DB::table('workspaces')->where('user_id', $user->id)->where('revision', $revision)->update([
                'revision' => $revision + 1,
                'state' => $encrypted,
                'updated_at' => now(),
            ]);
            abort_if(1 !== $updated, 409, __('api.workspace.conflict'));

            return ['revision' => $revision + 1, 'state' => $state];
        });
    }

    public function updateAvatar(User $user, ?string $avatar): void
    {
        DB::transaction(function () use ($user, $avatar): void {
            DB::table('workspaces')->where('user_id', $user->id)->lockForUpdate()->first();
            $workspace = $this->read($user);
            $user->update(['public_avatar' => $avatar]);
            $state = $workspace['state'];
            if (null === $state) {
                return;
            }
            $profile = Arr::array($state, 'profile');
            if (($profile['avatar'] ?? null) === $avatar) {
                return;
            }
            $state['profile'] = [...$profile, 'avatar' => $avatar];
            DB::table('workspaces')->where('user_id', $user->id)->update([
                'revision' => $workspace['revision'] + 1,
                'state' => Crypt::encryptString(json_encode($state, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)),
                'updated_at' => now(),
            ]);
        });
    }
}
