<?php

declare(strict_types=1);

use App\Models\User;
use App\Models\WebhookDelivery;
use App\Models\WebhookEvent;
use App\Models\WebhookSubscription;
use App\Support\WorkspaceLedger;
use App\Webhooks\DeliveryState;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Symfony\Component\Yaml\Yaml;

uses(RefreshDatabase::class);

/**
 * @return array<string, mixed>
 */
/**
 * The spec, generated from the current code when $forceGenerate is set. Generated at most once per
 * process: Scribe cannot run twice in one process (its translations are gone the second time), and
 * once is enough to be sure the spec is this run's.
 */
function generateOpenApiSpec(bool $forceGenerate = false): array
{
    static $generated = false;

    $specPath = base_path('public/docs/openapi.yaml');

    if (($forceGenerate && ! $generated) || ! File::exists($specPath)) {
        $exitCode = Artisan::call('scribe:generate', [
            '--no-interaction' => true,
        ]);

        expect($exitCode)->toBe(0);
        $generated = true;
    }

    expect(File::exists($specPath))->toBeTrue();

    /** @var array<string, mixed> $spec */
    $spec = Yaml::parseFile($specPath);

    return $spec;
}

/**
 * @param  array<string, mixed>  $spec
 * @return array<string, mixed>|null
 */
function documentedResponseSchema(array $spec, string $path, string $method, int $status): ?array
{
    $operation = $spec['paths'][$path][mb_strtolower($method)] ?? null;
    if ( ! is_array($operation)) {
        return null;
    }

    $response = $operation['responses'][(string) $status] ?? null;
    if ( ! is_array($response)) {
        return null;
    }

    $content = $response['content'] ?? null;
    if ( ! is_array($content) || [] === $content) {
        return null;
    }

    $mediaType = $content['application/json'] ?? reset($content);
    if ( ! is_array($mediaType)) {
        return null;
    }

    $schema = $mediaType['schema'] ?? null;

    return is_array($schema) ? $schema : null;
}

/**
 * @param  array<string, mixed>  $spec
 * @param  array<string, mixed>  $schema
 * @return array<string, mixed>
 */
function resolveOpenApiSchema(array $spec, array $schema): array
{
    $ref = $schema['$ref'] ?? null;
    if ( ! is_string($ref) || ! str_starts_with($ref, '#/')) {
        return $schema;
    }

    $segments = explode('/', mb_ltrim($ref, '#/'));
    $resolved = $spec;

    foreach ($segments as $segment) {
        if ( ! is_array($resolved) || ! array_key_exists($segment, $resolved)) {
            return $schema;
        }

        $resolved = $resolved[$segment];
    }

    return is_array($resolved) ? $resolved : $schema;
}

/**
 * @param  array<string, mixed>  $spec
 * @param  array<string, mixed>  $schema
 */
function assertMatchesOpenApiSchema(array $spec, array $schema, mixed $value, string $path = '$'): void
{
    $resolvedSchema = resolveOpenApiSchema($spec, $schema);

    if (($resolvedSchema['nullable'] ?? false) === true && null === $value) {
        return;
    }

    if (isset($resolvedSchema['allOf']) && is_array($resolvedSchema['allOf'])) {
        foreach ($resolvedSchema['allOf'] as $part) {
            if (is_array($part)) {
                assertMatchesOpenApiSchema($spec, $part, $value, $path);
            }
        }
    }

    if (isset($resolvedSchema['enum']) && is_array($resolvedSchema['enum']) && null !== $value) {
        test()->assertContains($value, $resolvedSchema['enum'], sprintf('Value at %s is not one of the enum.', $path));
    }

    if (isset($resolvedSchema['oneOf']) && is_array($resolvedSchema['oneOf'])) {
        foreach ($resolvedSchema['oneOf'] as $candidate) {
            if ( ! is_array($candidate)) {
                continue;
            }

            try {
                assertMatchesOpenApiSchema($spec, $candidate, $value, $path);

                return;
            } catch (Throwable) {
                continue;
            }
        }

        test()->fail(sprintf('Value at %s did not match any oneOf schema.', $path));
    }

    if (isset($resolvedSchema['anyOf']) && is_array($resolvedSchema['anyOf'])) {
        foreach ($resolvedSchema['anyOf'] as $candidate) {
            if ( ! is_array($candidate)) {
                continue;
            }

            try {
                assertMatchesOpenApiSchema($spec, $candidate, $value, $path);

                return;
            } catch (Throwable) {
                continue;
            }
        }

        test()->fail(sprintf('Value at %s did not match any anyOf schema.', $path));
    }

    // A schema with properties but no type, as an allOf part often is, describes an object.
    $type = $resolvedSchema['type'] ?? (isset($resolvedSchema['properties']) || isset($resolvedSchema['required']) ? 'object' : null);
    if ( ! is_string($type)) {
        return;
    }

    match ($type) {
        'object' => assertOpenApiObject($spec, $resolvedSchema, $value, $path),
        'array' => assertOpenApiArray($spec, $resolvedSchema, $value, $path),
        'string' => test()->assertIsString($value, sprintf('Expected string at %s.', $path)),
        'integer' => test()->assertIsInt($value, sprintf('Expected integer at %s.', $path)),
        'number' => test()->assertTrue(is_int($value) || is_float($value), sprintf('Expected number at %s.', $path)),
        'boolean' => test()->assertIsBool($value, sprintf('Expected boolean at %s.', $path)),
        default => null,
    };
}

