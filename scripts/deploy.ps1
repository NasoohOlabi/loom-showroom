# Run from the repository root after testing. No account credentials are stored here.
[CmdletBinding()]
param(
    [string] $Message = "Refresh Nawla catalog",
    [switch] $Deploy
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
if ((Get-Location).Path -ne $Root) {
    throw "Run this command from $Root"
}
$ConfigPath = Join-Path $Root '.local\railway.json'
if (-not (Test-Path -LiteralPath $ConfigPath -PathType Leaf)) {
    throw 'Create .local/railway.json from examples/railway.example.json and verify the intended production target first.'
}
$Config = Get-Content -LiteralPath $ConfigPath -Encoding UTF8 -Raw | ConvertFrom-Json
foreach ($Field in @('WorkspaceId', 'ProjectId', 'ServiceId')) {
    $Id = [guid]::Empty
    if (-not [guid]::TryParseExact($Config.$Field, 'D', [ref]$Id) -or $Id -eq [guid]::Empty) {
        throw "Set $Field in the local Railway configuration."
    }
}
$Domain = [string]$Config.Domain
if ([string]::IsNullOrWhiteSpace($Config.WorkspaceName) -or [string]::IsNullOrWhiteSpace($Config.ProjectName) -or
    $Domain -notmatch '^[a-z0-9][a-z0-9-]*\.up\.railway\.app$') {
    throw 'Set the workspace, project name and assigned Railway service domain.'
}
$WorkspaceId = $Config.WorkspaceId
$ProjectId = $Config.ProjectId
$ServiceId = $Config.ServiceId
$Target = @('--project', $ProjectId, '--service', $ServiceId, '--environment', 'production')
$Cli = '@railway/cli@5.91.2'

function Invoke-NawlaRailwayJson {
    param([string[]] $Arguments)
    $Text = & npx --yes $Cli @Arguments
    if ($LASTEXITCODE -ne 0) { throw 'Railway command failed' }
    $Text | ConvertFrom-Json
}
$Projects = Invoke-NawlaRailwayJson -Arguments @('list', '--json')
$Project = @($Projects | Where-Object {
    $_.workspace.id -eq $WorkspaceId -and $_.workspace.name -eq $Config.WorkspaceName -and
    $_.id -eq $ProjectId -and $_.name -eq $Config.ProjectName
})
if ($Project.Count -ne 1) { throw 'Cannot verify the configured Railway project and workspace' }
$Domains = Invoke-NawlaRailwayJson -Arguments (@('domain', 'list', '--json') + $Target)
$Verified = @($Domains.domains | Where-Object {
    $_.domain -eq $Domain -and $_.type -eq 'service' -and $_.syncStatus -eq 'ACTIVE'
})
if ($Verified.Count -ne 1) { throw 'Unexpected production service address' }

$env:SITE_ORIGIN = "https://$Domain"
& bun run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
& bun run audit:site
if ($LASTEXITCODE -ne 0) { throw 'Static files failed the audit' }

Write-Output "Verified $($Config.ProjectName) in $($Config.WorkspaceName) / production at $Domain"
if (-not $Deploy) {
    Write-Output 'Dry run complete. No upload made.'
    return
}
# A Website can activate without sending the CLI a final build-log event.
if (!$env:RAILWAY_HTTP_TIMEOUT) { $env:RAILWAY_HTTP_TIMEOUT = '600' }
$Upload = Invoke-NawlaRailwayJson -Arguments (@(
    'up', './dist', '--website', '--path-as-root', '--no-gitignore', '--detach', '--json', '--message', $Message
) + $Target)
if ([string]::IsNullOrWhiteSpace($Upload.deploymentId)) { throw 'Railway did not return a deployment ID.' }
$Deadline = [datetime]::UtcNow.AddMinutes(3)
while ($true) {
    $Recent = Invoke-NawlaRailwayJson -Arguments (@('deployment', 'list', '--json', '--limit', '5') + $Target)
    $Release = $Recent | Where-Object { $_.id -eq $Upload.deploymentId }
    if ($Release.status -eq 'SUCCESS') { break }
    if ($Release.status -in @('FAILED', 'CRASHED', 'REMOVED', 'SKIPPED', 'CANCELED', 'CANCELLED')) {
        throw "Website deployment ended in $($Release.status)"
    }
    if ([datetime]::UtcNow -ge $Deadline) { throw 'Website deployment did not reach SUCCESS within three minutes.' }
    Start-Sleep -Seconds 5
}
& bun run audit:live --wait-for-release
if ($LASTEXITCODE -ne 0) { throw 'The upload finished, but the public release could not be verified' }
