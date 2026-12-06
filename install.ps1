$ErrorActionPreference = "Stop"

$Repo = "sanzekai/sam-remake"
$InstallDir = Join-Path $env:USERPROFILE ".local\bin"
$ExePath = Join-Path $InstallDir "sam-remake.exe"

if (-not (Test-Path $InstallDir)) {
    New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
}

Write-Host "Checking latest GitHub release for $Repo..."
$ReleaseUrl = $null
try {
    $Release = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest" -UseBasicParsing
    $Asset = $Release.assets | Where-Object { $_.name -match "\.exe$" } | Select-Object -First 1
    if ($Asset) {
        $ReleaseUrl = $Asset.browser_download_url
    }
} catch {
    $ReleaseUrl = $null
}

if ($ReleaseUrl) {
    Write-Host "Downloading release binary from $ReleaseUrl..."
    Invoke-WebRequest -Uri $ReleaseUrl -OutFile $ExePath -UseBasicParsing
    Write-Host "Installed sam-remake.exe to $ExePath"
} else {
    Write-Host "No pre-built Windows release found. Falling back to building from source..."
    foreach ($cmd in @("git", "go", "node", "wails")) {
        if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
            throw "'$cmd' is required to build from source. Please install it first."
        }
    }

    $TmpDir = Join-Path $env:TEMP ("sam-remake-" + [guid]::NewGuid().ToString("N"))
    try {
        git clone --depth 1 "https://github.com/$Repo.git" $TmpDir
        Push-Location $TmpDir
        wails build -clean
        Copy-Item "build\bin\sam-remake.exe" $ExePath -Force
        Pop-Location
        Write-Host "Built and installed sam-remake.exe to $ExePath"
    } finally {
        if (Test-Path $TmpDir) {
            Remove-Item -Recurse -Force $TmpDir -ErrorAction SilentlyContinue
        }
    }
}

$UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($UserPath -notlike "*$InstallDir*") {
    [Environment]::SetEnvironmentVariable("Path", "$UserPath;$InstallDir", "User")
    Write-Host "Added $InstallDir to your User PATH. Restart your terminal to run 'sam-remake' directly."
}
