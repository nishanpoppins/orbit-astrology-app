# Start Orbit local voice services: stt:8101 tts:8102 intelligence:8103
# astrology:8104 voice:8080. PID files + logs under .orbit-run/.
$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Run = Join-Path $Root ".orbit-run"
New-Item -ItemType Directory -Force -Path "$Run/logs" | Out-Null
if (Test-Path "services/.env") {
  Get-Content "services/.env" | ForEach-Object {
    if ($_ -match '^\s*([^#=]+)=(.*)$') { Set-Item "env:$($matches[1].Trim())" $matches[2].Trim() }
  }
}
if (-not $env:MODEL_DIRECTORY) { $env:MODEL_DIRECTORY = Join-Path $Root "models" }

function Start-Py($name, $dir, $port) {
  if (-not (Test-Path "services/$dir")) { Write-Host "SKIP $name`: services/$dir not present"; return }
  $py = "services/$dir/.venv/Scripts/python.exe"
  if (-not (Test-Path $py)) { $py = "python" }
  $entry = @("main.py","app.py","server.py") | Where-Object { Test-Path "services/$dir/$_" } | Select-Object -First 1
  if (-not $entry) { Write-Host "SKIP $name`: no main.py/app.py/server.py"; return }
  $env:PORT = "$port"
  $p = Start-Process $py -ArgumentList "services/$dir/$entry" -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput "$Run/logs/$name.log" -RedirectStandardError "$Run/logs/$name.err.log"
  $p.Id | Out-File "$Run/$name.pid"
  Write-Host "started $name (pid $($p.Id), port $port)"
}

Start-Py "stt" "speech-recognition" 8101
Start-Py "tts" "speech-synthesis" 8102
Start-Py "intelligence" "intelligence" 8103
Start-Py "astrology" "astrology" 8104

$bin = "services/orbit-voice/target/release/orbit-voice.exe"
if (Test-Path $bin) {
  $env:VOICE_SERVER_PORT = "8080"
  $p = Start-Process $bin -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput "$Run/logs/voice.log" -RedirectStandardError "$Run/logs/voice.err.log"
  $p.Id | Out-File "$Run/voice.pid"
  Write-Host "started voice (pid $($p.Id), port 8080)"
} else { Write-Host "SKIP voice: no release binary - run scripts/setup.ps1" }

Start-Sleep 2
python scripts/healthcheck.py
