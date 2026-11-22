<?php

declare(strict_types=1);

namespace App\Http\Payloads\V1;

use App\Http\Requests\Reminders\ListRemindersRequest;

final readonly class ListRemindersPayload
{
    public function __construct(public int $perPage) {}
    public static function fromRequest(ListRemindersRequest $request): self
    {
        return new self($request->integer('per_page', 25));
    }
}
