<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Account\UpdateAccountProfileController;
use App\Http\Controllers\Api\V1\Auth\ChangePinController;
use App\Http\Controllers\Api\V1\Auth\CreateTokenController;
use App\Http\Controllers\Api\V1\Auth\DeleteAllTokensController;
use App\Http\Controllers\Api\V1\Auth\DeleteTokenController;
use App\Http\Controllers\Api\V1\Auth\ForgotPasswordController;
use App\Http\Controllers\Api\V1\Auth\ListTokensController;
use App\Http\Controllers\Api\V1\Auth\LockPinController;
use App\Http\Controllers\Api\V1\Auth\LoginController;
use App\Http\Controllers\Api\V1\Auth\LogoutController;
use App\Http\Controllers\Api\V1\Auth\MeController;
use App\Http\Controllers\Api\V1\Auth\RegisterController;
use App\Http\Controllers\Api\V1\Auth\ResetPasswordController;
use App\Http\Controllers\Api\V1\Auth\SendEmailVerificationNotificationController;
use App\Http\Controllers\Api\V1\Auth\SetupPinController;
use App\Http\Controllers\Api\V1\Auth\ShowResetPasswordTokenController;
use App\Http\Controllers\Api\V1\Auth\VerifyEmailController;
use App\Http\Controllers\Api\V1\Auth\VerifyPinController;
use App\Http\Controllers\Api\V1\Debts\CreateDebtController;
use App\Http\Controllers\Api\V1\Debts\ListDebtsController;
use App\Http\Controllers\Api\V1\Debts\RespondToDebtController;
use App\Http\Controllers\Api\V1\Debts\ReviewDebtPaymentController;
use App\Http\Controllers\Api\V1\Debts\SendDebtReminderController;
use App\Http\Controllers\Api\V1\Debts\ShowDebtController;
use App\Http\Controllers\Api\V1\Debts\SubmitDebtPaymentController;
use App\Http\Controllers\Api\V1\Invitations\ClaimDebtInvitationController;
use App\Http\Controllers\Api\V1\Invitations\ManageDebtInvitationController;
use App\Http\Controllers\Api\V1\Invitations\ShowDebtInvitationController;
use App\Http\Controllers\Api\V1\Notifications\ListAccountNotificationsController;
use App\Http\Controllers\Api\V1\Notifications\ReadAccountNotificationsController;
use App\Http\Controllers\Api\V1\Push\DeletePushSubscriptionController;
use App\Http\Controllers\Api\V1\Push\ShowPushConfigurationController;
use App\Http\Controllers\Api\V1\Push\StorePushSubscriptionController;
use App\Http\Controllers\Api\V1\Reminders\CreateReminderController;
use App\Http\Controllers\Api\V1\Reminders\ListRemindersController;
use App\Http\Controllers\Api\V1\Reminders\UpdateReminderController;
use App\Http\Controllers\Api\V1\Users\SearchUsersController;
use App\Http\Controllers\Api\V1\Webhooks\CreateWebhookController;
use App\Http\Controllers\Api\V1\Webhooks\DeleteWebhookController;
use App\Http\Controllers\Api\V1\Webhooks\GrantWebhookConsentController;
use App\Http\Controllers\Api\V1\Webhooks\ListWebhookDeliveriesController;
use App\Http\Controllers\Api\V1\Webhooks\ListWebhooksController;
use App\Http\Controllers\Api\V1\Webhooks\OpenWebhookConsentLinkController;
use App\Http\Controllers\Api\V1\Webhooks\PingWebhookController;
use App\Http\Controllers\Api\V1\Webhooks\RedeliverWebhookController;
use App\Http\Controllers\Api\V1\Webhooks\RotateWebhookSecretController;
use App\Http\Controllers\Api\V1\Webhooks\ShowWebhookController;
use App\Http\Controllers\Api\V1\Webhooks\UpdateWebhookController;
use App\Http\Controllers\Api\V1\Webhooks\ValidateWebhookController;
use App\Http\Controllers\Api\V1\Workspace\ShowWorkspaceController;
use App\Http\Controllers\Api\V1\Workspace\UpdateWorkspaceController;
use Illuminate\Support\Facades\Route;

Route::post('/auth/register', RegisterController::class)
    ->middleware(['idempotent', 'throttle:auth-register'])
    ->name('v1.auth.register');
Route::post('/auth/login', LoginController::class)
    ->middleware('throttle:auth-login')
    ->name('v1.auth.login');
