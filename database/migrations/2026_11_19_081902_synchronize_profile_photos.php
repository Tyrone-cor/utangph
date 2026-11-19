<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        DB::table('workspaces')->select('user_id')->whereNotNull('state')->orderBy('user_id')->chunkById(
            25,
            /** @param Collection<int, stdClass> $workspaces */
            static function (Collection $workspaces): void {
                foreach ($workspaces as $workspace) {
                    if ( ! is_string($workspace->user_id)) {
                        continue;
                    }
                    $userId = $workspace->user_id;
                    DB::transaction(static function () use ($userId): void {
                        $row = DB::table('workspaces')->where('user_id', $userId)->lockForUpdate()->first();
                        $user = DB::table('users')->where('id', $userId)->lockForUpdate()->first();
                        if (null === $row || null === $user || ! is_string($row->state)) {
                            return;
                        }
                        $state = json_decode(Crypt::decryptString($row->state), true, 32, JSON_THROW_ON_ERROR);
                        if ( ! is_array($state) || ! is_array($state['profile'] ?? null)) {
                            return;
                        }
                        $legacy = $state['profile']['avatar'] ?? null;
                        $avatar = $user->public_avatar ?? $legacy;
                        if ( ! is_string($avatar) || '' === $avatar) {
                            return;
                        }
                        if (null === $user->public_avatar) {
                            DB::table('users')->where('id', $userId)->update(['public_avatar' => $avatar, 'updated_at' => now()]);
                        }
                        if ($legacy === $avatar) {
                            return;
                        }
                        $revision = filter_var($row->revision, FILTER_VALIDATE_INT);
                        if ( ! is_int($revision)) {
                            throw new LogicException('Invalid workspace revision.');
                        }
                        $state['profile']['avatar'] = $avatar;
                        DB::table('workspaces')->where('user_id', $userId)->update([
                            'revision' => $revision + 1,
                            'state' => Crypt::encryptString(json_encode($state, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)),
                            'updated_at' => now(),
                        ]);
                    });
                }
            },
            'user_id',
        );
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Restoring divergent photos would reintroduce the bug and overwrite later uploads.
    }
};
