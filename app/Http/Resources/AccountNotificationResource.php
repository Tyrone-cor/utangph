<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\AccountNotification;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Arr;

final class AccountNotificationResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var AccountNotification $notice */
        $notice = $this->resource;
        return [
            'id' => $notice->id, 'debt_id' => $notice->debt_id, 'sender_id' => $notice->sender_id, 'kind' => $notice->kind,
            'title' => Arr::string($notice->payload, 'title'), 'message' => Arr::string($notice->payload, 'message'),
            'sender_name' => Arr::string($notice->payload, 'sender_name'), 'outstanding' => Arr::integer($notice->payload, 'outstanding'),
            'description' => Arr::string($notice->payload, 'description'), 'url' => Arr::string($notice->payload, 'url'),
            'read_at' => $notice->read_at?->toAtomString(), 'created_at' => $notice->created_at->toAtomString(),
        ];
    }
}
