$ErrorActionPreference = "Stop"

$frontendPath = $PSScriptRoot
$backendPath = Join-Path $frontendPath "backend"
$backendEnvPath = Join-Path $backendPath ".env"
$frontendEnvPath = Join-Path $frontendPath ".env"
$php = Get-Command php.exe -ErrorAction SilentlyContinue
$npm = Get-Command npm.cmd -ErrorAction SilentlyContinue

if (-not $php) {
    throw "PHP was not found in PATH. Install PHP 8.2 or newer and try again."
}

if (-not $npm) {
    throw "npm was not found in PATH. Install Node.js 20.19+ or 22.12+ and try again."
}

if (-not (Test-Path (Join-Path $backendPath "vendor\autoload.php"))) {
    throw "Laravel dependencies are missing. Run Composer install in VillaCorz\backend."
}

if (-not (Test-Path (Join-Path $frontendPath "node_modules\vite\bin\vite.js"))) {
    throw "Frontend dependencies are missing. Run npm ci in VillaCorz."
}

if (-not (Test-Path $backendEnvPath)) {
    Copy-Item (Join-Path $backendPath ".env.example") $backendEnvPath
}

if (-not (Test-Path $frontendEnvPath)) {
    Copy-Item (Join-Path $frontendPath ".env.example") $frontendEnvPath
}

Set-Location $backendPath
$appKey = Select-String -Path $backendEnvPath -Pattern "^APP_KEY=(.+)$"
if (-not $appKey) {
    & $php.Source artisan key:generate --force --no-interaction
    if ($LASTEXITCODE -ne 0) {
        throw "Laravel could not generate its application key."
    }
}

& $php.Source artisan migrate --force --no-interaction
if ($LASTEXITCODE -ne 0) {
    throw "Laravel migrations failed. Check the backend database settings in VillaCorz\backend\.env."
}

Set-Location $frontendPath

function ConvertTo-PowerShellLiteral([string]$Value) {
    return "'" + $Value.Replace("'", "''") + "'"
}

function Start-DevTerminal([string]$Title, [string]$WorkingDirectory, [string]$Command) {
    $terminal = Get-Command powershell.exe -ErrorAction Stop
    $titleLiteral = ConvertTo-PowerShellLiteral $Title
    $directoryLiteral = ConvertTo-PowerShellLiteral $WorkingDirectory
    $terminalScript = "`$Host.UI.RawUI.WindowTitle = $titleLiteral; Set-Location -LiteralPath $directoryLiteral; $Command"
    $encodedCommand = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($terminalScript))

    Start-Process -FilePath $terminal.Source -ArgumentList @(
        "-NoExit",
        "-ExecutionPolicy",
        "Bypass",
        "-EncodedCommand",
        $encodedCommand
    ) | Out-Null
}

$phpLiteral = ConvertTo-PowerShellLiteral $php.Source
$npmLiteral = ConvertTo-PowerShellLiteral $npm.Source

Start-DevTerminal "VillaCorz API" $backendPath "& $phpLiteral artisan serve --host=127.0.0.1 --port=8000"
Start-DevTerminal "VillaCorz Frontend" $frontendPath "& $npmLiteral run dev"

$pythonLauncher = Get-Command py.exe -ErrorAction SilentlyContinue
$pythonExecutable = $null
if ($pythonLauncher) {
    $pythonExecutable = $pythonLauncher.Source
} else {
    $localPython = Join-Path $env:LOCALAPPDATA "Programs\Python\Python312\python.exe"
    if (Test-Path $localPython) {
        $pythonExecutable = $localPython
    } else {
        $pythonCommand = Get-Command python.exe -ErrorAction SilentlyContinue |
            Where-Object { $_.Source -notlike "*\WindowsApps\*" } |
            Select-Object -First 1
        if ($pythonCommand) {
            $pythonExecutable = $pythonCommand.Source
        }
    }
}

if ($pythonExecutable) {
    & $pythonExecutable --version 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) {
        $forecastPath = Join-Path $frontendPath "forecasting-service"
        $forecastStartPath = ConvertTo-PowerShellLiteral (Join-Path $forecastPath "start.ps1")
        Start-DevTerminal "VillaCorz Forecasting" $forecastPath "& $forecastStartPath"
    } else {
        Write-Warning "Python was found but could not be started. The dashboard will use its PHP forecast fallback."
    }
} else {
    Write-Warning "Python was not found. The dashboard will use its PHP forecast fallback."
}

Write-Host "VillaCorz is starting. Frontend: http://localhost:5173  API: http://localhost:8000"
