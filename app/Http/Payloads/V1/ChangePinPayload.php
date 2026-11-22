<?php

declare(strict_types=1);

namespace App\Http\Payloads\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Arr;
use SensitiveParameter;

final readonly class ChangePinPayload
{
    public function __construct(#[SensitiveParameter] public string $currentPin, #[SensitiveParameter] public string $pin) {}
    public static function fromRequest(FormRequest $request): self
    {
        return new self(Arr::string($request->validated(), 'current_pin'), Arr::string($request->validated(), 'pin'));
    }
}
