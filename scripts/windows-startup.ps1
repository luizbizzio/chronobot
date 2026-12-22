param(
  [Parameter(Mandatory=$true)][ValidateSet('status','enable','disable','run','desktop')][string]$Mode,
  [string]$NodeExecutable
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$launcher = Join-Path $PSScriptRoot 'start.mjs'

if ($Mode -eq 'desktop') {
  Start-Process -FilePath $NodeExecutable -ArgumentList ('"' + $launcher + '"') -WorkingDirectory $root -WindowStyle Hidden
  return
}

if ($Mode -eq 'run') {
  $data = New-Item -ItemType Directory -Force (Join-Path $root 'data')
  Start-Process -FilePath $NodeExecutable -ArgumentList ('"' + $launcher + '"') -WorkingDirectory $root -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $data.FullName 'chrono-startup.log') `
    -RedirectStandardError (Join-Path $data.FullName 'chrono-startup-error.log')
  return
}

$sha = [Security.Cryptography.SHA256]::Create()
$id = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($root.ToLowerInvariant()))).Replace('-', '').Substring(0, 8)
$startup = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$name = "Chrono Bot ($id)"
function Is-Enabled {
  if (!(Test-Path -LiteralPath $startup)) { return $false }
  $key = Get-Item -LiteralPath $startup
  try { return [bool]$key.GetValue($name) } finally { $key.Close() }
}
if ($Mode -eq 'enable') {
  if (!(Test-Path -LiteralPath $NodeExecutable -PathType Leaf)) { throw 'Node.js nao encontrado.' }
  $command = 'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $PSCommandPath + '" -Mode run -NodeExecutable "' + $NodeExecutable + '"'
  if (!(Test-Path -LiteralPath $startup)) { New-Item -Path $startup -Force | Out-Null }
  New-ItemProperty -LiteralPath $startup -Name $name -Value $command -PropertyType String -Force | Out-Null
} elseif ($Mode -eq 'disable' -and (Is-Enabled)) {
  Remove-ItemProperty -LiteralPath $startup -Name $name
}
if (Is-Enabled) { 'enabled' } else { 'disabled' }
