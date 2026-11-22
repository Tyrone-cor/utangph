<?php

declare(strict_types=1);

namespace App\Support;

use Knuckles\Camel\Output\OutputEndpointData;
use Knuckles\Scribe\Writing\OpenApiSpecGenerators\OpenApiGenerator;

final class PinSecurityOpenApiGenerator extends OpenApiGenerator
{
    /**
     * @param array<string, mixed> $pathItem
     * @param array<int, array{description: string, name: string, endpoints: OutputEndpointData[]}> $groupedEndpoints
     * @return array<string, mixed>
     */
    public function pathItem(array $pathItem, array $groupedEndpoints, OutputEndpointData $endpoint): array
    {
        if ( ! $endpoint->metadata->authenticated || in_array($endpoint->uri, ['v1/auth/me', 'v1/auth/logout', 'v1/auth/pin/setup', 'v1/auth/pin/verify'], true)) {
            return $pathItem;
        }

        $parameters = is_array($pathItem['parameters'] ?? null) ? $pathItem['parameters'] : [];
        $hasHeader = false;
        foreach ($parameters as $parameter) {
            if (is_array($parameter) && 'X-PIN-Token' === ($parameter['name'] ?? null)) {
                $hasHeader = true;
            }
        }
        if ( ! $hasHeader) {
            $parameters[] = ['in' => 'header', 'name' => 'X-PIN-Token', 'required' => true,
                'description' => 'The unlock credential from PIN setup or verification, bound to this bearer token. Keep it only in memory and discard it on refresh, restart or backgrounding.',
                'schema' => ['type' => 'string']];
        }
        $pathItem['parameters'] = $parameters;
        if ('v1/auth/pin/unlock' === $endpoint->uri) {
            return $pathItem;
        }
        $responses = is_array($pathItem['responses'] ?? null) ? $pathItem['responses'] : [];
        $responses['423'] = ['description' => 'PIN setup or verification is required before this feature can be accessed.', 'content' => ['application/problem+json' => [
            'schema' => ['type' => 'object', 'required' => ['type', 'title', 'status', 'detail'], 'properties' => [
                'type' => ['type' => 'string', 'enum' => ['https://utangph.com/problems/pin-setup-required', 'https://utangph.com/problems/pin-verification-required']],
                'title' => ['type' => 'string'], 'status' => ['type' => 'integer', 'enum' => [423]], 'detail' => ['type' => 'string'],
            ]],
        ]]];
        $pathItem['responses'] = $responses;

        return $pathItem;
    }
}
