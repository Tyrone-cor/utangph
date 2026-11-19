<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\AccountNotificationFactory;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Override;

/**
 * @property string $id
 * @property string $recipient_id
 * @property string $sender_id
 * @property string $debt_id
 * @property string $kind
 * @property string $dedupe_key
 * @property array<string, mixed> $payload
 * @property Carbon|null $read_at
 * @property Carbon $created_at
 */
final class AccountNotification extends Model
{
    /** @use HasFactory<AccountNotificationFactory> */
    use HasFactory;
    use HasUlids;
    /** @var list<string> */
    #[Override]
    protected $fillable = ['recipient_id', 'sender_id', 'debt_id', 'kind', 'dedupe_key', 'payload', 'read_at'];
    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['payload' => 'encrypted:array', 'read_at' => 'datetime'];
    }
}
