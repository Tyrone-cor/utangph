<?php

declare(strict_types=1);

namespace App\Problems;

use JustSteveKing\Toolbox\ProblemDetails\Attributes\ProblemType;
use JustSteveKing\Toolbox\ProblemDetails\ProblemException;

#[ProblemType('https://utangph.com/problems/pin-setup-required', title: 'PIN Setup Required', status: 423)]
final class PinSetupRequired extends ProblemException {}
