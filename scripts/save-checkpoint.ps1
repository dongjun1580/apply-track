param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('integration', 'applications', 'documents', 'mail-tracking')]
    [string]$Owner,
    [Parameter(Mandatory = $true)]
    [string]$WorkItem,
    [Parameter(Mandatory = $true)]
    [string]$Summary,
    [Parameter(Mandatory = $true)]
    [string]$Validation,
    [Parameter(Mandatory = $true)]
    [string]$NextAction,
    [string]$RunningCommands = 'None',
    [string]$Blockers = 'None'
)

$ErrorActionPreference = 'Stop'
$Owner = $Owner.ToLowerInvariant()
$repoRoot = git rev-parse --show-toplevel
if ($LASTEXITCODE -ne 0) { throw 'Run this command inside the intended worktree.' }
$branch = git branch --show-current
if ($LASTEXITCODE -ne 0) { throw 'Could not read the current branch.' }
$revision = git rev-parse --short HEAD
if ($LASTEXITCODE -ne 0) { throw 'Could not read the current commit.' }
$changes = git status --short --untracked-files=all
if ($LASTEXITCODE -ne 0) { throw 'Could not read the worktree status.' }
$changedLines = if ($changes) { ($changes | ForEach-Object { '- ' + $_ }) -join "`n" } else { '- No uncommitted changes at the time of capture.' }
$timestamp = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
$content = @"
# Checkpoint: $Owner

- Updated (UTC): $timestamp
- Work item: $WorkItem
- Branch: $branch
- Worktree: $repoRoot
- Existing commit before this checkpoint: $revision

## Progress

$Summary

## Validation

$Validation

## Running commands / sessions

$RunningCommands

## Blockers

$Blockers

## Next action

$NextAction

## Changes before this checkpoint write

$changedLines
"@
$directory = Join-Path $repoRoot 'docs/checkpoints'
[System.IO.Directory]::CreateDirectory($directory) | Out-Null
$destination = Join-Path $directory ($Owner + '.md')
$temporaryPath = Join-Path $directory ($Owner + '.' + [Guid]::NewGuid().ToString('N') + '.tmp')
try {
    [System.IO.File]::WriteAllText($temporaryPath, $content + "`n", (New-Object System.Text.UTF8Encoding($false)))
    if (Test-Path -LiteralPath $destination) {
        [System.IO.File]::Replace($temporaryPath, $destination, [NullString]::Value)
    } else {
        [System.IO.File]::Move($temporaryPath, $destination)
    }
} finally {
    if (Test-Path -LiteralPath $temporaryPath) { Remove-Item -LiteralPath $temporaryPath }
}
Write-Output "Checkpoint saved: docs/checkpoints/$Owner.md"
