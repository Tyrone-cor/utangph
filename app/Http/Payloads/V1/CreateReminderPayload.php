<?php

declare(strict_types=1);

namespace App\Http\Payloads\V1;

use App\Http\Requests\Reminders\CreateReminderRequest;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;

final readonly class CreateReminderPayload
{
    public function __construct(public string $debt, public string $recipient, public string $clientId, public string $message, public string $timezone, public ?Carbon $scheduledAt) {}
    public static function fromRequest(CreateReminderRequest $request): self
    {
        /** @var array<string, mixed> $data */
        $data = $request->validated();
        return new self(Arr::string($data, 'debt_id'), Arr::string($data, 'recipient_id'), Arr::string($data, 'client_id'), Arr::string($data, 'message'), Arr::string($data, 'timezone'), 'later' === Arr::string($data, 'delivery') ? Carbon::parse(Arr::string($data, 'scheduled_at'))->utc()->startOfSecond() : null);
    }
}
