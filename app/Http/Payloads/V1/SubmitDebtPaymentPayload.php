<?php

declare(strict_types=1);

namespace App\Http\Payloads\V1;

use App\Http\Payloads\RouteParameter;
use App\Http\Requests\Debts\SubmitDebtPaymentRequest;

final readonly class SubmitDebtPaymentPayload
{
    /** @param array<string, mixed> $data */
    public function __construct(public array $data, public string $debt) {}
    public static function fromRequest(SubmitDebtPaymentRequest $request): self
    {
        /** @var array<string, mixed> $data */
        $data = $request->validated();
        return new self($data, RouteParameter::string($request, 'debt'));
    }
}