Route::post('/auth/password/forgot', ForgotPasswordController::class)
    ->middleware(['idempotent', 'throttle:auth-password'])
    ->name('v1.auth.password.forgot');
Route::post('/auth/password/reset', ResetPasswordController::class)
    ->middleware('throttle:auth-password')
    ->name('v1.auth.password.reset');
Route::get('/auth/password/reset/{token}', ShowResetPasswordTokenController::class)
    ->name('password.reset');
Route::get('/auth/email/verify/{id}/{hash}', VerifyEmailController::class)
    ->whereUlid('id')
    ->where('hash', '[0-9a-f]{40}')
    ->middleware(['signed', 'throttle:6,1'])
    ->name('verification.verify');

// The URL is the credential: it is signed, expires, and is sent only to the endpoint asked.
// The CloudEvents webhook spec asks for both methods; each is its own documented operation.
Route::get('/webhooks/{webhook}/consent', OpenWebhookConsentLinkController::class)
    ->whereUlid('webhook')
    ->middleware('throttle:6,1')
    ->name('v1.webhooks.consent');
Route::post('/webhooks/{webhook}/consent', GrantWebhookConsentController::class)
    ->whereUlid('webhook')
    ->middleware('throttle:6,1')
    ->name('v1.webhooks.consent.grant');

Route::middleware(['auth:sanctum', 'throttle:auth-protected'])->group(function (): void {
    Route::get('/auth/me', MeController::class)
        ->middleware(['abilities:auth:me', 'conditional'])
        ->name('v1.auth.me');
    Route::post('/auth/logout', LogoutController::class)
        ->middleware('abilities:auth:logout')
        ->name('v1.auth.logout');
    Route::get('/auth/tokens', ListTokensController::class)
        ->middleware('abilities:auth:tokens:read')
        ->name('v1.auth.tokens.index');
    Route::post('/auth/tokens', CreateTokenController::class)
        ->middleware(['abilities:auth:tokens:create', 'idempotent'])
        ->name('v1.auth.tokens.store');
    Route::delete('/auth/tokens', DeleteAllTokensController::class)
        ->middleware('abilities:auth:tokens:delete')
        ->name('v1.auth.tokens.destroy-all');
    Route::delete('/auth/tokens/{token_id}', DeleteTokenController::class)
        ->whereNumber('token_id')
        ->middleware('abilities:auth:tokens:delete')
        ->name('v1.auth.tokens.destroy');
    Route::post('/auth/email/verification-notification', SendEmailVerificationNotificationController::class)
        ->middleware(['abilities:auth:verification:send', 'throttle:6,1'])
        ->name('v1.auth.email.verification-notification');

    Route::get('/webhooks', ListWebhooksController::class)
        ->middleware('abilities:webhooks:read')
        ->name('v1.webhooks.index');
    Route::post('/webhooks', CreateWebhookController::class)
        ->middleware(['abilities:webhooks:write', 'idempotent'])
        ->name('v1.webhooks.store');
    Route::get('/webhooks/{webhook}', ShowWebhookController::class)
        ->whereUlid('webhook')
        ->middleware('abilities:webhooks:read')
        ->name('v1.webhooks.show');
    Route::patch('/webhooks/{webhook}', UpdateWebhookController::class)
        ->whereUlid('webhook')
        ->middleware('abilities:webhooks:write')
        ->name('v1.webhooks.update');
    Route::delete('/webhooks/{webhook}', DeleteWebhookController::class)
        ->whereUlid('webhook')
        ->middleware('abilities:webhooks:write')
        ->name('v1.webhooks.destroy');
    Route::post('/webhooks/{webhook}/secret', RotateWebhookSecretController::class)
        ->whereUlid('webhook')
        ->middleware('abilities:webhooks:write')
        ->name('v1.webhooks.secret.rotate');
    Route::post('/webhooks/{webhook}/validate', ValidateWebhookController::class)
        ->whereUlid('webhook')
        ->middleware(['abilities:webhooks:write', 'throttle:6,1'])
        ->name('v1.webhooks.validate');
    Route::post('/webhooks/{webhook}/ping', PingWebhookController::class)
        ->whereUlid('webhook')
        ->middleware(['abilities:webhooks:write', 'throttle:6,1'])
        ->name('v1.webhooks.ping');
    Route::get('/webhooks/{webhook}/deliveries', ListWebhookDeliveriesController::class)
        ->whereUlid('webhook')
        ->middleware('abilities:webhooks:read')
        ->name('v1.webhooks.deliveries.index');
    Route::post('/webhooks/{webhook}/deliveries/{delivery}/redeliver', RedeliverWebhookController::class)
        ->whereUlid(['webhook', 'delivery'])
        ->middleware(['abilities:webhooks:write', 'throttle:6,1'])
        ->name('v1.webhooks.deliveries.redeliver');
});

