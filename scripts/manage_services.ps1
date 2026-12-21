param (
    [Parameter(Mandatory=$true)]
    [ValidateSet("start", "status", "stop", "restart")]
    [string]$Action
)

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $repoRoot

$javaExe = $null
$candidates = @(
    "$env:JAVA_HOME\bin\java.exe",
    "C:\Users\mikes\tools\jdk-21\bin\java.exe",
    "C:\Program Files\Eclipse Adoptium\jdk-21*\bin\java.exe",
    "C:\Program Files\Java\jdk-21*\bin\java.exe"
)
foreach ($c in $candidates) {
    if ($c -and -not $c.StartsWith("\bin\")) {
        $resolved = Resolve-Path $c -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($resolved -and (Test-Path $resolved.Path)) {
            $javaExe = $resolved.Path
            break
        }
    }
}
if (-not $javaExe) {
    $cmdJava = Get-Command java -ErrorAction SilentlyContinue
    if ($cmdJava) { $javaExe = $cmdJava.Source } else { $javaExe = "java" }
}

$services = @(
    @{ Name = "identity-service"; Port = 8081 },
    @{ Name = "listing-service"; Port = 8082 },
    @{ Name = "interaction-service"; Port = 8083 },
    @{ Name = "transaction-service"; Port = 8084 },
    @{ Name = "moderation-service"; Port = 8085 },
    @{ Name = "billing-service"; Port = 8086 },
    @{ Name = "api-gateway"; Port = 8080 }
)

$logsDir = Join-Path $repoRoot "logs"
if (-not (Test-Path $logsDir)) {
    New-Item -ItemType Directory -Path $logsDir -Force | Out-Null
}
$pidsFile = Join-Path $logsDir "pids.json"

function Stop-AllServices {
    Write-Host "Stopping all services..."
    if (Test-Path $pidsFile) {
        $savedPids = Get-Content $pidsFile | ConvertFrom-Json
        foreach ($item in $savedPids) {
            try {
                Stop-Process -Id $item.CmdPid -Force -ErrorAction SilentlyContinue
                Write-Host "Killed process for $($item.Service) (PID: $($item.CmdPid))"
            } catch {}
        }
        Remove-Item $pidsFile -Force -ErrorAction SilentlyContinue
    }

    foreach ($svc in $services) {
        $port = $svc.Port
        $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
        foreach ($conn in $conns) {
            try {
                Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
                Write-Host "Cleaned up port $port (PID: $($conn.OwningProcess))"
            } catch {}
        }
    }
}

function Start-AllServices {
    Stop-AllServices
    Start-Sleep -Seconds 2

    Write-Host "Using Java binary: $javaExe"
    $pidList = @()

    foreach ($svc in $services) {
        $name = $svc.Name
        $port = $svc.Port
        $jarRel = "$name\target\$name-1.0.0-SNAPSHOT.jar"
        $jarFull = Join-Path $repoRoot $jarRel
        $logOut = Join-Path $logsDir "$name.log"
        $logErr = Join-Path $logsDir "$name.err.log"

        if (-not (Test-Path $jarFull)) {
            Write-Error "JAR not found: $jarFull. Run 'mvn clean install -Dmaven.test.skip=true' first."
            continue
        }

        $proc = Start-Process -FilePath $javaExe `
            -ArgumentList "-Xms128m", "-Xmx256m", "-Dfile.encoding=UTF-8", "-jar", $jarRel `
            -WorkingDirectory $repoRoot `
            -RedirectStandardOutput $logOut `
            -RedirectStandardError $logErr `
            -WindowStyle Hidden `
            -PassThru

        if ($proc) {
            Write-Host "Started $name on port $port (PID: $($proc.Id))"
            $pidList += [PSCustomObject]@{ Service = $name; Port = $port; CmdPid = $proc.Id }
        } else {
            Write-Error "Failed to launch $name"
        }
    }

    $pidList | ConvertTo-Json | Set-Content $pidsFile
}

function Check-Status {
    Write-Host "`nActuator Health Status Summary:"
    Write-Host "================================"
    $allUp = $true
    $report = @()
    foreach ($svc in $services) {
        $name = $svc.Name
        $port = $svc.Port
        $url = "http://localhost:$port/actuator/health"
        $statusStr = "DOWN"
        try {
            $resp = Invoke-RestMethod -Uri $url -TimeoutSec 3 -ErrorAction Stop
            $statusStr = $resp.status
            if ($statusStr -ne "UP") {
                $allUp = $false
            }
        } catch {
            $statusStr = "NOT_REACHABLE"
            $allUp = $false
        }
        $report += [PSCustomObject]@{
            Service = $name
            Port = $port
            Status = $statusStr
        }
    }
    $report | Format-Table -AutoSize
    return $allUp
}

switch ($Action) {
    "start" { Start-AllServices }
    "stop" { Stop-AllServices }
    "status" { Check-Status }
    "restart" { Start-AllServices }
}
