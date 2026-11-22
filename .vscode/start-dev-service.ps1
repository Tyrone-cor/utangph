[CmdletBinding()]
param (
    [Parameter(Mandatory = $true)]
    [ValidateSet('laravel', 'web', 'queue', 'scheduler', 'mobile')]
    [string] $Service
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$projectPhp = 'C:\Users\User\.config\herd\bin\php85\php.exe'
# Keep child commands on the same Herd runtime as the Laravel tasks.
$env:PATH = (Split-Path -Parent $projectPhp) + [System.IO.Path]::PathSeparator + $env:PATH
$services = @{
    laravel = @{
        Directory = $projectRoot
        Command = $projectPhp
        Arguments = @('artisan', 'serve')
    }
    web = @{
        Directory = Join-Path $projectRoot 'clients\web'
        Command = 'npm.cmd'
        Arguments = @('run', 'dev')
    }
    queue = @{
        Directory = $projectRoot
        Command = $projectPhp
        Arguments = @('artisan', 'queue:work', '--queue=push,default', '--tries=3')
    }
    mobile = @{
        Directory = Join-Path $projectRoot 'clients\mobile'
        Command = 'npx.cmd'
        Arguments = @('expo', 'start', '--dev-client', '--port', '8082')
    }
    scheduler = @{
        Directory = $projectRoot
        Command = $projectPhp
        Arguments = @('artisan', 'schedule:work')
    }
}

$serviceConfig = $services[$Service]
$serviceCommand = $serviceConfig.Command
$serviceArguments = $serviceConfig.Arguments
$lockDirectory = Join-Path $projectRoot '.tmp\vscode-dev'
$lockPath = Join-Path $lockDirectory "$Service.lock"
$serviceLock = $null

New-Item -ItemType Directory -Path $lockDirectory -Force | Out-Null

try {
    try {
        # An exclusive handle prevents duplicate launches across VS Code windows.
        # Windows releases it when this process exits; a leftover file is harmless.
        $serviceLock = [System.IO.File]::Open(
            $lockPath,
            [System.IO.FileMode]::OpenOrCreate,
            [System.IO.FileAccess]::ReadWrite,
            [System.IO.FileShare]::None
        )
    }
    catch [System.IO.IOException] {
        if (32 -ne ($_.Exception.HResult -band 0xFFFF)) {
            throw
        }

        Write-Host "$Service is already running for this checkout. Use its existing VS Code terminal."
        exit 0
    }

    Set-Location -LiteralPath $serviceConfig.Directory
    Write-Host "Starting $Service in $($serviceConfig.Directory)"

    # Run in the foreground so logs and interactive input stay in the task terminal.
    # The .cmd entry points avoid PowerShell execution-policy issues with npm.ps1.
    & $serviceCommand @serviceArguments
    $serviceExitCode = $LASTEXITCODE
}
finally {
    if ($null -ne $serviceLock) {
        $serviceLock.Dispose()
    }
}

exit $serviceExitCode
