<?php

declare(strict_types=1);

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

final class WorkspaceResource extends JsonResource
{
    /** @return array{revision: int, state: array<string, mixed>|null, sharing_available: bool} */
    public function toArray(Request $request): array
    {
        /** @var array{revision: int, state: array<string, mixed>|null} $workspace */
        $workspace = $this->resource;
        return ['revision' => $workspace['revision'], 'state' => $workspace['state'], 'sharing_available' => true];
    }
}
