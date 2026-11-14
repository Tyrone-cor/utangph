<?php

declare(strict_types=1);

return [
    // A fixed, trusted client URL. The notification adds the reset token and email as query data.
    'password_reset_url' => env('FRONTEND_PASSWORD_RESET_URL', ''),
];
