<#
.SYNOPSIS
  Serveur local (http://localhost:8765) : sert dashboard.html et /api/tasks.
#>
param(
    [int]$Port = 8765,
    [string]$StateDir = (Join-Path $PSScriptRoot 'state')
)

New-Item -ItemType Directory -Force $StateDir | Out-Null
$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Tableau de bord : http://localhost:$Port/  (Ctrl+C pour arrêter)"

function Get-Tasks {
    $tasks = foreach ($f in Get-ChildItem $StateDir -Filter *.json -ErrorAction SilentlyContinue) {
        try { $t = Get-Content $f.FullName -Raw -Encoding UTF8 | ConvertFrom-Json } catch { continue }
        # tâche "running" dont le processus a disparu => interrompue
        if ($t.status -eq 'running' -and -not (Get-Process -Id $t.pid -ErrorAction SilentlyContinue)) {
            $t.status = 'interrupted'
        }
        $t
    }
    @($tasks | Sort-Object started -Descending)
}

$stopRequested = $false
try {
    while ($listener.IsListening) {
        $ctx = $listener.GetContext()
        $path = $ctx.Request.Url.AbsolutePath
        try {
            if ($path -eq '/api/tasks') {
                $json = ConvertTo-Json -InputObject (Get-Tasks) -Depth 5
                if (-not $json) { $json = '[]' }
                $bytes = [Text.Encoding]::UTF8.GetBytes($json)
                $ctx.Response.ContentType = 'application/json; charset=utf-8'
            } elseif ($path -eq '/api/clear' -and $ctx.Request.HttpMethod -eq 'POST') {
                foreach ($t in Get-Tasks) {
                    if ($t.status -ne 'running') { Remove-Item (Join-Path $StateDir "$($t.id).json") -Force -ErrorAction SilentlyContinue }
                }
                $bytes = [Text.Encoding]::UTF8.GetBytes('{"ok":true}')
                $ctx.Response.ContentType = 'application/json'
            } elseif ($path -eq '/api/stop' -and $ctx.Request.HttpMethod -eq 'POST') {
                $stopRequested = $true
                $bytes = [Text.Encoding]::UTF8.GetBytes('{"ok":true}')
                $ctx.Response.ContentType = 'application/json'
            } elseif ($path -eq '/' -or $path -eq '/index.html') {
                $bytes = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot 'dashboard.html'))
                $ctx.Response.ContentType = 'text/html; charset=utf-8'
            } else {
                $ctx.Response.StatusCode = 404; $bytes = @()
            }
            $ctx.Response.Headers.Add('Cache-Control', 'no-store')
            $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
        } catch { $ctx.Response.StatusCode = 500 }
        finally { $ctx.Response.Close() }
        if ($stopRequested) { break }
    }
} finally { $listener.Stop() }
