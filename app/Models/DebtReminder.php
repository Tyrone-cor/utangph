<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Override;

/**
 * @property string $id
 * @property string $sender_id
 * @property string $recipient_id
 * @property string $debt_id
 * @property string $client_id
 * @property string $request_hash
 * @property string $message
 * @property string $timezone
 * @property string $status
 * @property string|null $notification_id
 * @property string|null $cancel_reason
 * @property Carbon $scheduled_at
 * @property Carbon $available_at
 * @property Carbon|null $sent_at
 * @property Carbon $created_at
 * @property int $revision
 */
final class DebtReminder extends Model
{
    use HasUlids;

    /** @var list<string> */
    #[Override]
    protected $fillable = ['sender_id', 'recipient_id', 'debt_id', 'client_id', 'request_hash', 'message', 'timezone', 'status', 'scheduled_at', 'available_at', 'sent_at', 'notification_id', 'cancel_reason', 'revision'];

    /** @var array<string, mixed> */
    #[Override]
    protected $attributes = ['status' => 'scheduled', 'revision' => 1];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['message' => 'encrypted', 'scheduled_at' => 'datetime', 'available_at' => 'datetime', 'sent_at' => 'datetime', 'revision' => 'integer'];
    }
}
