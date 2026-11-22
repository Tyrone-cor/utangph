<?php

declare(strict_types=1);

namespace App\Http\Requests\Reminders;

use Illuminate\Foundation\Http\FormRequest;

final class UpdateReminderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return null !== $this->user();
    }
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'action' => ['required', 'in:update,send,cancel'], 'revision' => ['required', 'integer', 'min:1'],
            'message' => ['required_if:action,update', 'string', 'max:2000'],
            'timezone' => ['required_if:action,update', 'timezone:all', 'max:64'],
            'scheduled_at' => ['required_if:action,update', 'date', 'regex:/T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:\\d{2})$/'],
        ];
    }
}
