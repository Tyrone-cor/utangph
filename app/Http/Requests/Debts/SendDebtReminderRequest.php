<?php

declare(strict_types=1);

namespace App\Http\Requests\Debts;

use Illuminate\Foundation\Http\FormRequest;

final class SendDebtReminderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return null !== $this->user();
    }
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['message' => ['sometimes', 'required', 'string', 'max:2000'], 'client_id' => ['sometimes', 'uuid'], 'recipient_id' => ['sometimes', 'ulid']];
    }


}
