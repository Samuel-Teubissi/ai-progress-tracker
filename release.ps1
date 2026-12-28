<#
.SYNOPSIS
  Prépare (et publie sur demande) une Release de AI Progress Tracker. Réservé au développeur.

.DESCRIPTION
  1. Incrémente la version (app\bump-version.ps1) si -Version est donné.
  2. Compile l'exécutable (tauri build --no-bundle), sauf -SkipBuild.
  3. Assemble dist\ai-progress-tracker-<version>.zip (exe + scripts, ~2 Mo) et son empreinte .sha256.
  4. Avec -Publish : commit, tag v<version>, push, puis « gh release create » avec les deux fichiers.
     Les installations existantes se mettront à jour d'elles-mêmes (au plus 24 h plus tard).

.EXAMPLE
  .\release.ps1 -Version 1.7.0 -Note "Installation via GitHub"            # prépare seulement
  .\release.ps1 -Version 1.7.0 -Note "Installation via GitHub" -Publish   # prépare et publie
  .\release.ps1 -SkipBuild                                                 # re-zippe la version actuelle
#>
param(
    [string]$Version = '',
    [string]$Note = '',
    [switch]$SkipBuild,
    [switch]$Publish
)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$app  = Join-Path $root 'app'

if ($Version) {
    if (-not $Note) { throw '-Note est requis avec -Version (entrée du CHANGELOG).' }
    & (Join-Path $app 'bump-version.ps1') -Version $Version -Note $Note -Statut 'publiée'
}
$Version = ((Get-Content (Join-Path $app 'src-tauri\tauri.conf.json') -Raw | ConvertFrom-Json).version)

$built = Join-Path $app 'src-tauri\target\release\ProgressTracker.exe'
if (-not $SkipBuild) {
    Push-Location $app
    try {
        if (-not (Test-Path 'node_modules')) { npm ci; if ($LASTEXITCODE) { throw 'npm ci a échoué' } }
        npm run build; if ($LASTEXITCODE) { throw 'La compilation a échoué' }
    } finally { Pop-Location }
}
if (-not (Test-Path $built)) { throw "Exécutable introuvable : $built (compilez d'abord)" }

# Fichiers distribués : exactement ce dont l'utilisateur a besoin, rien d'autre.
$name  = "ai-progress-tracker-$Version"
$dist  = Join-Path $root 'dist'
$stage = Join-Path $dist $name
Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force (Join-Path $stage 'bin') | Out-Null
Copy-Item $built (Join-Path $stage 'bin\ProgressTracker.exe')
foreach ($f in 'Track-Run.ps1', 'Ensure-Dashboard.ps1', 'Start-Dashboard.ps1', 'dashboard.html', 'install.ps1', 'LICENSE') {
    Copy-Item (Join-Path $root $f) $stage
}
[IO.File]::WriteAllText((Join-Path $stage 'VERSION'), $Version)

$zip = Join-Path $dist "$name.zip"
Remove-Item $zip -Force -ErrorAction SilentlyContinue
Compress-Archive (Join-Path $stage '*') $zip -CompressionLevel Optimal
$hash = (Get-FileHash $zip -Algorithm SHA256).Hash
[IO.File]::WriteAllText("$zip.sha256", "$hash  $name.zip")
Remove-Item $stage -Recurse -Force
Write-Host ("Paquet prêt : {0} ({1:N1} Mo)" -f $zip, ((Get-Item $zip).Length / 1MB))

if ($Publish) {
    git -C $root add -A
    git -C $root commit -m "Version $Version" | Out-Null
    git -C $root tag "v$Version"
    git -C $root push origin HEAD --tags
    if ($LASTEXITCODE) { throw 'git push a échoué' }
    $notes = if ($Note) { $Note } else { "Version $Version" }
    gh release create "v$Version" $zip "$zip.sha256" --title "AI Progress Tracker $Version" --notes $notes
    if ($LASTEXITCODE) { throw 'gh release create a échoué' }
    Write-Host "Release v$Version publiée."
}
