<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\SharedDebtFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Override;

/**
 * @property string $id
 * @property string $creator_id
 * @property string $creditor_id
 * @property string $debtor_id
 * @property string $client_id
 * @property string|null $source_record_id
 * @property string|null $source_signature
 * @property string|null $active_source_key
 * @property Carbon|null $source_linked_at
 * @property string $description
 * @property int $amount
 * @property string $status
 * @property Carbon $date
 * @property Carbon|null $due_date
 * @property Carbon|null $acknowledged_at
 * @property Carbon $created_at
 * @property Carbon $updated_at
 * @property User $creator
 * @property User $creditor
 * @property User $debtor
 * @property Collection<int, SharedPayment> $payments
 */
final class SharedDebt extends Model
{
    /** @use HasFactory<SharedDebtFactory> */
    use HasFactory;
    use HasUlids;

    /** @var list<string> */
    #[Override]
    protected $fillable = ['creator_id', 'creditor_id', 'debtor_id', 'client_id', 'source_record_id', 'source_signature', 'active_source_key', 'source_linked_at', 'description', 'amount', 'status', 'date', 'due_date', 'acknowledged_at'];

    /** @var array<string, mixed> */
    #[Override]
    protected $attributes = ['status' => 'pending'];

    /** @return Builder<self> */
    public static function forUser(User $user): Builder
    {
        return self::query()->where(fn(Builder $query) => $query->where('creditor_id', $user->id)->orWhere('debtor_id', $user->id));
    }

    /** @return BelongsTo<User, $this> */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creator_id');
    }
    /** @return BelongsTo<User, $this> */
    public function creditor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creditor_id');
    }
    /** @return BelongsTo<User, $this> */
    public function debtor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'debtor_id');
    }
    /** @return HasMany<SharedPayment, $this> */
    public function payments(): HasMany
    {
        return $this->hasMany(SharedPayment::class, 'debt_id')->orderBy('id');
    }

    public function outstanding(): int
    {
        if ('acknowledged' !== $this->status) {
            return 0;
        }
        return $this->amount - $this->paymentTotal('confirmed');
    }

    public function paymentTotal(string $status): int
    {
        $total = 0;
        foreach ($this->payments as $payment) {
            if ($status === $payment->status) {
                $total += $payment->amount;
            }
        }
        return $total;
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['description' => 'encrypted', 'amount' => 'integer', 'date' => 'date', 'due_date' => 'date', 'acknowledged_at' => 'datetime', 'source_linked_at' => 'datetime'];
    }
}
