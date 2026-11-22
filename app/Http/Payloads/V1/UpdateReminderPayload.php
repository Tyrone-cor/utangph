<?php

declare(strict_types=1);

namespace App\Http\Payloads\V1;

use App\Http\Payloads\RouteParameter;
use App\Http\Requests\Reminders\UpdateReminderRequest;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;

final readonly class UpdateReminderPayload
{
    public function __construct(public string $reminder, public string $action, public int $revision, public ?string $message, public ?string $timezone, public ?Carbon $scheduledAt) {}
    public static function fromRequest(UpdateReminderRequest $request): self
    {
        /** @var array<string, mixed> $data */
        $data = $request->validated();
        return new self(RouteParameter::string($request, 'reminder'), Arr::string($data, 'action'), $request->integer('revision'), isset($data['message']) ? Arr::string($data, 'message') : null, isset($data['timezone']) ? Arr::string($data, 'timezone') : null, isset($data['scheduled_at']) ? Carbon::parse(Arr::string($data, 'scheduled_at'))->utc()->startOfSecond() : null);
    }
}
