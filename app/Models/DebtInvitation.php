<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Override;

/**
 * @property string $id
 * @property string $creator_id
 * @property string $source_record_id
 * @property string $recipient_email
 * @property string $token_hash
 * @property Carbon $expires_at
 * @property Carbon|null $revoked_at
 * @property string|null $claimed_by
 * @property string|null $debt_id
 * @property User $creator
 */
final class DebtInvitation extends Model
{
    use HasUlids;
    /** @var list<string> */
    #[Override]
    protected $fillable = ['creator_id', 'source_record_id', 'recipient_email', 'token_hash', 'expires_at', 'revoked_at', 'claimed_by', 'debt_id'];
    /** @return BelongsTo<User, $this> */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creator_id');
    }
    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['recipient_email' => 'encrypted', 'expires_at' => 'datetime', 'revoked_at' => 'datetime'];
    }
}
