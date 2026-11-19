<?php

declare(strict_types=1);

namespace App\Http\Payloads\V1;

use App\Http\Payloads\RouteParameter;
use App\Http\Requests\Debts\SendDebtReminderRequest;
use Illuminate\Support\Arr;

final readonly class SendDebtReminderPayload
{
    public function __construct(public string $debt, public ?string $message, public ?string $clientId, public ?string $recipientId) {}
    public static function fromRequest(SendDebtReminderRequest $request): self
    {
        /** @var array<string, mixed> $data */
        $data = $request->validated();
        return new self(RouteParameter::string($request, 'debt'), isset($data['message']) ? Arr::string($data, 'message') : null, isset($data['client_id']) ? Arr::string($data, 'client_id') : null, isset($data['recipient_id']) ? Arr::string($data, 'recipient_id') : null);
    }
}
