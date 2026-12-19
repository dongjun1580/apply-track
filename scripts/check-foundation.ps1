param(
    [int]$FrontendPort = 3000,
    [int]$BackendPort = 8080
)

$ErrorActionPreference = 'Stop'

$targets = @(
    "http://localhost:$BackendPort/actuator/health/readiness",
    "http://localhost:$FrontendPort/api/health"
)

foreach ($target in $targets) {
    $response = Invoke-WebRequest -Uri $target -UseBasicParsing -TimeoutSec 15
    $bodyText = if ($response.Content -is [byte[]]) {
        [System.Text.Encoding]::UTF8.GetString($response.Content)
    } else {
        [string]$response.Content
    }
    $body = $bodyText | ConvertFrom-Json
    if ($response.StatusCode -ne 200 -or $body.status -ne 'UP') {
        throw "Readiness check failed: $target"
    }
    Write-Output "PASS $target"
}

$page = Invoke-WebRequest -Uri "http://localhost:$FrontendPort" -UseBasicParsing -TimeoutSec 15
if ($page.StatusCode -ne 200 -or $page.Content -notmatch 'APPLY TRACK') {
    throw 'The frontend page did not render.'
}
Write-Output 'PASS frontend page'