Route::get('/workspace', ShowWorkspaceController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:workspace:read'])
    ->name('v1.workspace.show');

Route::put('/workspace', UpdateWorkspaceController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:workspace:write'])
    ->name('v1.workspace.update');

Route::get('/users/search', SearchUsersController::class)
    ->middleware(['auth:sanctum', 'throttle:users-search', 'abilities:users:read'])
    ->name('v1.users.search-users');

Route::put('/account/profile', UpdateAccountProfileController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:account:write'])
    ->name('v1.account.update');

Route::get('/debts', ListDebtsController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:debts:read'])
    ->name('v1.debts.index');

Route::get('/debts/{debt}', ShowDebtController::class)
    ->whereUlid('debt')
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:debts:read'])
    ->name('v1.debts.show');

Route::post('/debts', CreateDebtController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:debts:write', 'idempotent'])
    ->name('v1.debts.store');

Route::post('/debts/{debt}/response', RespondToDebtController::class)
    ->whereUlid('debt')
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:debts:write', 'idempotent'])
    ->name('v1.debts.respond-to-debt');

Route::post('/debts/{debt}/payments', SubmitDebtPaymentController::class)
    ->whereUlid('debt')
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:debts:write', 'idempotent'])
    ->name('v1.debts.submit-debt-payment');

Route::post('/debts/{debt}/payments/{payment}/review', ReviewDebtPaymentController::class)
    ->whereUlid('debt')
    ->whereUlid('payment')
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:debts:write', 'idempotent'])
    ->name('v1.debts.review-debt-payment');

Route::post('/debts/{debt}/reminders', SendDebtReminderController::class)
    ->whereUlid('debt')
    ->middleware(['auth:sanctum', 'throttle:debt-reminders', 'abilities:debts:remind', 'idempotent'])
    ->name('v1.debts.send-debt-reminder');

Route::post('/debt-invitations', ManageDebtInvitationController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:debts:write', 'idempotent'])
    ->name('v1.invitations.manage-debt-invitation');

Route::get('/debt-invitations/{token}', ShowDebtInvitationController::class)
    ->where('token', '[a-f0-9]{64}')
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:debts:read'])
    ->name('v1.invitations.show');

Route::post('/debt-invitations/{token}/claim', ClaimDebtInvitationController::class)
    ->where('token', '[a-f0-9]{64}')
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:debts:write', 'idempotent'])
    ->name('v1.invitations.claim-debt-invitation');

Route::get('/notifications', ListAccountNotificationsController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:notifications:read'])
    ->name('v1.notifications.index');

Route::post('/notifications/read', ReadAccountNotificationsController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:notifications:write', 'idempotent'])
    ->name('v1.notifications.read-account-notifications');

Route::get('/push/config', ShowPushConfigurationController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:push:write'])
    ->name('v1.push.show');

Route::put('/push/subscriptions', StorePushSubscriptionController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:push:write'])
    ->name('v1.push.store');

Route::delete('/push/subscriptions/{subscription}', DeletePushSubscriptionController::class)
    ->whereUlid('subscription')
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:push:write'])
    ->name('v1.push.destroy');

Route::post('/reminders', CreateReminderController::class)
    ->middleware(['auth:sanctum', 'throttle:debt-reminders', 'abilities:debts:remind', 'idempotent'])
    ->name('v1.reminders.store');

Route::get('/reminders', ListRemindersController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:debts:read'])
    ->name('v1.reminders.index');

Route::put('/reminders/{reminder}', UpdateReminderController::class)
    ->whereUlid('reminder')
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:debts:remind'])
    ->name('v1.reminders.update');

Route::post('/auth/pin/setup', SetupPinController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-pin', 'abilities:auth:me'])
    ->name('v1.auth.pin.setup');

Route::post('/auth/pin/verify', VerifyPinController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-pin', 'abilities:auth:me'])
    ->name('v1.auth.pin.verify');

Route::put('/auth/pin', ChangePinController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-pin', 'abilities:auth:me'])
    ->name('v1.auth.pin.change');

Route::delete('/auth/pin/unlock', LockPinController::class)
    ->middleware(['auth:sanctum', 'throttle:auth-protected', 'abilities:auth:me'])
    ->name('v1.auth.pin.lock');
