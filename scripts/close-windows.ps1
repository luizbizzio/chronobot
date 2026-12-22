param([Parameter(Mandatory=$true)][string]$ProfilePrefix)
$ErrorActionPreference = 'Stop'
$profileArgument = '--user-data-dir="?' + [regex]::Escape($ProfilePrefix) + '-(?:stream|panel)"?(?=\s|$)'
$instances = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object {
  $_.CommandLine -match $profileArgument -and $_.CommandLine -notmatch '(?:^|\s)--type='
}
foreach ($instance in $instances) {
  $browser = Get-Process -Id $instance.ProcessId -ErrorAction SilentlyContinue
  if (!$browser) { continue }
  if ($browser.CloseMainWindow() -and $browser.WaitForExit(1500)) { continue }
  Stop-Process -InputObject $browser -ErrorAction SilentlyContinue
}
