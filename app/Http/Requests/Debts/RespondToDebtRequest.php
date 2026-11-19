<?php

declare(strict_types=1);

namespace App\Http\Requests\Debts;

use Illuminate\Foundation\Http\FormRequest;

final class RespondToDebtRequest extends FormRequest
{
    public function authorize(): bool
    {
        return null !== $this->user();
    }
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['action' => ['required', 'in:accept,reject,cancel']];
    }


}
