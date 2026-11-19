<?php

declare(strict_types=1);

namespace App\Http\Requests\Account;

use App\Models\User;
use App\Rules\ProfilePhoto;
use Closure;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;

final class UpdateAccountProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return null !== $this->user();
    }
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['username' => ['required', 'string', 'min:3', 'max:30', 'regex:/\\A[a-z0-9][a-z0-9_]*\\z/'], 'display_name' => ['required', 'string', 'max:80'], 'avatar' => ['bail', 'present', 'nullable', 'string', 'max:' . ProfilePhoto::MAX_DATA_URL_LENGTH, new ProfilePhoto()]];
    }

    /** @return list<Closure(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $name = $this->string('username')->value();
            if (User::query()->where('username', $name)->where('id', '!=', $this->user()?->getAuthIdentifier())->exists()) {
                $validator->errors()->add('username', __('api.sharing.username_taken'));
            }
        }];
    }
}
