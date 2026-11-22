<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\DebtReminder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Override;

final class DebtReminderResource extends JsonResource
{
    /** @return array<string, mixed> */
    #[Override]
    public function toArray(Request $request): array
    {
        /** @var DebtReminder $reminder */
        $reminder = $this->resource;
        return [
            'id' => $reminder->id, 'sender_id' => $reminder->sender_id, 'recipient_id' => $reminder->recipient_id,
            'debt_id' => $reminder->debt_id, 'client_id' => $reminder->client_id, 'message' => $reminder->message,
            'timezone' => $reminder->timezone, 'scheduled_at' => $reminder->scheduled_at->toAtomString(),
            'available_at' => $reminder->available_at->toAtomString(), 'status' => $reminder->status,
            'sent_at' => $reminder->sent_at?->toAtomString(), 'notification_id' => $reminder->notification_id,
            'cancel_reason' => $reminder->cancel_reason, 'revision' => $reminder->revision, 'created_at' => $reminder->created_at->toAtomString(),
        ];
    }
}
