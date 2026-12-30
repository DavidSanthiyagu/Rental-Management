param(
    [Parameter(Mandatory = $false)]
    [string]$CommitMessage,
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
    $sourceBranch = (& git rev-parse --abbrev-ref HEAD).Trim()

    if ($sourceBranch -eq "HEAD") {
        throw "You are in a detached HEAD state. Please checkout a branch first."
    }

    if ($sourceBranch -eq $TargetBranch) {
        throw "You are currently on '$TargetBranch'. Please switch to a feature branch before running this script."
    }

    Write-Host "Detected current branch: '$sourceBranch' -> target: '$TargetBranch'" -ForegroundColor Green

    # Stage all changes
    Invoke-Git @("add", "-A")
    Invoke-Git @("status", "--short")

    # Commit only if there are staged changes
    & git diff --cached --quiet
    if ($LASTEXITCODE -ne 0) {
        if ([string]::IsNullOrWhiteSpace($CommitMessage)) {
            $CommitMessage = Read-Host "Enter commit message"
        }
        if ([string]::IsNullOrWhiteSpace($CommitMessage)) {
            throw "Commit message cannot be empty."
        }
        Invoke-Git @("commit", "-m", $CommitMessage)
    } else {
        Write-Host "No staged changes to commit." -ForegroundColor Yellow
    }

    # Push current branch
    Invoke-Git @("push", "-u", "origin", $sourceBranch)

    # Checkout target branch, pull latest, merge, and push
    Invoke-Git @("checkout", $TargetBranch)
    Invoke-Git @("pull", "origin", $TargetBranch)
    Invoke-Git @("merge", $sourceBranch)
    Invoke-Git @("push", "origin", $TargetBranch)

    # Switch back to original branch
    Invoke-Git @("checkout", $sourceBranch)

    Write-Host "`nDone! '$sourceBranch' merged into '$TargetBranch', and switched back to '$sourceBranch'." -ForegroundColor Green
}
finally {
    Pop-Location
}
