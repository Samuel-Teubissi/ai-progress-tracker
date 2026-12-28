<#
 Incrémente la version de AI Progress Tracker à chaque étape et la consigne dans CHANGELOG.md.
 Usage : .\bump-version.ps1 -Version 1.4.0 -Note "Ce qui change"
 Met à jour : tauri.conf.json, Cargo.toml, la version de démo de ui\app.js, CHANGELOG.md.
#>
param([Parameter(Mandatory)][string]$Version, [Parameter(Mandatory)][string]$Note, [string]$Statut = 'en prévisualisation')
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Edit-File($path, $pattern, $replacement) {
  $t = [IO.File]::ReadAllText($path, $utf8)
  $n = [regex]::Replace($t, $pattern, $replacement, 1)
  [IO.File]::WriteAllText($path, $n, $utf8)
}
Edit-File "$root\src-tauri\tauri.conf.json" '"version":\s*"[^"]+"' ('"version": "' + $Version + '"')
Edit-File "$root\src-tauri\Cargo.toml" '(?m)^version\s*=\s*"[^"]+"' ('version = "' + $Version + '"')
Edit-File "$root\ui\app.js" "DEMO_VERSION = '[^']+'" ("DEMO_VERSION = '" + $Version + "'")
$log = "$root\CHANGELOG.md"
$entry = "## $Version — $(Get-Date -Format 'yyyy-MM-dd') ($Statut)`n$Note`n`n"
$old = if (Test-Path $log) { [IO.File]::ReadAllText($log, $utf8) } else { "# AI Progress Tracker — journal des versions`n`n" }
$old = $old -replace "`r`n", "`n"
$head, $rest = $old -split "`n`n", 2
[IO.File]::WriteAllText($log, "$head`n`n$entry$rest", $utf8)
Write-Host "Version $Version enregistrée."
