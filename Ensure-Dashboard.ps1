<#
.SYNOPSIS
  S'assure que AI Progress Tracker tourne (idempotent, silencieux).
  Appelé automatiquement au début de chaque session Claude (hook SessionStart).
  - Si l'app Windows (bin\ProgressTracker.exe) est installée : la démarre si besoin
    (icône dans la zone de notification).
  - Sinon : démarre l'ancien tableau de bord web sur http://localhost:$Port/.
  - Installation via install.ps1 : lance en arrière-plan la recherche de mise à jour
    (au plus une fois par 24 h, sans ralentir la session).
#>
param([int]$Port = 8765)

$track = Join-Path $PSScriptRoot 'Track-Run.ps1'
$exe   = Join-Path $PSScriptRoot 'bin\ProgressTracker.exe'
$shell = if (Get-Command pwsh -ErrorAction SilentlyContinue) { 'pwsh' } else { 'powershell' }

$installer = Join-Path $PSScriptRoot 'install.ps1'
if ((Test-Path $installer) -and (Test-Path (Join-Path $PSScriptRoot 'install.json'))) {
    Start-Process $shell -WindowStyle Hidden -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $installer + '"'), '-Check'
}

if (Test-Path $exe) {
    if (-not (Get-Process -Name ProgressTracker -ErrorAction SilentlyContinue)) {
        Start-Process -FilePath $exe -WorkingDirectory $PSScriptRoot
    }
    Write-Output "AI Progress Tracker actif (icône dans la zone de notification) - lancer les commandes longues via '$track -Name <nom> -Command <commande>'"
    return
}

$up = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if (-not $up) {
    Start-Process $shell -WindowStyle Hidden -WorkingDirectory $PSScriptRoot `
        -ArgumentList '-NoProfile', '-File', ('"' + (Join-Path $PSScriptRoot 'Start-Dashboard.ps1') + '"'), '-Port', $Port
    Start-Sleep -Milliseconds 800
}
Write-Output "AI Progress Tracker actif : http://localhost:$Port/ - lancer les commandes longues via '$track -Name <nom> -Command <commande>'"
