<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

return new class extends Migration {
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        DB::table('users')->whereNull('username')->select('id')->orderBy('id')->chunkById(200, static function ($users): void {
            foreach ($users as $user) {
                if (is_string($user->id)) {
                    DB::table('users')->where('id', $user->id)->whereNull('username')->update(['username' => 'u_' . Str::lower($user->id)]);
                }
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Usernames become public identifiers. A rollback must not erase names users have shared.
    }
};
