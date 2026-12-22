# Creates the desktop shortcut "ARH Chemo Dose (LAN)" that opens the department server.
$dir  = Split-Path -Parent $MyInvocation.MyCommand.Path
$urls = @(Get-Content (Join-Path $dir 'server-address.txt') | Where-Object { $_ })
$url  = $null
foreach ($u in $urls) {
  $x = [Uri]$u
  try {
    $c = New-Object Net.Sockets.TcpClient
    if ($c.ConnectAsync($x.Host, $x.Port).Wait(3000) -and $c.Connected) { $url = $u }
    $c.Close()
  } catch {}
  if ($url) { break }
}
if (-not $url) {
  Write-Host 'WARNING: the server PC did not answer. Check that it is on, the server window is open, and both PCs use the same LAN.'
  $url = $urls[0]
}
$cands = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LocalAppData\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe")
$exe = $cands | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $exe) { Write-Host "Chrome or Edge not found. Open this address in a browser: $url"; exit 1 }
$home2 = Join-Path $env:LocalAppData 'ARH-Chemo-LAN'
New-Item -ItemType Directory -Force $home2 | Out-Null
Copy-Item (Join-Path $dir 'ARH-Chemo.ico') $home2 -Force
$ws  = New-Object -ComObject WScript.Shell
$lnk = $ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'ARH Chemo Dose (LAN).lnk'))
$lnk.TargetPath = $exe
$lnk.Arguments = "--app=$url"
$lnk.IconLocation = (Join-Path $home2 'ARH-Chemo.ico') + ',0'
$lnk.Description = 'ARH Chemo Dose - department server'
$lnk.Save()
Write-Host "Shortcut created on the desktop: $url"
