<#
.SYNOPSIS
  Lance une commande et publie sa progression dans state\<id>.json (lu par l'app AI Progress Tracker
  et par le tableau de bord). La sortie complète est écrite dans state\<id>.log.

.EXAMPLE
  .\Track-Run.ps1 -Name "Demo" -Command '1..10 | % { "Etape $_/10"; Start-Sleep 1 }'
  .\Track-Run.ps1 -Name "Copie" -Command 'robocopy C:\src D:\dst /E' -TotalLines 500
#>
param(
    [Parameter(Mandatory)][string]$Name,
    [Parameter(Mandatory)][string]$Command,
    [int]$TotalLines = 0,          # si le nombre de lignes de sortie attendu est connu
    [string]$Cwd = '',             # dossier de travail (défaut : dossier courant)
    [string]$Project = '',         # nom du projet (défaut : racine git ou nom du dossier)
    [string]$StateDir = (Join-Path $PSScriptRoot 'state')
)

if ($Cwd) { Set-Location -LiteralPath $Cwd }
$Cwd = (Get-Location).ProviderPath

if (-not $Project) {
    $root = $null
    try { $root = (& git -C $Cwd rev-parse --show-toplevel 2>$null) } catch {}
    $Project = if ($root -and $LASTEXITCODE -eq 0) { Split-Path -Leaf $root } else { Split-Path -Leaf $Cwd }
    if (-not $Project) { $Project = $Cwd }
}

New-Item -ItemType Directory -Force $StateDir | Out-Null
$id    = '{0:yyyyMMdd-HHmmss}-{1}' -f (Get-Date), (Get-Random -Maximum 9999)
$file  = Join-Path $StateDir "$id.json"
$logFile = Join-Path $StateDir "$id.log"
$log   = [System.IO.StreamWriter]::new($logFile, $true, [System.Text.UTF8Encoding]::new($false))
$log.AutoFlush = $true
$start = Get-Date
$tail  = [System.Collections.Generic.Queue[string]]::new()
$state = [ordered]@{
    id = $id; name = $Name; command = $Command; pid = $PID
    cwd = $Cwd; project = $Project; log = "$id.log"; totalLines = $TotalLines
    status = 'running'; percent = $null; detail = ''; lines = 0
    started = $start.ToString('o'); updated = $start.ToString('o'); ended = $null
    elapsed = 0; eta = $null; exitCode = $null; tail = @()
}

function Save-State {
    $state.updated = (Get-Date).ToString('o')
    $state.elapsed = [int]((Get-Date) - $start).TotalSeconds
    $state.tail    = @($tail)
    $tmp = "$file.tmp"
    # UTF-8 sans BOM (Windows PowerShell 5.1 en ajouterait un avec -Encoding UTF8, illisible par l'app)
    [IO.File]::WriteAllText($tmp, ($state | ConvertTo-Json -Depth 4), [Text.UTF8Encoding]::new($false))
    Move-Item -Path $tmp -Destination $file -Force
}

# Règles d'extraction : la première qui correspond gagne.
function Get-Progress([string]$line) {
    if ($line -match '(\d{1,3}(?:[.,]\d+)?)\s*%') {
        $p = [double]($Matches[1] -replace ',', '.')
        if ($p -le 100) { return $p }
    }
    if ($line -match '[\[\(]\s*(\d+)\s*/\s*(\d+)\s*[\]\)]' -or
        $line -match '\b(\d+)\s+(?:of|sur)\s+(\d+)\b') {
        $n = [double]$Matches[1]; $t = [double]$Matches[2]
        if ($t -gt 0 -and $n -le $t) { return [math]::Round(100 * $n / $t, 1) }
    }
    return $null
}

Save-State
$global:LASTEXITCODE = 0
$lastSave = [datetime]::MinValue
try {
    & ([scriptblock]::Create($Command)) 2>&1 | ForEach-Object {
        # une "ligne" peut contenir des \r (barres de progression) : on les découpe
        foreach ($l in ("$_" -split "[`r`n]+")) {
            if ([string]::IsNullOrWhiteSpace($l)) { continue }
            Write-Host $l
            $log.WriteLine($l)
            $state.lines++
            $tail.Enqueue($l); while ($tail.Count -gt 8) { [void]$tail.Dequeue() }
            $state.detail = $l.Trim()
            $p = Get-Progress $l
            if ($null -eq $p -and $TotalLines -gt 0) {
                $p = [math]::Min(99, [math]::Round(100 * $state.lines / $TotalLines, 1))
            }
            if ($null -ne $p) {
                $state.percent = $p
                $secs = ((Get-Date) - $start).TotalSeconds
                $state.eta = if ($p -gt 0 -and $p -lt 100) { [int]($secs * (100 - $p) / $p) } else { $null }
            }
            # au plus ~5 écritures par seconde pour les commandes très bavardes
            if (((Get-Date) - $lastSave).TotalMilliseconds -ge 200) { Save-State; $lastSave = Get-Date }
        }
    }
    $code = $LASTEXITCODE
    $state.status = if ($code -eq 0 -or $null -eq $code) { 'done' } else { 'failed' }
    $state.exitCode = $code
} catch {
    $state.status = 'failed'; $state.exitCode = 1
    $state.detail = $_.Exception.Message
    $log.WriteLine("ERREUR : $($_.Exception.Message)")
} finally {
    $log.Dispose()
}
if ($state.status -eq 'done') { $state.percent = 100; $state.eta = 0 }
$state.ended = (Get-Date).ToString('o')
Save-State
