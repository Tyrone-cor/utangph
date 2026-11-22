<?php

declare(strict_types=1);

use App\Models\User;
use App\Support\WorkspaceValidation;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/** @return array<string, mixed> */
function photoUpdateBody(string $endpoint, ?string $avatar): array
{
    if ('/v1/account/profile' === $endpoint) {
        return ['username' => 'photo_owner', 'display_name' => 'Photo Owner', 'avatar' => $avatar];
    }

    return ['revision' => 0, 'state' => [
        'version' => 1,
        'profile' => ['name' => 'Photo Owner', 'display_name' => 'Owner', 'email' => 'owner@example.test', 'avatar' => $avatar],
        'debts' => [], 'groups' => [], 'bills' => [], 'reminders' => [], 'notifications' => [],
    ]];
}

function profilePhotoData(int $size): string
{
    $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', true);
    if (false === $png) {
        throw new LogicException('Invalid test photo.');
    }

    return 'data:image/png;base64,' . base64_encode(mb_str_pad($png, $size, "\xC3\xA9", STR_PAD_RIGHT, '8bit'));
}

dataset('profile photo endpoints', ['/v1/workspace', '/v1/account/profile']);

it('saves and reloads a profile photo at the 5 MB limit', function (string $endpoint): void {
    $user = User::factory()->create();
    $token = $user->createToken('photos', ['workspace:write', 'workspace:read', 'account:write', 'auth:me'])->plainTextToken;
    $avatar = profilePhotoData(5 * 1024 * 1024);

    $response = $this->withUnlockedToken($token)->putJson($endpoint, photoUpdateBody($endpoint, $avatar))->assertOk();
    if ('/v1/workspace' === $endpoint) {
        $response->assertJsonPath('data.state.profile.avatar', $avatar);
        $this->getJson('/v1/workspace')->assertOk()->assertJsonPath('data.state.profile.avatar', $avatar);
    } else {
        $response->assertJsonPath('data.avatar', $avatar);
    }
    expect($user->refresh()->public_avatar)->toBe($avatar);
    $this->getJson('/v1/auth/me')->assertOk()->assertJsonPath('data.public_avatar', $avatar);
})->with('profile photo endpoints');

it('rejects a profile photo one byte above 5 MB', function (string $endpoint): void {
    $user = User::factory()->create();
    $token = $user->createToken('photos', ['workspace:write', 'account:write'])->plainTextToken;
    $avatar = profilePhotoData(5 * 1024 * 1024 + 1);
    $field = '/v1/workspace' === $endpoint ? 'state.profile.avatar' : 'avatar';

    $this->withUnlockedToken($token)->putJson($endpoint, photoUpdateBody($endpoint, $avatar))
        ->assertProblem(422)->assertJsonValidationErrors($field);
    expect($user->refresh()->public_avatar)->toBeNull();
    $this->assertDatabaseCount('workspaces', 0);
})->with('profile photo endpoints');

it('rejects invalid or mislabeled profile photo content', function (string $endpoint, string $avatar): void {
    $token = User::factory()->create()->createToken('photos', ['workspace:write', 'account:write'])->plainTextToken;
    $field = '/v1/workspace' === $endpoint ? 'state.profile.avatar' : 'avatar';

    $this->withUnlockedToken($token)->putJson($endpoint, photoUpdateBody($endpoint, $avatar))
        ->assertProblem(422)->assertJsonValidationErrors($field);
})->with('profile photo endpoints')->with([
    'mislabeled HTML' => 'data:image/png;base64,' . base64_encode('<html>not a photo</html>'),
    'mislabeled image' => str_replace('image/png', 'image/jpeg', profilePhotoData(100)),
    'SVG' => 'data:image/svg+xml;base64,' . base64_encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
    'invalid base64' => 'data:image/png;base64,!!!!',
]);

it('allows clearing a profile photo', function (string $endpoint): void {
    $user = User::factory()->create(['public_avatar' => profilePhotoData(100)]);
    $token = $user->createToken('photos', ['workspace:write', 'account:write'])->plainTextToken;

    $this->withUnlockedToken($token)->putJson($endpoint, photoUpdateBody($endpoint, null))->assertOk();
    expect($user->refresh()->public_avatar)->toBeNull();
})->with('profile photo endpoints');

it('keeps the receipt attachment limit separate from profile photos', function (): void {
    expect(WorkspaceValidation::attachment(['name' => 'receipt.png', 'data' => profilePhotoData(700_000)]))->toBeFalse();
});
