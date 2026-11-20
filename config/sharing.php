<?php

declare(strict_types=1);

return [
    'frontend_url' => env('FRONTEND_URL', 'http://localhost:5173'),
    'invitation_days' => 7,
    'reminder_interval_minutes' => 60,
    'push_queue' => env('PUSH_QUEUE', 'push'),
    'web_push' => [
        'enabled' => (bool) env('WEB_PUSH_ENABLED', false),
        'subject' => env('WEB_PUSH_SUBJECT', 'mailto:admin@example.test'),
        'public_key' => env('WEB_PUSH_PUBLIC_KEY', ''),
        'private_key' => env('WEB_PUSH_PRIVATE_KEY', ''),
        'allowed_hosts' => ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', '*.notify.windows.com'],
    ],
    'expo_push' => [
        'enabled' => (bool) env('EXPO_PUSH_ENABLED', false),
        'access_token' => env('EXPO_PUSH_ACCESS_TOKEN', ''),
    ],
];
