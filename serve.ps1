# Simple PowerShell HTTP server for Marginalia
# Run: powershell -ExecutionPolicy Bypass -File serve.ps1
# Then open: http://localhost:3000

$port = 3000
$root = $PSScriptRoot

# Auto-generate js/config.js from .env if it exists
$envPath = Join-Path $root ".env"
$configPath = Join-Path $root "js\config.js"

if (Test-Path $envPath) {
  $envVars = @{}
  Get-Content $envPath | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
      $parts = $line.Split("=", 2)
      $envVars[$parts[0].Trim()] = $parts[1].Trim()
    }
  }

  $url = $envVars["SUPABASE_URL"]
  $key = $envVars["SUPABASE_ANON_KEY"]

  if ($url -and $key) {
    $configContent = @"
// ============================================================
//  config.js — Supabase credentials + shared client instance
//  Auto-generated from .env by serve.ps1
// ============================================================

export const SUPABASE_URL  = '$url';
export const SUPABASE_ANON_KEY = '$key';

const { createClient } = supabase;
export const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
"@
    Set-Content -Path $configPath -Value $configContent
    Write-Host "  Successfully synced js/config.js with .env variables!" -ForegroundColor DarkGreen
  }
}

$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://localhost:$port/")
$listener.Start()

Write-Host ""
Write-Host "  Marginalia is running!" -ForegroundColor Green
Write-Host "  Open: http://localhost:$port" -ForegroundColor Cyan
Write-Host "  Press Ctrl+C to stop." -ForegroundColor Gray
Write-Host ""

$mimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".json" = "application/json"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
  ".svg"  = "image/svg+xml"
  ".ico"  = "image/x-icon"
  ".sql"  = "text/plain"
  ".md"   = "text/plain"
}

while ($listener.IsListening) {
  $ctx      = $listener.GetContext()
  $req      = $ctx.Request
  $resp     = $ctx.Response
  $urlPath  = $req.Url.AbsolutePath

  # Default to index.html for /
  if ($urlPath -eq "/") { $urlPath = "/index.html" }

  $filePath = Join-Path $root ($urlPath.TrimStart("/").Replace("/", "\"))

  if (Test-Path $filePath -PathType Leaf) {
    $ext         = [System.IO.Path]::GetExtension($filePath)
    $mime        = if ($mimeTypes[$ext]) { $mimeTypes[$ext] } else { "application/octet-stream" }
    $bytes       = [System.IO.File]::ReadAllBytes($filePath)
    $resp.ContentType   = $mime
    $resp.ContentLength64 = $bytes.Length
    $resp.StatusCode    = 200
    $resp.OutputStream.Write($bytes, 0, $bytes.Length)
  } else {
    $msg   = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found: $urlPath")
    $resp.StatusCode    = 404
    $resp.ContentType   = "text/plain"
    $resp.ContentLength64 = $msg.Length
    $resp.OutputStream.Write($msg, 0, $msg.Length)
  }

  $resp.OutputStream.Close()
}
