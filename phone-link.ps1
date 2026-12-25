# Finds how phones on the same Wi-Fi can open the app, and writes it to data\network\phone.json,
# which the app shows under "Open on phone" (Wi-Fi name, link, QR code).
#
#   phone-link.ps1            detect and print the phone link
#   phone-link.ps1 -Quiet     detect only (start.bat and the automatic task use this)
#   phone-link.ps1 -Install   also re-run automatically at sign-in and whenever the PC joins a network
#   phone-link.ps1 -Uninstall remove that automatic task
param([switch]$Quiet, [switch]$Install, [switch]$Uninstall)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$taskName = 'PO App - phone link'

if ($Uninstall) {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host 'Automatic phone link update removed.'
  exit 0
}

# Phone access is on when the website listens on all networks (WEB_BIND=0.0.0.0 in .env).
$envFile = Join-Path $root '.env'
$enabled = $false
if (Test-Path $envFile) {
  $line = Get-Content $envFile | Where-Object { $_ -match '^\s*WEB_BIND\s*=' } | Select-Object -Last 1
  $enabled = $line -and (($line -split '=', 2)[1].Trim() -eq '0.0.0.0')
}

# The network the PC is really on: an adapter that is up, has a default gateway (a router),
# and is not a VPN, Docker or WSL virtual adapter. Wi-Fi first. Right after joining a network
# the address can take a few seconds, so wait for it (up to ~20 s).
function Get-MainNetwork {
  Get-NetIPConfiguration -ErrorAction SilentlyContinue |
    Where-Object {
      $_.IPv4DefaultGateway -and $_.IPv4Address -and $_.NetAdapter.Status -eq 'Up' -and
      $_.InterfaceAlias -notmatch 'vEthernet|VPN|WSL|Docker|Loopback|TAP|Tailscale|ZeroTier' -and
      $_.NetAdapter.InterfaceDescription -notmatch 'Virtual|VPN|TAP|Hyper-V'
    } |
    Sort-Object { if ($_.InterfaceAlias -match 'Wi-?Fi|Wireless|WLAN') { 0 } else { 1 } } |
    Select-Object -First 1
}
$net = $null
for ($i = 0; $i -lt 10 -and -not $net; $i++) {
  $net = Get-MainNetwork
  if (-not $net) { Start-Sleep -Seconds 2 }
}

$wifiName = $null; $ip = $null; $category = $null; $url = $null
if ($net) {
  $ip = @($net.IPv4Address)[0].IPAddress
  $conn = Get-NetConnectionProfile -InterfaceIndex $net.InterfaceIndex -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($conn) { $wifiName = $conn.Name; $category = [string]$conn.NetworkCategory }
  if ($net.InterfaceAlias -match 'Wi-?Fi|Wireless|WLAN') {
    # The real Wi-Fi name (SSID), in case the Windows profile was renamed.
    $ssid = (netsh wlan show interfaces) -match '^\s+SSID\s+:' | Select-Object -First 1
    if ($ssid) { $wifiName = ($ssid -split ':', 2)[1].Trim() }
  }
  $url = "http://${ip}:3000"
}

$info = [ordered]@{
  enabled         = [bool]$enabled
  wifiName        = $wifiName
  ip              = $ip
  url             = $url
  networkCategory = $category
  updatedAt       = (Get-Date).ToUniversalTime().ToString('o')
}
$dir = Join-Path $root 'data\network'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
# UTF-8 without BOM, so the app reads it cleanly.
[IO.File]::WriteAllText((Join-Path $dir 'phone.json'), ($info | ConvertTo-Json), (New-Object Text.UTF8Encoding($false)))

if ($Install) {
  $ps = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
  $psArgs = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`" -Quiet"
  # conhost --headless (Windows 11) runs it without flashing a window.
  $conhost = "$env:WINDIR\System32\conhost.exe"
  $action = if (Test-Path $conhost) {
    New-ScheduledTaskAction -Execute $conhost -Argument "--headless `"$ps`" $psArgs" -WorkingDirectory $root
  } else {
    New-ScheduledTaskAction -Execute $ps -Argument $psArgs -WorkingDirectory $root
  }
  $atLogon = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
  # Event 10000 in NetworkProfile/Operational = "connected to a network".
  $cls = Get-CimClass -ClassName MSFT_TaskEventTrigger -Namespace Root/Microsoft/Windows/TaskScheduler
  $onNetwork = $cls | New-CimInstance -ClientOnly
  $onNetwork.Enabled = $true
  $onNetwork.Subscription = '<QueryList><Query Id="0" Path="Microsoft-Windows-NetworkProfile/Operational"><Select Path="Microsoft-Windows-NetworkProfile/Operational">*[System[EventID=10000]]</Select></Query></QueryList>'
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 2) -MultipleInstances IgnoreNew
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($atLogon, $onNetwork) -Settings $settings `
    -Description 'Keeps the PO app''s "Open on phone" link up to date when the Wi-Fi changes.' -Force | Out-Null
  if (-not $Quiet) { Write-Host 'The phone link now updates by itself whenever this PC joins a network.' }
}

if ($Quiet) { exit 0 }

Write-Host ''
if (-not $net) {
  Write-Host 'This PC is not connected to any Wi-Fi or network right now.'
} elseif (-not $enabled) {
  Write-Host 'Phone access is OFF: only this PC can open the app.'
  if (Test-Path $envFile) {
    $answer = Read-Host 'Turn phone access on for phones on the same Wi-Fi? (Y/N)'
    if ($answer -match '^[Yy]') {
      $lines = @(Get-Content $envFile | Where-Object { $_ -notmatch '^\s*WEB_BIND\s*=' }) + 'WEB_BIND=0.0.0.0'
      [IO.File]::WriteAllLines($envFile, $lines, (New-Object Text.UTF8Encoding($false)))
      Write-Host 'Phone access is turned on. Restarting the app so it takes effect...'
      exit 10
    }
  }
} else {
  Write-Host '  To open the app on a phone:'
  Write-Host "    1. Connect the phone to the Wi-Fi:  $wifiName"
  Write-Host "    2. Open this link on the phone:     $url"
  if ($category -eq 'Public') {
    Write-Host ''
    Write-Host '  WARNING: Windows has this network set to "Public", which can stop phones from connecting.'
    Write-Host '  Settings > Network & internet > Wi-Fi > (this network) > Network profile type: Private.'
  }
}
Write-Host ''
