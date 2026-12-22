# ตรวจชุดติดตั้งบน Windows จริง: ไฟร์วอลล์ โฟลเดอร์เครื่องลูก ไอคอน และ Chrome ที่ไม่ขึ้นคำเตือนใบรับรอง
$ErrorActionPreference = 'Stop'
$kit = Join-Path $env:RUNNER_TEMP 'ARH-Chemo-LAN'
Copy-Item -Recurse "$PSScriptRoot/../dist/ARH-Chemo-LAN" $kit
cmd /c "$kit\Setup-Server.bat /elevated /quiet"
if (-not (Get-NetFirewallRule -DisplayName 'ARH Chemo Dose LAN' -ErrorAction SilentlyContinue)) { throw 'firewall rule missing' }
$p = Start-Process "$kit\ARH-Chemo-Server.exe" -ArgumentList '-no-browser' -PassThru -RedirectStandardOutput "$kit\out.txt"
Start-Sleep 4
Get-Content "$kit\out.txt"
if ($p.HasExited) { throw 'server exited' }
powershell -NoProfile -ExecutionPolicy Bypass -File "$kit\Client-Setup\make-shortcut.ps1"
$lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'ARH Chemo Dose (LAN).lnk'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
Write-Host "shortcut: $($s.TargetPath) $($s.Arguments)"
if ($s.Arguments -notmatch '--app=https://') { throw 'bad shortcut' }
# Install.bat ใช้คลังของผู้ใช้ซึ่งมีหน้าต่างให้กด Yes ที่นี่จึงใส่คลังของเครื่องแทน
Import-Certificate -FilePath "$kit\Client-Setup\ARH-Chemo-LAN.crt" -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
$env:LAN_URLS = (Get-Content "$kit\Client-Setup\server-address.txt") -join ' '
node "$PSScriptRoot/trust.js"
if ($LASTEXITCODE) { throw 'Chrome did not trust the server' }
Stop-Process $p.Id
