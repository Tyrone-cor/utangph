<?php

declare(strict_types=1);

namespace App\Notifications;

use Illuminate\Auth\Notifications\ResetPassword as BaseResetPassword;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Auth\CanResetPassword;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Support\Uri;
use Override;

/**
 * Laravel's password reset email, sent from the queue so a slow mail server never slows a request,
 * and so the time to answer does not depend on whether the account exists.
 */
final class ResetPassword extends BaseResetPassword implements ShouldQueue
{
    use Queueable;

    #[Override]
    protected function resetUrl(mixed $notifiable): string
    {
        $frontendUrl = config()->string('frontend.password_reset_url');

        if ('' === $frontendUrl || ! $notifiable instanceof CanResetPassword) {
            return parent::resetUrl($notifiable);
        }

        return Uri::of($frontendUrl)->withQuery([
            'token' => $this->token,
            'email' => $notifiable->getEmailForPasswordReset(),
        ])->value();
    }
}
