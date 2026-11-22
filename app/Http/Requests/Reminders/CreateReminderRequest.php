<?php

declare(strict_types=1);

namespace App\Http\Requests\Reminders;

use Illuminate\Foundation\Http\FormRequest;

final class CreateReminderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return null !== $this->user();
    }
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'debt_id' => ['required', 'ulid'], 'recipient_id' => ['required', 'ulid'],
            'client_id' => ['required', 'uuid'], 'message' => ['required', 'string', 'max:2000'],
            'delivery' => ['required', 'in:now,later'], 'timezone' => ['required', 'timezone:all', 'max:64'],
            'scheduled_at' => ['required_if:delivery,later', 'nullable', 'date', 'regex:/T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:\\d{2})$/'],
        ];
    }
}
