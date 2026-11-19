<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\AccountNotification;
use App\Models\SharedDebt;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AccountNotification>
 */
final class AccountNotificationFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'recipient_id' => User::factory(),
            'sender_id' => User::factory(),
            'debt_id' => SharedDebt::factory(),
            'kind' => 'proposed',
            'dedupe_key' => hash('sha256', fake()->uuid()),
            'payload' => ['title' => 'Debt proposal', 'message' => 'Review this debt.', 'sender_name' => 'Juan', 'outstanding' => 50000, 'description' => 'Dinner', 'url' => '/utang'],
        ];
    }
}
