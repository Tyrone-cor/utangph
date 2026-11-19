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
 * @property string $debt_id
 * @property string $submitted_by
 * @property string|null $reviewed_by
 * @property string $client_id
 * @property int $amount
 * @property string $method
 * @property Carbon $date
 * @property string $status
 * @property string|null $reference
 * @property string|null $reference_hash
 * @property array{name: string, data: string}|null $attachment
 * @property Carbon|null $reviewed_at
 * @property SharedDebt $debt
 */
final class SharedPayment extends Model
{
    use HasUlids;

    /** @var list<string> */
    #[Override]
    protected $fillable = ['debt_id', 'submitted_by', 'reviewed_by', 'client_id', 'amount', 'method', 'date', 'status', 'reference', 'reference_hash', 'attachment', 'reviewed_at'];

    /** @var array<string, mixed> */
    #[Override]
    protected $attributes = ['status' => 'submitted'];

    /** @return BelongsTo<SharedDebt, $this> */
    public function debt(): BelongsTo
    {
        return $this->belongsTo(SharedDebt::class, 'debt_id');
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['amount' => 'integer', 'date' => 'date', 'reference' => 'encrypted', 'attachment' => 'encrypted:array', 'reviewed_at' => 'datetime'];
    }
}
