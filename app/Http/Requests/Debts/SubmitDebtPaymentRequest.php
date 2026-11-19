<?php

declare(strict_types=1);

namespace App\Http\Requests\Debts;

use App\Support\WorkspaceValidation;
use Closure;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;

final class SubmitDebtPaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return null !== $this->user();
    }
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['client_id' => ['required', 'uuid'], 'amount' => ['required', 'integer:strict', 'min:1', 'max:100000000000'], 'method' => ['required', 'in:GCash,Maya,Bank Transfer,Bank transfer,Cash,Other'], 'date' => ['required', 'date_format:Y-m-d'], 'reference' => ['sometimes', 'nullable', 'string', 'max:100'], 'attachment' => ['sometimes', 'nullable', 'array:name,data'], 'attachment.name' => ['required_with:attachment', 'string', 'max:160'], 'attachment.data' => ['required_with:attachment', 'string', 'max:850000']];
    }

    /** @return list<Closure(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $attachment = $this->input('attachment');
            if (null !== $attachment && ! WorkspaceValidation::attachment($attachment)) {
                $validator->errors()->add('attachment', __('api.sharing.invalid_attachment'));
            }
        }];
    }
}
