# Jalon quickstart for Windows (PowerShell 5.1+).
#   irm https://raw.githubusercontent.com/maximebertrand-dev/funny/main/scripts/install.ps1 | iex
# Private repository: $env:GITHUB_TOKEN = "<token with repo scope>" first.
# Or simply download jalon-setup-windows-x64.exe from the Releases page and double-click it.
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$repo = "maximebertrand-dev/funny"
$arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { throw "32-bit Windows is not supported." }
$asset = "jalon-setup-windows-$arch.exe"
$binDir = Join-Path $env:LOCALAPPDATA "Programs\Jalon"
$exe = Join-Path $binDir "jalon-setup.exe"

$headers = @{ "User-Agent" = "jalon-install" }
if ($env:GITHUB_TOKEN) { $headers["Authorization"] = "Bearer $env:GITHUB_TOKEN" }

Write-Host "-> Looking for the latest Jalon release ($asset)..."
try {
  $release = Invoke-RestMethod -Headers $headers -Uri "https://api.github.com/repos/$repo/releases/latest"
} catch {
  throw "Could not reach GitHub. If the repository is private, set `$env:GITHUB_TOKEN first."
}
$entry = $release.assets | Where-Object { $_.name -eq $asset } | Select-Object -First 1
if (-not $entry) { throw "No $asset in release $($release.tag_name). See https://github.com/$repo/releases" }

New-Item -ItemType Directory -Force -Path $binDir | Out-Null
Write-Host "-> Downloading $($release.tag_name) to $exe"
$download = $headers.Clone()
$download["Accept"] = "application/octet-stream"
Invoke-WebRequest -Headers $download -Uri $entry.url -OutFile $exe
Unblock-File $exe

# Make `jalon-setup` available in new terminals.
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($userPath -notlike "*$binDir*") {
  [Environment]::SetEnvironmentVariable("Path", "$userPath;$binDir", "User")
  Write-Host "   (added $binDir to your PATH for new terminals)"
}

& $exe @args
