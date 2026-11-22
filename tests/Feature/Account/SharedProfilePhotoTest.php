<?php

declare(strict_types=1);

use App\Models\SharedDebt;
use App\Models\User;
use App\Support\WorkspaceLedger;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

function sharedProfilePhoto(string $variant = ''): string
{
    $bytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', true);
    if (false === $bytes) {
        throw new LogicException('Invalid test photo.');
    }
    return 'data:image/png;base64,' . base64_encode($bytes . $variant);
}

/** @return array<string, mixed> */
function sharedPhotoWorkspace(?string $avatar): array
{
    return [
        'version' => 1,
        'profile' => ['name' => 'Private Name', 'display_name' => 'Private nickname', 'email' => 'private@example.test', 'mobile' => '09123456789', 'avatar' => $avatar],
        'debts' => [], 'groups' => [], 'bills' => [], 'reminders' => [], 'notifications' => [],
    ];
}

it('shows a photo saved through My profile to a second account in search and shared debt responses', function (): void {
    $owner = User::factory()->create(['name' => 'Jason Acalas', 'username' => 'jasonacalas']);
    $viewer = User::factory()->create();
    $debt = SharedDebt::factory()->create(['creator_id' => $viewer->id, 'creditor_id' => $viewer->id, 'debtor_id' => $owner->id, 'status' => 'acknowledged']);
    $photo = sharedProfilePhoto();
    $ownerToken = $owner->createToken('profile', ['workspace:write', 'auth:me'])->plainTextToken;

    $this->withUnlockedToken($ownerToken)->putJson('/v1/workspace', ['revision' => 0, 'state' => sharedPhotoWorkspace($photo)])->assertOk();
    $this->getJson('/v1/auth/me')->assertOk()->assertJsonPath('data.public_avatar', $photo);

    app('auth')->forgetGuards();
    $viewerToken = $viewer->createToken('viewer', ['debts:read', 'users:read'])->plainTextToken;
    $this->withUnlockedToken($viewerToken)->getJson('/v1/debts')->assertOk()->assertJsonPath('0.debtor.avatar', $photo);
    $this->getJson('/v1/debts/' . $debt->id)->assertOk()->assertJsonPath('data.debtor.avatar', $photo);
    $this->getJson('/v1/users/search?q=jason')->assertOk()->assertJsonPath('0.avatar', $photo)
        ->assertJsonMissingPath('0.email')->assertJsonMissingPath('0.mobile')->assertJsonMissingPath('0.profile');
});

it('synchronizes public photo changes and removal with the workspace and rejects stale photo snapshots', function (): void {
    $owner = User::factory()->create();
    $token = $owner->createToken('profile', ['workspace:read', 'workspace:write', 'account:write'])->plainTextToken;
    $state = sharedPhotoWorkspace(sharedProfilePhoto());
    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertOk();

    $replacement = sharedProfilePhoto('replacement');
    $this->putJson('/v1/account/profile', ['username' => 'photo_owner', 'display_name' => 'Photo Owner', 'avatar' => $replacement])->assertOk();
    $this->getJson('/v1/workspace')->assertOk()->assertJsonPath('data.state.profile.avatar', $replacement)->assertJsonPath('data.revision', 2);
    $this->putJson('/v1/workspace', ['revision' => 1, 'state' => $state])->assertProblem(409);
    expect($owner->refresh()->public_avatar)->toBe($replacement);

    $this->putJson('/v1/account/profile', ['username' => 'photo_owner', 'display_name' => 'Photo Owner', 'avatar' => null])->assertOk();
    $this->getJson('/v1/workspace')->assertOk()->assertJsonPath('data.state.profile.avatar', null)->assertJsonPath('data.revision', 3);
    $this->putJson('/v1/workspace', ['revision' => 2, 'state' => sharedPhotoWorkspace($replacement)])->assertProblem(409);
    expect($owner->refresh()->public_avatar)->toBeNull();
});

it('does not change the account photo when a workspace save conflicts', function (): void {
    $owner = User::factory()->create();
    $token = $owner->createToken('profile', ['workspace:write'])->plainTextToken;
    $photo = sharedProfilePhoto();
    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => sharedPhotoWorkspace($photo)])->assertOk();
    $this->putJson('/v1/workspace', ['revision' => 0, 'state' => sharedPhotoWorkspace(null)])->assertProblem(409);
    expect($owner->refresh()->public_avatar)->toBe($photo);
});

it('preserves an existing account photo when an older client omits the workspace avatar field', function (): void {
    $photo = sharedProfilePhoto();
    $owner = User::factory()->create(['public_avatar' => $photo]);
    $token = $owner->createToken('profile', ['workspace:write'])->plainTextToken;
    $state = sharedPhotoWorkspace(null);
    unset($state['profile']['avatar']);
    $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])->assertOk()->assertJsonPath('data.state.profile.avatar', $photo);
    expect($owner->refresh()->public_avatar)->toBe($photo);
});

it('repairs already uploaded workspace photos and preserves an existing account photo without exposing other profile fields', function (): void {
    $legacy = User::factory()->create();
    $current = User::factory()->create(['public_avatar' => sharedProfilePhoto()]);
    foreach ([$legacy, $current] as $owner) {
        DB::table('workspaces')->insert([
            'user_id' => $owner->id, 'revision' => 3,
            'state' => Crypt::encryptString(json_encode(sharedPhotoWorkspace($owner->is($legacy) ? sharedProfilePhoto() : null), JSON_THROW_ON_ERROR)),
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }
    $migration = require database_path('migrations/2026_11_19_081902_synchronize_profile_photos.php');
    $migration->up();
    expect($legacy->refresh()->public_avatar)->toBe(sharedProfilePhoto());
    expect(app(WorkspaceLedger::class)->read($current))->toMatchArray([
        'revision' => 4,
        'state' => sharedPhotoWorkspace(sharedProfilePhoto()),
    ]);
    $migration->up();
    expect(app(WorkspaceLedger::class)->read($current)['revision'])->toBe(4);
});
