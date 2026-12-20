param(
    [string]$FrontendUrl = 'http://localhost:3000',
    [string]$BackendUrl = 'http://localhost:8080',
    [string]$ExpectedRedirectUri = 'http://localhost:8080/login/oauth2/code/google'
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
Add-Type -AssemblyName System.Web
$handler = New-Object System.Net.Http.HttpClientHandler
$handler.AllowAutoRedirect = $false
$client = New-Object System.Net.Http.HttpClient($handler)
$client.Timeout = [TimeSpan]::FromSeconds(20)

try {
    $statusResponse = $client.GetAsync("$($FrontendUrl.TrimEnd('/'))/api/auth/status").GetAwaiter().GetResult()
    try {
        if ([int]$statusResponse.StatusCode -ne 200) {
            throw 'Cannot check login readiness. Start Docker Compose and check /api/health.'
        }
        $statusText = $statusResponse.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        $status = $statusText | ConvertFrom-Json
        if ($status.googleConfigured -ne $true) {
            Write-Output 'SETUP REQUIRED: Google OAuth client settings are missing. See docs/google-login-local.md.'
            exit 2
        }
    } finally {
        $statusResponse.Dispose()
    }

    $authorization = $client.GetAsync("$($BackendUrl.TrimEnd('/'))/oauth2/authorization/google").GetAwaiter().GetResult()
    try {
        $location = $authorization.Headers.Location
        if ([int]$authorization.StatusCode -ne 302 -or $null -eq $location -or
            $location.Scheme -ne 'https' -or $location.Host -ne 'accounts.google.com') {
            throw 'Google authorization redirect is not ready.'
        }
        $query = [System.Web.HttpUtility]::ParseQueryString($location.Query)
        if ($query['redirect_uri'] -ne $ExpectedRedirectUri -or $query['response_type'] -ne 'code') {
            throw 'OAuth redirect URI or authorization flow does not match the expected settings.'
        }
        $scope = @($query['scope'] -split '\s+' | Where-Object { $_ })
        foreach ($required in @('openid', 'email', 'profile')) {
            if ($scope -notcontains $required) { throw 'A required login scope is missing.' }
        }
        if (@($scope | Where-Object { $_ -notin @('openid', 'email', 'profile') }).Count -gt 0) {
            throw 'Unexpected scope requested. This check is for login only.'
        }
        if ([string]::IsNullOrWhiteSpace($query['client_id']) -or [string]::IsNullOrWhiteSpace($query['state'])) {
            throw 'The authorization request is incomplete.'
        }
        Write-Output 'PASS Google login settings and authorization redirect. No credentials or state values printed.'
        Write-Output 'Browser login still required. This check does not verify Google consent or the callback.'
    } finally {
        $authorization.Dispose()
    }
} catch {
    Write-Error 'Login readiness check failed. Check service readiness and docs/google-login-local.md. No secrets are needed in chat.'
    exit 1
} finally {
    $client.Dispose()
    $handler.Dispose()
}
