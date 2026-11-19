<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Override;

/**
 * @property string $id
 * @property string $user_id
 * @property string $kind
 * @property string $token_hash
 * @property array<string, mixed> $credentials
 * @property bool $enabled
 * @property Carbon|null $disabled_at
 */
final class PushSubscription extends Model
{
    use HasUlids;
    /** @var list<string> */
    #[Override]
    protected $fillable = ['user_id', 'kind', 'token_hash', 'credentials', 'enabled', 'disabled_at'];
    /** @var array<string, mixed> */
    #[Override]
    protected $attributes = ['enabled' => true];
    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['credentials' => 'encrypted:array', 'enabled' => 'boolean', 'disabled_at' => 'datetime'];
    }
}
