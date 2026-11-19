<?php

declare(strict_types=1);

namespace App\Support;

use App\Http\Resources\AccountResource;
use App\Models\DebtInvitation;
use App\Models\SharedDebt;
use App\Models\User;
use Illuminate\Contracts\Database\Query\Builder;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final readonly class DebtInvitations
{
    public function __construct(private SourceDebts $sources, private SharedDebts $debts) {}

    /** @return array<string, mixed> */
    public function manage(User $actor, string $sourceId, string $action, ?string $email): array
    {
        return DB::transaction(function () use ($actor, $sourceId, $action, $email): array {
            $email = null === $email ? null : mb_strtolower(mb_trim($email));
            $this->sources->lock($actor);
            $source = $this->sources->find($actor, $sourceId);
            $active = DebtInvitation::query()->where('creator_id', $actor->id)->where('source_record_id', $sourceId)->whereNull('claimed_by')->whereNull('revoked_at')->where('expires_at', '>', now());
            if ('revoke' === $action) {
                $active->update(['revoked_at' => now()]);
                SecurityAudit::log('debt.invitation.revoked', ['user_id' => $actor->id, 'source_record_id' => $sourceId]);
                return ['status' => 'revoked', 'url' => null, 'expires_at' => null];
            }
            abort_if($active->exists() || SharedDebt::query()->where('creator_id', $actor->id)->where('source_record_id', $sourceId)->where(fn(Builder $q) => $q->where('status', 'pending')->orWhereNotNull('source_linked_at'))->exists(), 409, __('api.sharing.already_linked'));
            $this->sources->outstanding($source);
            abort_if(null === $email || mb_strtolower($actor->email) === $email, 422, __('api.sharing.self_link'));
            $token = bin2hex(random_bytes(32));
            $invitation = DebtInvitation::query()->create([
                'creator_id' => $actor->id, 'source_record_id' => $sourceId, 'recipient_email' => $email,
                'token_hash' => hash('sha256', $token), 'expires_at' => now()->addDays(config()->integer('sharing.invitation_days')),
            ]);
            SecurityAudit::log('debt.invitation.created', ['user_id' => $actor->id, 'invitation_id' => $invitation->id, 'recipient_hash' => SecurityAudit::hashEmail($email)]);
            return ['status' => 'pending', 'url' => mb_rtrim(config()->string('sharing.frontend_url'), '/') . '/invitations/' . $token, 'expires_at' => $invitation->expires_at->toAtomString()];
        });
    }

    public function authorized(User $actor, string $token): DebtInvitation
    {
        $invitation = DebtInvitation::query()->with('creator')->where('token_hash', hash('sha256', $token))->firstOrFail();
        abort_unless($actor->hasVerifiedEmail() && hash_equals(mb_strtolower($invitation->recipient_email), mb_strtolower($actor->email)) && $actor->id !== $invitation->creator_id, 403, __('api.sharing.invitation_recipient'));
        abort_if(null !== $invitation->revoked_at || $invitation->expires_at->isPast(), 410, __('api.sharing.invitation_expired'));
        abort_if(null !== $invitation->claimed_by && $invitation->claimed_by !== $actor->id, 403, __('api.sharing.invitation_recipient'));
        return $invitation;
    }

    /** @return array<string, mixed> */
    public function preview(User $actor, string $token): array
    {
        $invitation = $this->authorized($actor, $token);
        if (null !== $invitation->debt_id) {
            $debt = $this->debts->visible($actor, $invitation->debt_id);
            return ['id' => $invitation->id, 'sender' => AccountResource::make($invitation->creator), 'description' => $debt->description, 'amount' => $debt->amount, 'direction' => $actor->id === $debt->debtor_id ? 'borrowed' : 'lent', 'date' => $debt->date->toDateString(), 'due_date' => $debt->due_date?->toDateString(), 'expires_at' => $invitation->expires_at->toAtomString(), 'debt_id' => $debt->id];
        }
        $source = $this->sources->find($invitation->creator, $invitation->source_record_id);
        return ['id' => $invitation->id, 'sender' => AccountResource::make($invitation->creator), 'description' => Arr::string($source, 'description'), 'amount' => $this->sources->outstanding($source), 'direction' => 'lent' === Arr::string($source, 'direction') ? 'borrowed' : 'lent', 'date' => Arr::string($source, 'date'), 'due_date' => $source['due_date'] ?? null, 'expires_at' => $invitation->expires_at->toAtomString(), 'debt_id' => null];
    }

    public function claim(User $actor, string $token): SharedDebt
    {
        $candidate = $this->authorized($actor, $token);
        return DB::transaction(function () use ($actor, $token, $candidate): SharedDebt {
            $this->sources->lock($candidate->creator);
            $invitation = DebtInvitation::query()->lockForUpdate()->findOrFail($candidate->id);
            $this->authorized($actor, $token);
            if (null !== $invitation->debt_id) {
                return $this->debts->visible($actor, $invitation->debt_id);
            }
            $source = $this->sources->find($candidate->creator, $invitation->source_record_id);
            $debt = $this->debts->create($candidate->creator, [
                'client_id' => (string) Str::uuid(), 'counterparty_id' => $actor->id, 'source_record_id' => $invitation->source_record_id,
                'description' => Arr::string($source, 'description'), 'amount' => $this->sources->outstanding($source),
                'direction' => Arr::string($source, 'direction'), 'date' => Arr::string($source, 'date'),
            ], false);
            $debt = $this->debts->respond($actor, $debt, 'accept');
            $invitation->update(['claimed_by' => $actor->id, 'debt_id' => $debt->id]);
            SecurityAudit::log('debt.invitation.claimed', ['user_id' => $actor->id, 'invitation_id' => $invitation->id, 'debt_id' => $debt->id]);
            return $debt;
        });
    }
}
