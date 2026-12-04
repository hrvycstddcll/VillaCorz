$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Test-Path ".venv\pyvenv.cfg") -or
    (-not (Test-Path ".venv\Scripts\python.exe") -and -not (Test-Path ".venv\bin\python.exe"))) {
    if (Test-Path ".venv") {
        Remove-Item -Recurse -Force .venv
    }

    $pythonLauncher = Get-Command py.exe -ErrorAction SilentlyContinue
    if ($pythonLauncher) {
        & $pythonLauncher.Source -3 -m venv .venv
    } else {
        $python = Join-Path $env:LOCALAPPDATA "Programs\Python\Python312\python.exe"
        if (-not (Test-Path $python)) {
            $pythonCommand = Get-Command python.exe -ErrorAction SilentlyContinue |
                Where-Object { $_.Source -notlike "*\WindowsApps\*" } |
                Select-Object -First 1
            if ($pythonCommand) {
                $python = $pythonCommand.Source
            } else {
                $python = $null
            }
        }

        if (-not $python) {
            throw "Python 3 is required to set up the forecasting service."
        }

        & $python -m venv .venv
    }
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to create the forecasting service virtual environment."
    }
}

$venvPython = ".\.venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    $venvPython = ".\.venv\bin\python.exe"
}

& $venvPython -m pip --version 2>$null
if ($LASTEXITCODE -ne 0) {
    & $venvPython -m ensurepip --upgrade
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to install pip into the forecasting service virtual environment."
    }
}

& $venvPython -m pip install -r requirements.txt
if ($LASTEXITCODE -ne 0) {
    throw "Failed to install forecasting service dependencies."
}

& $venvPython -m uvicorn app:app --host 127.0.0.1 --port 8001
exit $LASTEXITCODE
