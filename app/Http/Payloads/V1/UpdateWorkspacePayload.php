<?php

declare(strict_types=1);

namespace App\Http\Payloads\V1;

use App\Http\Requests\Workspace\UpdateWorkspaceRequest;
use Illuminate\Support\Arr;

final readonly class UpdateWorkspacePayload
{
    /** @param array<string, mixed> $state */
    public function __construct(public int $revision, public array $state) {}

    public static function fromRequest(UpdateWorkspaceRequest $request): self
    {
        /** @var array<string, mixed> $state */
        $state = Arr::array($request->validated(), 'state');
        return new self($request->integer('revision'), $state);
    }
}
