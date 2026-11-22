<?php

declare(strict_types=1);

namespace App\Http\Requests\Auth;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;

final class ChangePinRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() instanceof User;
    }
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'current_pin' => ['required', 'string', 'regex:/\A[0-9]{6}\z/'],
            'pin' => ['required', 'string', 'regex:/\A[0-9]{6}\z/', 'confirmed'],
            'pin_confirmation' => ['required', 'string', 'regex:/\A[0-9]{6}\z/'],
        ];
    }
}
