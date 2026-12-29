param(
    [string]$TargetBranch = "Master"
)

$ErrorActionPreference = "Stop"

# Locate GitExtensions executable
$gitExCmd = Get-Command "GitExtensions.exe" -ErrorAction SilentlyContinue
if ($gitExCmd) {
    $gitEx = $gitExCmd.Source
} else {
    $candidates = @(
        "C:\Program Files\GitExtensions\GitExtensions.exe",
        "C:\Program Files (x86)\GitExtensions\GitExtensions.exe"
    )
    $gitEx = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}

if (-not $gitEx) {
    throw "GitExtensions.exe not found. Please install GitExtensions or add it to PATH."
}

function Invoke-GitEx {
    param([string[]]$Arguments)
    Write-Host "> GitExtensions $($Arguments -join ' ')" -ForegroundColor Cyan
    Start-Process -FilePath $gitEx -ArgumentList $Arguments -Wait
}

$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot

try {
    $sourceBranch = (& git rev-parse --abbrev-ref HEAD).Trim()

    if ($sourceBranch -eq "HEAD") {
        throw "You are in a detached HEAD state. Please checkout a branch first."
    }

    if ($sourceBranch -eq $TargetBranch) {
        throw "You are currently on '$TargetBranch'. Please switch to a feature branch before running this script."
    }

    Write-Host "Detected current branch: '$sourceBranch' -> target: '$TargetBranch'" -ForegroundColor Green

    # 1. Commit changes on current branch via GitExtensions UI
    Invoke-GitEx @("commit")

    # 2. Push current branch via GitExtensions UI
    Invoke-GitEx @("push")

    # 3. Checkout target branch via GitExtensions UI
    Invoke-GitEx @("checkout", $TargetBranch)

    # 4. Pull latest target branch via GitExtensions UI
    Invoke-GitEx @("pull")

    # 5. Merge original branch into target branch via GitExtensions UI
    Invoke-GitEx @("merge", $sourceBranch)

    # 6. Push target branch via GitExtensions UI
    Invoke-GitEx @("push")

    # 7. Switch back to the original branch via GitExtensions UI
    Invoke-GitEx @("checkout", $sourceBranch)

    # 8. Open GitExtensions browse view to inspect final history
    Start-Process -FilePath $gitEx -ArgumentList @("browse")

    Write-Host "`nDone! '$sourceBranch' merged into '$TargetBranch', and switched back to '$sourceBranch'." -ForegroundColor Green
}
finally {
    Pop-Location
}
