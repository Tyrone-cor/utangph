<?php

declare(strict_types=1);

namespace App\Http\Payloads\V1;

use App\Http\Requests\Push\ShowPushConfigurationRequest;

final readonly class ShowPushConfigurationPayload
{
    /** @param array<string, mixed> $data */
    public function __construct(public array $data) {}
    public static function fromRequest(ShowPushConfigurationRequest $request): self
    {
        /** @var array<string, mixed> $data */
        $data = $request->validated();
        return new self($data);
    }
}
