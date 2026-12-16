# Aetheris local stack setup for Windows. Run in PowerShell from this folder:
#   powershell -ExecutionPolicy Bypass -File .\setup.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host "Install Docker Desktop first: https://www.docker.com/products/docker-desktop/ then run this again." -ForegroundColor Yellow; exit 1
}
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "Install Git first: https://git-scm.com/download/win then run this again." -ForegroundColor Yellow; exit 1
}

# 1. Secrets for this PC (.env is never committed).
if (-not (Test-Path .env)) {
  $key = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 40 | ForEach-Object { [char]$_ })
  $token = Read-Host "Paste your Cloudflare Tunnel token (Zero Trust > Networks > Tunnels > your tunnel > Docker command, the long value after --token)"
  "AC_API_KEY=$key`nTUNNEL_TOKEN=$token" | Set-Content -Encoding ascii .env
  Write-Host "Created .env with a new AC_API_KEY." -ForegroundColor Green
}

# 2. Firecrawl at its latest release tag (self-hosted, no credits).
$tag = (Invoke-RestMethod https://api.github.com/repos/firecrawl/firecrawl/releases/latest).tag_name
if (-not (Test-Path firecrawl)) { git clone --depth 1 --branch $tag https://github.com/firecrawl/firecrawl.git firecrawl }
Push-Location firecrawl
if ((Test-Path .env.example) -and -not (Test-Path .env)) { Copy-Item .env.example .env }
if (Test-Path .env) {
  $envText = Get-Content .env -Raw
  if ($envText -match "(?m)^USE_DB_AUTHENTICATION=") { $envText = $envText -replace "(?m)^USE_DB_AUTHENTICATION=.*$", "USE_DB_AUTHENTICATION=false" } else { $envText += "`nUSE_DB_AUTHENTICATION=false`n" }
  Set-Content -Encoding ascii .env $envText
}
docker compose up -d --build
Pop-Location

# 3. Adapter, tunnel and ChangeDetection.io.
docker compose up -d

$k = (Get-Content .env | Where-Object { $_ -like "AC_API_KEY=*" }) -replace "^AC_API_KEY=", ""
Write-Host ""
Write-Host "Running. Now add two secrets to the MindPrint Lovable project (Cloud > Secrets):" -ForegroundColor Cyan
Write-Host "  AC_CRAWL_BASE_URL = https://<the public hostname you gave the tunnel>"
Write-Host "  AC_API_KEY        = $k"
Write-Host "Check it: curl.exe -X POST https://<hostname>/v1/scrape -H `"Authorization: Bearer $k`" -d `"{\`"url\`":\`"https://example.com\`"}`""
Write-Host "ChangeDetection.io: http://localhost:5000"
