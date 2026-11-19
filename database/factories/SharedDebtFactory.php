<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\SharedDebt;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<SharedDebt>
 */
final class SharedDebtFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'creator_id' => User::factory(),
            'creditor_id' => fn(array $attributes): mixed => $attributes['creator_id'],
            'debtor_id' => User::factory(),
            'client_id' => fake()->uuid(),
            'description' => 'Shared dinner',
            'amount' => 50000,
            'date' => now()->toDateString(),
            'status' => 'pending',
            'id' => (string) Str::ulid(),
            'created_at' => now(),
            'updated_at' => now(),
        ];
    }
}
