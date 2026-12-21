$ErrorActionPreference = "Continue"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$mgr = Join-Path $scriptDir "manage_services.ps1"

& $mgr -Action start

$ports = @(8081, 8082, 8083, 8084, 8085, 8086, 8080)
for ($i = 1; $i -le 25; $i++) {
    Start-Sleep -Seconds 3
    $up = 0
    foreach ($p in $ports) {
        try {
            $resp = Invoke-RestMethod -Uri "http://localhost:$p/actuator/health" -TimeoutSec 2 -ErrorAction Stop
            if ($resp.status -eq "UP") { $up++ }
        } catch {}
    }
    Write-Host "JAVA_BOOT: $up / 7 services UP"
    if ($up -eq 7) {
        Write-Host "ALL_7_JAVA_SERVICES_READY (Gateway: http://localhost:8080)"
        break
    }
}

& $mgr -Action status

# Keep daemon process alive so child Java processes stay running
while ($true) {
    Start-Sleep -Seconds 60
}
