<?php

declare(strict_types=1);

namespace App\Problems;

use JustSteveKing\Toolbox\ProblemDetails\Attributes\ProblemType;
use JustSteveKing\Toolbox\ProblemDetails\ProblemException;

#[ProblemType('https://utangph.com/problems/pin-verification-required', title: 'PIN Verification Required', status: 423)]
final class PinVerificationRequired extends ProblemException {}
