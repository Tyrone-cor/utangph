<?php

declare(strict_types=1);

namespace App\Http\Requests\Invitations;

use Illuminate\Foundation\Http\FormRequest;

final class ManageDebtInvitationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return null !== $this->user();
    }
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['source_record_id' => ['required', 'string', 'max:100'], 'action' => ['required', 'in:create,revoke'], 'email' => ['required_if:action,create', 'nullable', 'email', 'max:255']];
    }


}
