<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\SharedDebt;
use App\Models\SharedPayment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

final class SharedDebtResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var SharedDebt $debt */
        $debt = $this->resource;
        $creator = $request->user()?->getAuthIdentifier() === $debt->creator_id;
        return [
            'id' => $debt->id, 'creator_id' => $debt->creator_id,
            'creditor' => AccountResource::make($debt->creditor), 'debtor' => AccountResource::make($debt->debtor),
            'description' => $debt->description, 'amount' => $debt->amount, 'outstanding' => $debt->outstanding(),
            'status' => $debt->status, 'date' => $debt->date->toDateString(), 'due_date' => $debt->due_date?->toDateString(),
            'acknowledged_at' => $debt->acknowledged_at?->toAtomString(),
            'source_record_id' => $creator ? $debt->source_record_id : null,
            'source_linked_at' => $creator ? $debt->source_linked_at?->toAtomString() : null,
            'payments' => $debt->payments->map(static fn(SharedPayment $payment): array => [
                'id' => $payment->id, 'amount' => $payment->amount, 'method' => $payment->method,
                'date' => $payment->date->toDateString(), 'status' => $payment->status, 'reference' => $payment->reference,
                'attachment' => $payment->attachment, 'submitted_by' => $payment->submitted_by,
                'reviewed_by' => $payment->reviewed_by, 'reviewed_at' => $payment->reviewed_at?->toAtomString(),
            ])->all(),
            'created_at' => $debt->created_at->toAtomString(), 'updated_at' => $debt->updated_at->toAtomString(),
        ];
    }
}
