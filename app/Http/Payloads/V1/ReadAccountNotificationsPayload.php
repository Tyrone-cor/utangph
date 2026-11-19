<?php

declare(strict_types=1);

namespace App\Http\Payloads\V1;

use App\Http\Requests\Notifications\ReadAccountNotificationsRequest;

final readonly class ReadAccountNotificationsPayload
{
    /** @param array<string, mixed> $data */
    public function __construct(public array $data) {}
    public static function fromRequest(ReadAccountNotificationsRequest $request): self
    {
        /** @var array<string, mixed> $data */
        $data = $request->validated();
        return new self($data);
    }
}
