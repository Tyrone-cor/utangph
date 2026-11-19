<?php

declare(strict_types=1);

namespace App\Rules;

use Closure;
use finfo;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Translation\PotentiallyTranslatedString;

final class ProfilePhoto implements ValidationRule
{
    public const int MAX_BYTES = 5 * 1024 * 1024;

    public const int MAX_DATA_URL_LENGTH = 6_990_531;

    /**
     * Run the validation rule.
     *
     * @param  Closure(string, ?string=): PotentiallyTranslatedString  $fail
     */
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if ( ! is_string($value) || mb_strlen($value) > self::MAX_DATA_URL_LENGTH
            || 1 !== preg_match('/\Adata:(image\/(?:jpeg|png|webp));base64,/', $value, $match)) {
            $fail(__('api.sharing.invalid_profile_photo'));
            return;
        }

        $bytes = base64_decode(mb_substr($value, mb_strlen($match[0])), true);
        if (false === $bytes || mb_strlen($bytes, '8bit') > self::MAX_BYTES
            || new finfo(FILEINFO_MIME_TYPE)->buffer($bytes) !== $match[1]) {
            $fail(__('api.sharing.invalid_profile_photo'));
            return;
        }

        $image = @getimagesizefromstring($bytes);
        if (false === $image || $image['mime'] !== $match[1]) {
            $fail(__('api.sharing.invalid_profile_photo'));
        }
    }
}
