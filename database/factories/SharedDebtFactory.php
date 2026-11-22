<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\SharedDebt;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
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

    public function documentation(): static
    {
        return $this->state(fn(): array => [
            'id' => '01KAXQ6PH4B7MYFWKXJPT6KEK6',
            'creator_id' => '01kaxq6ph4b7myfwkxjpt6kek4',
            'creditor_id' => '01kaxq6ph4b7myfwkxjpt6kek4',
            'debtor_id' => '01kaxq6ph4b7myfwkxjpt6kek5',
            'client_id' => '2f27ac10-a792-44bc-88ab-c7b074388057',
            'date' => '2026-01-01',
            'created_at' => '2026-01-01T12:00:00+00:00',
            'updated_at' => '2026-01-01T12:00:00+00:00',
        ])->afterMaking(static function (SharedDebt $debt): void {
            $creditor = User::factory()->documentation()->make();
            $debtor = User::factory()->documentation()->make([
                'id' => $debt->debtor_id,
                'name' => 'John Doe',
                'username' => 'john_doe',
                'email' => 'john@example.com',
            ]);

            $debt->setRelation('creator', $creditor);
            $debt->setRelation('creditor', $creditor);
            $debt->setRelation('debtor', $debtor);
            $debt->setRelation('payments', new Collection());
        });
    }
}
