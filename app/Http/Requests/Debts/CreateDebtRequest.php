<?php

declare(strict_types=1);

namespace App\Http\Requests\Debts;

use Illuminate\Foundation\Http\FormRequest;

final class CreateDebtRequest extends FormRequest
{
    public function authorize(): bool
    {
        return null !== $this->user();
    }
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['client_id' => ['required', 'uuid'], 'counterparty_id' => ['required', 'ulid'], 'source_record_id' => ['sometimes', 'nullable', 'string', 'max:100'], 'description' => ['required', 'string', 'max:500'], 'amount' => ['required', 'integer:strict', 'min:1', 'max:100000000000'], 'direction' => ['required', 'in:lent,borrowed'], 'date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'], 'due_date' => ['sometimes', 'nullable', 'date_format:Y-m-d', 'after_or_equal:date']];
    }


}
