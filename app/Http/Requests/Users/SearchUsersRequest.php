<?php

declare(strict_types=1);

namespace App\Http\Requests\Users;

use Illuminate\Foundation\Http\FormRequest;

final class SearchUsersRequest extends FormRequest
{
    public function authorize(): bool
    {
        return null !== $this->user();
    }
    /** @return array<string, mixed> */
    public function rules(): array
    {
        $query = $this->input('q');
        $minimum = is_string($query) && str_starts_with($query, '@') ? 4 : 3;
        return ['q' => ['required', 'string', 'min:' . $minimum, 'max:255'], 'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'], 'cursor' => ['sometimes', 'nullable', 'string', 'max:500']];
    }

    /** @return array<string, array<string, mixed>> */
    public function queryParameters(): array
    {
        return ['q' => ['description' => 'Public display name or username prefix (at least three characters, excluding an optional leading @), or exact verified email. Leading @ searches usernames only.', 'example' => 'juan'], 'per_page' => ['description' => 'Maximum records in a page, capped at ten.', 'example' => 10], 'cursor' => ['description' => 'Opaque cursor from the next Link header.', 'example' => null]];
    }

    protected function prepareForValidation(): void
    {
        $query = $this->input('q');
        if (is_string($query)) {
            $this->merge(['q' => mb_trim($query)]);
        }
    }
}
