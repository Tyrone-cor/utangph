<?php

declare(strict_types=1);

namespace App\Http\Requests\Notifications;

use Illuminate\Foundation\Http\FormRequest;

final class ListAccountNotificationsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return null !== $this->user();
    }
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['per_page' => ['sometimes', 'integer', 'min:1', 'max:100'], 'cursor' => ['sometimes', 'nullable', 'string', 'max:500']];
    }

    /** @return array<string, array<string, mixed>> */
    public function queryParameters(): array
    {
        return ['per_page' => ['description' => 'Maximum records in a page.', 'example' => 25], 'cursor' => ['description' => 'Opaque cursor from the next Link header.', 'example' => null]];
    }

}
