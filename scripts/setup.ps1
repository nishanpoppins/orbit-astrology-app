# Orbit self-hosted voice setup (Windows). Zero paid APIs.
$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "== System =="
$os = Get-CimInstance Win32_OperatingSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
Write-Host "OS: $($os.Caption) $($os.OSArchitecture)"
Write-Host "CPU: $($cpu.Name)"
Write-Host "RAM: $([math]::Round($os.TotalVisibleMemorySize/1MB,1)) GB"
Get-CimInstance Win32_VideoController | ForEach-Object { Write-Host "GPU: $($_.Name)" }

$py = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $py) { Write-Host "python not found - install Python 3.10+ from python.org"; exit 1 }
& $py --version

Write-Host "== Python venvs (light deps only) =="
foreach ($svc in @("speech-recognition","speech-synthesis","intelligence","astrology")) {
  if (Test-Path "services/$svc") {
    if (-not (Test-Path "services/$svc/.venv")) { & $py -m venv "services/$svc/.venv" }
    & "services/$svc/.venv/Scripts/pip.exe" install -q --upgrade pip
    if (Test-Path "services/$svc/requirements.txt") {
      & "services/$svc/.venv/Scripts/pip.exe" install -q -r "services/$svc/requirements.txt"
    } else { Write-Host "note: services/$svc/requirements.txt not present yet" }
  } else { Write-Host "note: services/$svc not present yet - skipping" }
}
if (-not (Test-Path "scripts/.venv")) { & $py -m venv scripts/.venv }
& scripts/.venv/Scripts/pip.exe install -q --upgrade pip huggingface_hub requests

Write-Host "== Rust voice backend =="
if (Test-Path "services/orbit-voice/Cargo.toml") {
  if (Get-Command cargo -ErrorAction SilentlyContinue) {
    Push-Location services/orbit-voice; cargo build --release; Pop-Location
  } else { Write-Host "cargo not found - install Rust from https://rustup.rs" }
} else { Write-Host "note: services/orbit-voice not present yet" }

Write-Host "== Ollama (local LLM, free) =="
if (Get-Command ollama -ErrorAction SilentlyContinue) {
  $ans = Read-Host "Pull qwen3:4b now (~2.5 GB)? [y/N]"
  if ($ans -eq "y") { ollama pull qwen3:4b }
} else {
  Write-Host "ollama not found - install from https://ollama.com/download then: ollama pull qwen3:4b"
}

Write-Host "== Models (gated on Hugging Face - accept conditions first) =="
$ans = Read-Host "Download IndicConformer + Indic Parler-TTS now? [y/N]"
if ($ans -eq "y") { & scripts/.venv/Scripts/python.exe scripts/download_models.py }

if (-not (Test-Path "services/.env")) {
  Copy-Item services/.env.example services/.env
  Write-Host "Created services/.env - set VOICE_PAIRING_CODE"
}

Write-Host "== Health checks =="
& $py scripts/healthcheck.py
Write-Host "Setup done. Start: powershell -File scripts/start-local.ps1"
