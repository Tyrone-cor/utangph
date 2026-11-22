<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Override;

/** @extends Factory<User> */
final class UserFactory extends Factory
{
    /** @var class-string<User> */
    #[Override]
    protected $model = User::class;

    /** @return array<string,mixed> */
    public function definition(): array
    {
        return [
            'id' => mb_strtolower((string) Str::ulid()),
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => 'password',
            'pin_hash' => Hash::make('123456'),
            'pin_version' => Str::random(64),
            'remember_token' => Str::random(10),
        ];
    }

    public function unverified(): static
    {
        return $this->state(fn(array $attributes): array => [
            'email_verified_at' => null,
        ]);
    }

    public function documentation(): static
    {
        return $this->state(fn(): array => [
            'id' => '01kaxq6ph4b7myfwkxjpt6kek4',
            'name' => 'Jane Doe',
            'username' => 'jane_doe',
            'email' => 'jane@example.com',
            'email_verified_at' => '2026-01-01T12:00:00+00:00',
            'created_at' => '2026-01-01T12:00:00+00:00',
            'updated_at' => '2026-01-01T12:00:00+00:00',
        ]);
    }

    public function withoutPin(): static
    {
        return $this->state(fn(): array => ['pin_hash' => null, 'pin_version' => null]);
    }
}