/**
 * @param  array<string, mixed>  $spec
 * @param  array<string, mixed>  $schema
 */
function assertOpenApiObject(array $spec, array $schema, mixed $value, string $path): void
{
    test()->assertIsArray($value, sprintf('Expected object-like array at %s.', $path));
    test()->assertFalse(array_is_list($value), sprintf('Expected object at %s, got list.', $path));

    $required = $schema['required'] ?? [];
    if (is_array($required)) {
        foreach ($required as $requiredProperty) {
            if (is_string($requiredProperty)) {
                test()->assertArrayHasKey($requiredProperty, $value, sprintf('Missing required property %s.%s', $path, $requiredProperty));
            }
        }
    }

    $properties = $schema['properties'] ?? [];
    if ( ! is_array($properties)) {
        return;
    }

    foreach ($properties as $propertyName => $propertySchema) {
        if ( ! is_string($propertyName) || ! is_array($propertySchema) || ! array_key_exists($propertyName, $value)) {
            continue;
        }

        $isRequired = is_array($required) && in_array($propertyName, $required, true);
        if (null === $value[$propertyName] && ! $isRequired && ($propertySchema['nullable'] ?? false) !== true) {
            continue;
        }

        assertMatchesOpenApiSchema($spec, $propertySchema, $value[$propertyName], sprintf('%s.%s', $path, $propertyName));
    }
}

/**
 * @param  array<string, mixed>  $spec
 * @param  array<string, mixed>  $schema
 */
function assertOpenApiArray(array $spec, array $schema, mixed $value, string $path): void
{
    test()->assertIsArray($value, sprintf('Expected array at %s.', $path));
    test()->assertTrue(array_is_list($value), sprintf('Expected list array at %s.', $path));

    $itemSchema = $schema['items'] ?? null;
    if ( ! is_array($itemSchema)) {
        return;
    }

    foreach ($value as $index => $item) {
        assertMatchesOpenApiSchema($spec, $itemSchema, $item, sprintf('%s[%d]', $path, $index));
    }
}

