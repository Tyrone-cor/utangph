<?php

declare(strict_types=1);

namespace App\Support;

use Illuminate\Support\Facades\Http;
use Psr\Http\Client\ClientInterface;
use Psr\Http\Message\RequestInterface;
use Psr\Http\Message\ResponseInterface;

/** Sends the library's encrypted request through Laravel's bounded, DNS-pinned HTTP client. */
final readonly class WebPushHttpClient implements ClientInterface
{
    public function __construct(private string $host, private string $address) {}

    public function sendRequest(RequestInterface $request): ResponseInterface
    {
        $address = str_contains($this->address, ':') ? '[' . $this->address . ']' : $this->address;
        return Http::withHeaders($request->getHeaders())
            ->withOptions(['curl' => [CURLOPT_RESOLVE => [$this->host . ':443:' . $address]]])
            ->withoutRedirecting()->timeout(15)->connectTimeout(5)
            ->withBody((string) $request->getBody(), $request->getHeaderLine('Content-Type'))
            ->send($request->getMethod(), (string) $request->getUri())->toPsrResponse();
    }
}
