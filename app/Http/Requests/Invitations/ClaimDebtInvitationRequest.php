<?php

declare(strict_types=1);

namespace App\Http\Requests\Invitations;

use Illuminate\Foundation\Http\FormRequest;

final class ClaimDebtInvitationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return null !== $this->user();
    }
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [];
    }


}