it('generates openapi and documents every v1 route', function (): void {
    $spec = generateOpenApiSpec(forceGenerate: true);
    $paths = $spec['paths'] ?? [];

    expect($spec['openapi'] ?? null)->not->toBeNull();
    expect(is_array($paths))->toBeTrue();

    $documentedOperations = collect($paths)
        ->flatMap(
            fn(array $operations, string $path) => collect($operations)
                ->keys()
                ->filter(fn(string $method): bool => in_array(mb_strtoupper($method), ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD', 'TRACE'], true))
                ->reject(fn(string $method): bool => 'HEAD' === mb_strtoupper($method))
                ->map(fn(string $method): string => mb_strtoupper($method) . ' ' . $path),
        )
        ->sort()
        ->values();

    $routeOperations = collect(Route::getRoutes()->getRoutes())
        ->filter(fn(Illuminate\Routing\Route $route): bool => str_starts_with($route->uri(), 'v1/'))
        ->flatMap(function (Illuminate\Routing\Route $route) {
            $uri = '/' . $route->uri();

            return collect($route->methods())
                ->reject(fn(string $method): bool => 'HEAD' === $method)
                ->map(fn(string $method): string => mb_strtoupper($method) . ' ' . $uri);
        })
        ->unique()
        ->sort()
        ->values();

    $missingFromSpec = $routeOperations->diff($documentedOperations)->values()->all();
    $extraInSpec = $documentedOperations->diff($routeOperations)->values()->all();

    expect($missingFromSpec)->toBe([]);
    expect($extraInSpec)->toBe([]);
});

it('has no unfinished documentation', function (): void {
    $spec = (string) json_encode(generateOpenApiSpec());

    expect(mb_substr_count($spec, 'TODO'))->toBe(0, 'An endpoint is still documented with a TODO from make:endpoint.');
});

it('keeps runtime auth responses aligned with documented openapi responses', function (): void {
    $spec = generateOpenApiSpec();
    /** @var array<string, array<string, array<string, mixed>>> $paths */
    $paths = $spec['paths'] ?? [];

    $loginUser = User::factory()->create([
        'email' => 'login@example.com',
        'password' => 'password123',
    ]);

    $verifyUser = User::factory()->unverified()->create([
        'email' => 'verify@example.com',
    ]);

    $verificationUrl = URL::temporarySignedRoute(
        'verification.verify',
        now()->addMinutes(30),
        [
            'id' => $verifyUser->getKey(),
            'hash' => sha1($verifyUser->getEmailForVerification()),
        ],
    );

    $checks = [
        [
            'method' => 'POST',
            'path' => '/v1/auth/register',
            'response' => $this->postJson('/v1/auth/register', [
                'name' => 'OpenAPI Contract',
                'email' => sprintf('%s@example.com', Str::lower((string) Str::ulid())),
                'password' => 'password123',
                'pin' => '123456',
                'pin_confirmation' => '123456',
                'device_name' => 'contract-test',
            ]),
        ],
        [
            'method' => 'POST',
            'path' => '/v1/auth/login',
            'response' => $this->postJson('/v1/auth/login', [
                'email' => $loginUser->email,
                'password' => 'password123',
                'device_name' => 'contract-test',
            ]),
        ],
        [
            'method' => 'GET',
            'path' => '/v1/auth/me',
            'response' => $this->getJson('/v1/auth/me'),
        ],
        [
            'method' => 'POST',
            'path' => '/v1/auth/logout',
            'response' => $this->postJson('/v1/auth/logout'),
        ],
        [
            'method' => 'POST',
            'path' => '/v1/auth/email/verification-notification',
            'response' => $this->postJson('/v1/auth/email/verification-notification'),
        ],
        [
            'method' => 'GET',
            'path' => '/v1/auth/email/verify/{id}/{hash}',
            'response' => $this->getJson($verificationUrl),
        ],
        [
            'method' => 'GET',
            'path' => '/v1/webhooks',
            'response' => $this->getJson('/v1/webhooks'),
        ],
        [
            'method' => 'POST',
            'path' => '/v1/webhooks',
            'response' => $this->postJson('/v1/webhooks', ['url' => 'https://hooks.example.com/kit', 'events' => ['*']]),
        ],
        [
            'method' => 'GET',
            'path' => '/v1/webhooks/{webhook}/deliveries',
            'response' => $this->getJson('/v1/webhooks/01jb8x2m4k5n6p7q8r9s0t1v2w/deliveries'),
        ],
        [
            'method' => 'POST',
            'path' => '/v1/auth/tokens',
            'response' => $this->postJson('/v1/auth/tokens', [
                'name' => 'contract-key',
                'abilities' => ['auth:me'],
            ]),
        ],
        [
            'method' => 'POST',
            'path' => '/v1/auth/password/forgot',
            'response' => $this->postJson('/v1/auth/password/forgot', [
                'email' => $loginUser->email,
            ]),
        ],
        [
            'method' => 'GET',
            'path' => '/v1/auth/password/reset/{token}',
            'response' => $this->getJson('/v1/auth/password/reset/contract-token?email=login@example.com'),
        ],
        [
            'method' => 'POST',
            'path' => '/v1/auth/password/reset',
            'response' => $this->postJson('/v1/auth/password/reset', [
                'token' => 'invalid-token',
                'email' => $loginUser->email,
                'password' => 'new-password123',
                'password_confirmation' => 'new-password123',
            ]),
        ],
    ];

    foreach ($checks as $check) {
        $method = mb_strtolower($check['method']);
        $path = $check['path'];
        $response = $check['response'];
        $actualStatus = $response->status();
        $documentedResponses = array_map(intval(...), array_keys($paths[$path][$method]['responses'] ?? []));

        $this->assertContains(
            $actualStatus,
            $documentedResponses,
            sprintf('%s %s returned %d but OpenAPI does not declare it.', mb_strtoupper($method), $path, $actualStatus),
        );

        $documentedMediaTypes = array_keys($paths[$path][$method]['responses'][(string) $actualStatus]['content'] ?? []);
        $actualMediaType = mb_strtolower(mb_trim(explode(';', (string) $response->headers->get('Content-Type'))[0]));

        if ([] !== $documentedMediaTypes) {
            $this->assertContains(
                $actualMediaType,
                $documentedMediaTypes,
                sprintf('%s %s returned %s but OpenAPI documents %s.', mb_strtoupper($method), $path, $actualMediaType, implode(', ', $documentedMediaTypes)),
            );
        }

        $schema = documentedResponseSchema($spec, $path, mb_strtoupper($method), $actualStatus);
        if (null === $schema) {
            continue;
        }

        $rawContent = $response->getContent();
        if (false === $rawContent || '' === $rawContent) {
            continue;
        }

        $payload = json_decode($rawContent, true);
        $this->assertNotNull($payload, sprintf('Expected JSON response body for %s %s status %d.', mb_strtoupper($method), $path, $actualStatus));
        assertMatchesOpenApiSchema($spec, $schema, $payload, '$');
    }
});

it('keeps authenticated webhook responses aligned with their documented schemas, nulls included', function (): void {
    $spec = generateOpenApiSpec(forceGenerate: true);
    $user = User::factory()->create();

    // A fresh subscription: no description, never validated, no granted rate, enabled.
    $subscription = WebhookSubscription::factory()->for($user)->create(['description' => null]);
    // And one validated with a granted rate, so the non-null types are checked too.
    $granted = WebhookSubscription::factory()->for($user)->create(['validated_at' => now(), 'allowed_rate' => 30]);
    $event = WebhookEvent::query()->create(['user_id' => $user->id, 'type' => 'webhook.ping', 'source' => 'https://api.example.test/v1', 'data' => []]);
    $delivery = WebhookDelivery::query()->create([
        'webhook_subscription_id' => $subscription->id,
        'webhook_event_id' => $event->id,
        'state' => DeliveryState::Failed,
    ]);
    $delivery->attempts()->create(['attempt' => 1, 'error' => 'cURL error 28: Operation timed out', 'attempted_at' => now()]);

    $token = $user->createToken('contract', ['webhooks:read'])->plainTextToken;

    $checks = [
        ['GET', '/v1/webhooks/{webhook}', '/v1/webhooks/' . $subscription->id],
        ['GET', '/v1/webhooks/{webhook}', '/v1/webhooks/' . $granted->id],
        ['GET', '/v1/webhooks', '/v1/webhooks'],
        ['GET', '/v1/webhooks/{webhook}/deliveries', '/v1/webhooks/' . $subscription->id . '/deliveries'],
    ];

    foreach ($checks as [$method, $documented, $uri]) {
        $response = $this->withUnlockedToken($token)->getJson($uri)->assertOk();
        $schema = documentedResponseSchema($spec, $documented, $method, 200);

        expect($schema)->not->toBeNull();
        assertMatchesOpenApiSchema($spec, (array) $schema, $response->json(), '$');
    }
});

it('keeps workspace success, validation and concurrency responses aligned with the contract', function (): void {
    $spec = generateOpenApiSpec(forceGenerate: true);
    $token = User::factory()->create()->createToken('contract', ['workspace:read', 'workspace:write'])->plainTextToken;
    $state = ['version' => 1, 'profile' => ['name' => 'Juan Dela Cruz', 'display_name' => 'Juan', 'email' => 'juan@example.com'], 'debts' => [], 'groups' => [], 'bills' => [], 'reminders' => [], 'notifications' => []];
    $checks = [
        ['GET', 200, $this->withUnlockedToken($token)->getJson('/v1/workspace')],
        ['PUT', 200, $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])],
        ['GET', 200, $this->withUnlockedToken($token)->getJson('/v1/workspace')],
        ['PUT', 409, $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 0, 'state' => $state])],
        ['PUT', 422, $this->withUnlockedToken($token)->putJson('/v1/workspace', ['revision' => 1, 'state' => []])],
    ];
    foreach ($checks as [$method, $status, $response]) {
        $response->assertStatus($status);
        $schema = documentedResponseSchema($spec, '/v1/workspace', $method, $status);
        expect($schema)->not->toBeNull();
        assertMatchesOpenApiSchema($spec, (array) $schema, $response->json(), '$');
    }
});

