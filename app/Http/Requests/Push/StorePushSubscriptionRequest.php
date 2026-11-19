<?php

declare(strict_types=1);

namespace App\Http\Requests\Push;

use Illuminate\Foundation\Http\FormRequest;

final class StorePushSubscriptionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return null !== $this->user();
    }
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['kind' => ['required', 'in:web,expo'], 'credentials' => ['required', 'array:endpoint,keys,token'], 'credentials.endpoint' => ['required_if:kind,web', 'string', 'max:2000'], 'credentials.keys' => ['required_if:kind,web', 'array:p256dh,auth'], 'credentials.keys.p256dh' => ['required_if:kind,web', 'string', 'max:200'], 'credentials.keys.auth' => ['required_if:kind,web', 'string', 'max:100'], 'credentials.token' => ['required_if:kind,expo', 'string', 'max:300']];
    }


}
