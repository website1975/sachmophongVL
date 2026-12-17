@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Ebook HTML Reader - Offline & Online Server

set PORT=8765
echo ============================================================
echo   SACH MO PHONG HTML - EBOOK FLIPBOOK READER (OFFLINE/ONLINE)
echo   Dang khoi dong may chu cuc bo tai http://127.0.0.1:%PORT%
echo   Nhan Ctrl+C hoac dong cua so nay khi ban doc xong.
echo ============================================================
echo.

start "" "http://127.0.0.1:%PORT%/index.html"

where python >nul 2>nul
if %errorlevel%==0 (
    python -m http.server %PORT% --bind 127.0.0.1
    goto :eof
)

where py >nul 2>nul
if %errorlevel%==0 (
    py -m http.server %PORT% --bind 127.0.0.1
    goto :eof
)

echo Khong tim thay Python, dang dung Node/PowerShell fallback...
where node >nul 2>nul
if %errorlevel%==0 (
    npx --yes serve -l %PORT% .
    goto :eof
)

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$listener = New-Object System.Net.HttpListener; $listener.Prefixes.Add('http://127.0.0.1:%PORT%/'); $listener.Start(); " ^
  "$mime = @{ '.html'='text/html; charset=utf-8'; '.htm'='text/html; charset=utf-8'; '.js'='application/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.svg'='image/svg+xml'; '.json'='application/json'; '.webmanifest'='application/manifest+json'; '.woff2'='font/woff2'; '.png'='image/png'; '.jpg'='image/jpeg' }; " ^
  "Write-Host 'PowerShell HTTP Server running on http://127.0.0.1:%PORT%/'; " ^
  "while ($listener.IsListening) { " ^
  "  $ctx = $listener.GetContext(); $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/')); if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' }; " ^
  "  $path = Join-Path (Get-Location) $rel.Replace('/', '\'); " ^
  "  if (Test-Path $path -PathType Leaf) { " ^
  "    $ext = [IO.Path]::GetExtension($path).ToLower(); $ctx.Response.ContentType = if ($mime[$ext]) { $mime[$ext] } else { 'application/octet-stream' }; " ^
  "    $bytes = [IO.File]::ReadAllBytes($path); $ctx.Response.ContentLength64 = $bytes.Length; $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length); " ^
  "  } else { $ctx.Response.StatusCode = 404; }; $ctx.Response.Close(); " ^
  "}"