it('validates the runtime account-linking operations against their published schemas', function (): void {
    Queue::fake();
    config(['sharing.expo_push.enabled' => true]);
    $spec = generateOpenApiSpec(forceGenerate: true);
    $owner = User::factory()->create(['username' => 'contract_owner']);
    $other = User::factory()->create(['username' => 'contract_other', 'public_name' => 'Contract Other']);
    $checks = [];
    $run = function (User $actor, string $method, string $documented, string $uri, array $input = []) use (&$checks): TestResponse {
        app('auth')->forgetGuards();
        $token = $actor->createToken('contract', config()->array('sanctum.abilities.default'))->plainTextToken;
        $response = $this->withUnlockedToken($token)->json($method, $uri, $input);
        $response->assertSuccessful();
        $checks[] = [$method, $documented, $response];
        return $response;
    };
    $run($owner, 'GET', '/v1/users/search', '/v1/users/search?q=Contract%20Other')->assertJsonPath('0.id', $other->id)->assertJsonMissingPath('0.username');
    $run($owner, 'PUT', '/v1/account/profile', '/v1/account/profile', ['username' => 'contract_owner', 'display_name' => 'Contract Owner', 'avatar' => null]);
    $input = ['client_id' => (string) Str::uuid(), 'counterparty_id' => $other->id, 'description' => 'Contract dinner', 'amount' => 50000, 'direction' => 'lent', 'date' => now('Asia/Manila')->toDateString()];
    $id = $run($owner, 'POST', '/v1/debts', '/v1/debts', $input)->json('data.id');
    $path = '/v1/debts/' . $id;
    $run($other, 'POST', '/v1/debts/{debt}/response', $path . '/response', ['action' => 'accept']);
    $payment = $run($other, 'POST', '/v1/debts/{debt}/payments', $path . '/payments', ['client_id' => (string) Str::uuid(), 'amount' => 10000, 'method' => 'Cash', 'date' => now('Asia/Manila')->toDateString()])->json('data.payments.0.id');
    $run($owner, 'POST', '/v1/debts/{debt}/payments/{payment}/review', $path . '/payments/' . $payment . '/review', ['action' => 'confirm']);
    $run($owner, 'GET', '/v1/debts/{debt}', $path);
    $run($other, 'GET', '/v1/debts', '/v1/debts');
    $reminder = $run($owner, 'POST', '/v1/reminders', '/v1/reminders', ['debt_id' => $id, 'recipient_id' => $other->id, 'client_id' => (string) Str::uuid(), 'message' => 'Scheduled contract reminder', 'delivery' => 'later', 'timezone' => 'Asia/Manila', 'scheduled_at' => now()->addDay()->toAtomString()])->json('data.id');
    $run($owner, 'GET', '/v1/reminders', '/v1/reminders');
    $run($owner, 'PUT', '/v1/reminders/{reminder}', '/v1/reminders/' . $reminder, ['action' => 'cancel', 'revision' => 1]);
    $notice = $run($owner, 'POST', '/v1/debts/{debt}/reminders', $path . '/reminders', ['message' => 'Could you update me about our dinner balance? Thank you!', 'client_id' => (string) Str::uuid(), 'recipient_id' => $other->id])->json('data.id');
    $run($other, 'GET', '/v1/notifications', '/v1/notifications');
    $run($other, 'POST', '/v1/notifications/read', '/v1/notifications/read', ['ids' => [$notice]]);
    $run($owner, 'GET', '/v1/push/config', '/v1/push/config');
    $subscription = $run($owner, 'PUT', '/v1/push/subscriptions', '/v1/push/subscriptions', ['kind' => 'expo', 'credentials' => ['token' => 'ExponentPushToken[contract]']])->json('data.id');
    $run($owner, 'DELETE', '/v1/push/subscriptions/{subscription}', '/v1/push/subscriptions/' . $subscription);
    $state = ['version' => 1, 'profile' => ['name' => 'Contract', 'display_name' => 'Contract', 'email' => 'contract@example.test'], 'debts' => [['id' => 'manual-contract', 'person' => 'Manual contact', 'description' => 'Contract invitation', 'amount' => 10000, 'direction' => 'lent', 'date' => now('Asia/Manila')->toDateString(), 'status' => 'private', 'payments' => []]], 'groups' => [], 'bills' => [], 'reminders' => [], 'notifications' => []];
    app(WorkspaceLedger::class)->write($owner, 0, $state);
    $invitation = $run($owner, 'POST', '/v1/debt-invitations', '/v1/debt-invitations', ['action' => 'create', 'source_record_id' => 'manual-contract', 'email' => $other->email])->json('data.url');
    $token = basename($invitation);
    $run($other, 'GET', '/v1/debt-invitations/{token}', '/v1/debt-invitations/' . $token);
    $run($other, 'POST', '/v1/debt-invitations/{token}/claim', '/v1/debt-invitations/' . $token . '/claim');
    foreach ($checks as [$method, $documented, $response]) {
        if (204 === $response->status()) {
            continue;
        }
        $schema = documentedResponseSchema($spec, $documented, $method, $response->status());
        expect($schema)->not->toBeNull();
        assertMatchesOpenApiSchema($spec, $schema ?? [], $response->json());
    }
});

