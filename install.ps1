<#
.SYNOPSIS
  Installe, met à jour ou désinstalle AI Progress Tracker (un seul script, compatible Windows PowerShell 5.1).

.DESCRIPTION
  Télécharge la dernière Release GitHub (zip d'environ 2 Mo : exécutable + scripts), l'installe dans
  %LOCALAPPDATA%\ProgressTracker sans droits administrateur et branche Claude Code (hook SessionStart
  et bloc d'instructions dans ~/.claude/CLAUDE.md). Relancé plus tard, il met à jour l'installation en
  conservant l'historique (state\) et les paramètres (settings.json).

.EXAMPLE
  # Installation ou mise à jour depuis un clone du dépôt
  .\install.ps1
.EXAMPLE
  # Sans clone (Git non requis)
  irm https://raw.githubusercontent.com/Samuel-Teubissi/ai-progress-tracker/main/install.ps1 | iex
.EXAMPLE
  .\install.ps1 -Check       # recherche silencieuse (au plus 1 fois / 24 h), utilisée par le hook
  .\install.ps1 -Uninstall   # désinstallation complète (-KeepData pour garder l'historique)
#>
param(
    [string]$Repo    = 'Samuel-Teubissi/ai-progress-tracker',
    [string]$Dir     = (Join-Path $env:LOCALAPPDATA 'ProgressTracker'),
    [string]$Version = '',        # tag précis (ex. v1.6.4) ; vide = dernière Release
    [switch]$Check,               # mode silencieux et espacé pour la mise à jour automatique
    [switch]$Force,               # réinstalle même si la version est identique
    [switch]$NoClaude,            # ne touche pas à la configuration de Claude Code
    [string]$Zip     = '',        # installation hors ligne depuis un zip de Release local
    [string]$ClaudeDir = (Join-Path $HOME '.claude'),
    [switch]$Uninstall,
    [switch]$KeepData
)
$ErrorActionPreference = 'Stop'
$ProgressPreference    = 'SilentlyContinue'   # Invoke-WebRequest est très lent avec la barre de progression
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Exe        = Join-Path $Dir 'bin\ProgressTracker.exe'
$InfoFile   = Join-Path $Dir 'install.json'
$HookMarker = 'Ensure-Dashboard.ps1'
$MdStart    = '<!-- ai-progress-tracker:start -->'
$MdEnd      = '<!-- ai-progress-tracker:end -->'

function Say([string]$m) { if (-not $Check) { Write-Host $m } }

# Le dépôt mémorisé à l'installation prime sur la valeur par défaut.
if (-not $PSBoundParameters.ContainsKey('Repo') -and (Test-Path $InfoFile)) {
    try { $r = (Get-Content $InfoFile -Raw | ConvertFrom-Json).repo; if ($r) { $Repo = $r } } catch {}
}

# ------------------------------------------------------------ utilitaires

function Stop-App {
    $procs = @(Get-Process -Name ProgressTracker -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -and $_.Path.StartsWith($Dir, [StringComparison]::OrdinalIgnoreCase) })
    foreach ($p in $procs) { $p.Kill(); $p.WaitForExit(5000) | Out-Null }
    return ($procs.Count -gt 0)
}

function Read-Json([string]$path) {
    if (-not (Test-Path $path)) { return $null }
    $raw = Get-Content $path -Raw -Encoding UTF8
    if (-not $raw.Trim()) { return $null }
    return ($raw | ConvertFrom-Json)
}

function Write-Utf8([string]$path, [string]$text) {
    [IO.File]::WriteAllText($path, $text, [Text.UTF8Encoding]::new($false))
}

function Get-Release {
    $api = if ($Version) { "https://api.github.com/repos/$Repo/releases/tags/$Version" }
           else          { "https://api.github.com/repos/$Repo/releases/latest" }
    try {
        return Invoke-RestMethod $api -Headers @{ 'User-Agent' = 'ai-progress-tracker-installer' } -TimeoutSec 15
    } catch {
        # Dépôt privé : on passe par la CLI GitHub si elle est connectée.
        if (Get-Command gh -ErrorAction SilentlyContinue) {
            $tag = if ($Version) { $Version } else { '' }
            $json = & gh release view $tag --repo $Repo --json tagName,assets 2>$null
            if ($LASTEXITCODE -eq 0 -and $json) {
                $r = $json | ConvertFrom-Json
                return [pscustomobject]@{ tag_name = $r.tagName; private = $true
                    assets = @($r.assets | ForEach-Object { [pscustomobject]@{ name = $_.name; browser_download_url = $_.url } }) }
            }
        }
        throw "Release introuvable pour $Repo ($($_.Exception.Message))"
    }
}

function Save-Asset($release, [string]$name, [string]$dest) {
    if ($release.PSObject.Properties['private']) {
        & gh release download $release.tag_name --repo $Repo --pattern $name --dir (Split-Path $dest) --clobber
        if ($LASTEXITCODE -ne 0) { throw "Téléchargement de $name impossible" }
        return
    }
    $a = $release.assets | Where-Object name -eq $name | Select-Object -First 1
    if (-not $a) { throw "Fichier $name absent de la Release $($release.tag_name)" }
    Invoke-WebRequest $a.browser_download_url -OutFile $dest -UseBasicParsing -TimeoutSec 120
}

# ------------------------------------------------------------ Claude Code

function Set-ClaudeIntegration([bool]$enable) {
    New-Item -ItemType Directory -Force $ClaudeDir | Out-Null

    # 1. Hook SessionStart : démarre l'app et lance la recherche de mise à jour.
    $settingsPath = Join-Path $ClaudeDir 'settings.json'
    $s = Read-Json $settingsPath
    if (-not $s) { $s = [pscustomobject]@{} }
    if (-not $s.PSObject.Properties['hooks']) { $s | Add-Member hooks ([pscustomobject]@{}) }
    $groups = @()
    if ($s.hooks.PSObject.Properties['SessionStart']) { $groups = @($s.hooks.SessionStart) }
    # retire nos anciennes entrées, garde le reste
    $groups = @($groups | ForEach-Object {
        $_.hooks = @($_.hooks | Where-Object { "$($_.command)" -notlike "*$HookMarker*" }); $_
    } | Where-Object { $_.hooks.Count -gt 0 })
    if ($enable) {
        $cmd = 'powershell -NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $Dir $HookMarker) + '"'
        $groups += [pscustomobject]@{ hooks = @([pscustomobject]@{ type = 'command'; command = $cmd }) }
    }
    if ($groups.Count) { $s.hooks | Add-Member SessionStart $groups -Force }
    elseif ($s.hooks.PSObject.Properties['SessionStart']) { $s.hooks.PSObject.Properties.Remove('SessionStart') }
    if (Test-Path $settingsPath) { Copy-Item $settingsPath "$settingsPath.bak" -Force }
    Write-Utf8 $settingsPath ($s | ConvertTo-Json -Depth 20)

    # 2. Bloc d'instructions dans CLAUDE.md, délimité pour pouvoir être remplacé ou retiré.
    $mdPath = Join-Path $ClaudeDir 'CLAUDE.md'
    $md = if (Test-Path $mdPath) { "$(Get-Content $mdPath -Raw -Encoding UTF8)" } else { '' }
    $md = [regex]::Replace($md, "(?s)\r?\n?$([regex]::Escape($MdStart)).*?$([regex]::Escape($MdEnd))\r?\n?", "`n")
    if ($enable) {
        $track = Join-Path $Dir 'Track-Run.ps1'
        $block = @"
$MdStart
## AI Progress Tracker (suivi des processus)
L'app AI Progress Tracker (icône dans la zone de notification) affiche les tâches suivies ; elle démarre à chaque session Claude.
Pour toute commande PowerShell longue (build, installation, téléchargement, conversion, tests, scripts > ~10 s), la lancer via le wrapper :
``& '$track' -Name '<nom court explicite>' -Command '<commande>'``
Options : -TotalLines N (nombre de lignes attendu), -Cwd, -Project. Les commandes courtes se lancent normalement.
Le nom (-Name) est une phrase courte qui dit ce que fait la tâche (ex. « Installation des dépendances npm du site »).
$MdEnd
"@
        $md = $md.TrimEnd() + "`n`n" + $block + "`n"
    }
    Write-Utf8 $mdPath ($md.TrimStart())
}

# ------------------------------------------------------------ désinstallation

if ($Uninstall) {
    Stop-App | Out-Null
    $run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
    (Get-Item $run).GetValueNames() | Where-Object { "$((Get-ItemProperty $run).$_)" -like "*$Exe*" } |
        ForEach-Object { Remove-ItemProperty $run -Name $_ }
    Remove-Item 'HKCU:\Software\Classes\AppUserModelId\dev.progresstracker.app' -Recurse -ErrorAction SilentlyContinue
    Set-ClaudeIntegration $false
    if ($KeepData) {
        Get-ChildItem $Dir -Exclude state, settings.json -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force
        Write-Host "AI Progress Tracker désinstallé (historique conservé dans $Dir)."
    } else {
        Remove-Item $Dir -Recurse -Force -ErrorAction SilentlyContinue
        Write-Host 'AI Progress Tracker désinstallé.'
    }
    return
}

# ------------------------------------------------------------ installation / mise à jour

if ($Check) {
    # au plus une vérification par 24 h ; aucune erreur ne doit remonter dans la session Claude
    $stamp = Join-Path $Dir '.last-check'
    if ((Test-Path $stamp) -and ((Get-Date) - (Get-Item $stamp).LastWriteTime).TotalHours -lt 24) { return }
    New-Item -ItemType File -Force $stamp | Out-Null
    $ErrorActionPreference = 'SilentlyContinue'
    trap { return }
}

if ([Environment]::OSVersion.Version.Major -lt 10 -or -not [Environment]::Is64BitOperatingSystem) {
    throw 'AI Progress Tracker nécessite Windows 10 ou 11 en 64 bits.'
}
$wv2 = 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
$hasWebView = (Test-Path "HKLM:\SOFTWARE\WOW6432Node\$($wv2.Substring(9))") -or (Test-Path "HKLM:\$wv2") -or (Test-Path "HKCU:\$wv2")
if (-not $hasWebView) {
    Say 'Attention : WebView2 Runtime introuvable. Installez-le avec : winget install Microsoft.EdgeWebView2Runtime'
}

$installed = if (Test-Path (Join-Path $Dir 'VERSION')) { (Get-Content (Join-Path $Dir 'VERSION') -Raw).Trim() } else { '' }
if ($Zip) {
    $Zip = (Resolve-Path $Zip).Path
    $latest = [regex]::Match((Split-Path $Zip -Leaf), 'ai-progress-tracker-(.+)\.zip$').Groups[1].Value
    if (-not $latest) { throw "Nom de zip inattendu : $Zip (attendu ai-progress-tracker-<version>.zip)" }
} else {
    $release = Get-Release
    $latest  = $release.tag_name.TrimStart('v')
}
if ($installed -eq $latest -and -not $Force) {
    Say "AI Progress Tracker $installed est déjà à jour ($Dir)."
    return
}

if ($installed) { Say "Mise à jour de AI Progress Tracker : $installed -> $latest..." }
else             { Say "Installation de AI Progress Tracker $latest..." }
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("pt-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $tmp | Out-Null
try {
    $zipName = "ai-progress-tracker-$latest.zip"
    if ($Zip) {
        $zip = $Zip; $sumFile = "$Zip.sha256"
    } else {
        $zip = Join-Path $tmp $zipName
        Save-Asset $release $zipName $zip
        # Intégrité : la Release publie l'empreinte SHA-256 du zip.
        $sumFile = Join-Path $tmp "$zipName.sha256"
        Save-Asset $release "$zipName.sha256" $sumFile
    }
    $expected = ((Get-Content $sumFile -Raw).Trim() -split '\s+')[0]
    $actual   = (Get-FileHash $zip -Algorithm SHA256).Hash
    if ($expected -ne $actual) { throw "Empreinte SHA-256 incorrecte pour $zipName : téléchargement corrompu." }

    $unz = Join-Path $tmp 'files'
    Expand-Archive $zip $unz -Force
    $wasRunning = Stop-App
    New-Item -ItemType Directory -Force $Dir | Out-Null
    # state\ et settings.json ne sont pas dans le zip : l'historique et les réglages sont conservés.
    Copy-Item (Join-Path $unz '*') $Dir -Recurse -Force
    Write-Utf8 $InfoFile (@{ repo = $Repo; version = $latest; updated = (Get-Date).ToString('o') } | ConvertTo-Json)
} finally {
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}

if (-not $installed -and -not $NoClaude) { Set-ClaudeIntegration $true }

if (-not $installed -or $wasRunning) {
    Start-Process -FilePath $Exe -WorkingDirectory $Dir
}
if ($Check) {
    # notification discrète de la mise à jour effectuée
    try {
        Add-Type -AssemblyName System.Windows.Forms
        $n = New-Object System.Windows.Forms.NotifyIcon
        $n.Icon = [Drawing.Icon]::ExtractAssociatedIcon($Exe); $n.Visible = $true
        $n.ShowBalloonTip(5000, 'AI Progress Tracker', "Mis à jour en version $latest", 'Info')
        Start-Sleep 6; $n.Dispose()
    } catch {}
}
Say "AI Progress Tracker $latest installé dans $Dir."
if (-not $installed -and -not $NoClaude) { Say 'Claude Code configuré : hook SessionStart et bloc dans ~/.claude/CLAUDE.md (redémarrez la session Claude).' }
