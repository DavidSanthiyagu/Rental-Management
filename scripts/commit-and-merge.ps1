params(
    [string]$CommitMessage = "Pivot to PWA: update v6 docs and scaffold web/ staff app",
    [string]$SourceBranch = "Test",
    [string]$TargetBranch = "Master"
)

$ErrorActionPreference = "Stop"

function Invoke-Git {
    param([string[]]$GitArgs)
    Write-Host "> git $($GitArgs -join ' ')" -ForegroundColor Cyan
    & git @GitArgs
    if ($LASTEXITCODE -ne 0) {
        throw "git command failed with exit code $LASTEXITCODE"
    }
}

$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot

try {
    $currentBranch = (& git rev-parse --abbrev-ref HEAD).Trim()
    if ($currentBranch -ne $SourceBranch) {
        throw "Current branch is '$currentBranch'. Please switch to '$SourceBranch' first."
    }

    Invoke-Git @("add", "-A")
    Invoke-Git @("status", "--short")

    # Commit only if there are staged changes
    & git diff --cached --quiet
    if ($LASTEXITCODE -ne 0) {
        Invoke-Git @("commit", "-m", $CommitMessage)
    } else {
        Write-Host "No staged changes to commit." -ForegroundColor Yellow
    }

    Invoke-Git @("push", "-u", "origin", $SourceBranch)

    Invoke-Git @("checkout", $TargetBranch)
    Invoke-Git @("pull", "origin", $TargetBranch)
    Invoke-Git @("merge", $SourceBranch)
    Invoke-Git @("push", "origin", $TargetBranch)

    Write-Host "`nDone! '$SourceBranch' has been merged and pushed to '$TargetBranch'." -ForegroundColor Green
}
finally {
    Pop-Location
}