it('describes every request header it documents', function (): void {
    $spec = generateOpenApiSpec(forceGenerate: true);
    $undescribed = [];

    foreach ((array) ($spec['paths'] ?? []) as $path => $operations) {
        foreach ((array) $operations as $method => $operation) {
            foreach ((array) (is_array($operation) ? ($operation['parameters'] ?? []) : []) as $parameter) {
                if (is_array($parameter) && 'header' === ($parameter['in'] ?? null) && '' === ($parameter['description'] ?? '')) {
                    $undescribed[] = mb_strtoupper((string) $method) . " {$path} " . ($parameter['name'] ?? '');
                }
            }
        }
    }

    expect($undescribed)->toBe([]);
});

it('validates PIN setup verification change lock and access problems against the published contract', function (): void {
    $spec = generateOpenApiSpec(forceGenerate: true);
    $user = User::factory()->withoutPin()->create();
    $token = $user->createToken('pin-contract', ['*'])->plainTextToken;
    $checks = [];
    $checks[] = ['GET', '/v1/workspace', $this->withPinToken($token)->getJson('/v1/workspace')->assertProblem(423)];
    $checks[] = ['POST', '/v1/auth/pin/setup', $this->postJson('/v1/auth/pin/setup', ['pin' => '12345', 'pin_confirmation' => '12345'])->assertProblem(422)];
    $setup = $this->postJson('/v1/auth/pin/setup', ['pin' => '012345', 'pin_confirmation' => '012345'])->assertOk();
    $checks[] = ['POST', '/v1/auth/pin/setup', $setup];
    $this->withPinToken($token);
    $checks[] = ['POST', '/v1/auth/pin/setup', $this->postJson('/v1/auth/pin/setup', ['pin' => '012345', 'pin_confirmation' => '012345'])->assertProblem(409)];
    $verified = $this->postJson('/v1/auth/pin/verify', ['pin' => '012345'])->assertOk();
    $checks[] = ['POST', '/v1/auth/pin/verify', $verified];
    $this->withPinToken($token, $verified->json('meta.unlock_token'));
    $changed = $this->putJson('/v1/auth/pin', ['current_pin' => '012345', 'pin' => '654321', 'pin_confirmation' => '654321'])->assertOk();
    $checks[] = ['PUT', '/v1/auth/pin', $changed];
    $checks[] = ['DELETE', '/v1/auth/pin/unlock', $this->withPinToken($token, $changed->json('meta.unlock_token'))->deleteJson('/v1/auth/pin/unlock')->assertNoContent()];
    $checks[] = ['GET', '/v1/workspace', $this->getJson('/v1/workspace')->assertProblem(423)];
    for ($attempt = 0; $attempt < 5; $attempt++) {
        $this->postJson('/v1/auth/pin/verify', ['pin' => '999999'])->assertProblem(422);
    }
    $checks[] = ['POST', '/v1/auth/pin/verify', $this->postJson('/v1/auth/pin/verify', ['pin' => '654321'])->assertProblem(429)];

    foreach ($checks as [$method, $path, $response]) {
        $schema = documentedResponseSchema($spec, $path, $method, $response->status());
        if (204 === $response->status()) {
            expect($schema)->toBeNull();
            continue;
        }
        expect($schema)->not->toBeNull();
        assertMatchesOpenApiSchema($spec, (array) $schema, $response->json(), '$');
    }
});
