param(
  [Parameter(Mandatory=$true)][string]$Url,
  [Parameter(Mandatory=$true)][string]$Profile,
  [Parameter(Mandatory=$true)][ValidateSet('stream','panel')][string]$Side,
  [Parameter(Mandatory=$true)][string]$Aspect,
  [int]$WatchOwner = 0
)
$ErrorActionPreference = 'Stop'

Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class ChronoWindow {
  [StructLayout(LayoutKind.Sequential)]
  public struct Bounds { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr window, int index);
  [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr window, int index, int value);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint flags);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr window, int command);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr window);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr window, out Bounds bounds);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr window, out Bounds bounds);
  [DllImport("user32.dll")] public static extern int SetWindowRgn(IntPtr window, IntPtr region, bool redraw);
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);
  [DllImport("gdi32.dll")] public static extern IntPtr CreateRectRgn(int left, int top, int right, int bottom);
  [DllImport("gdi32.dll")] public static extern bool DeleteObject(IntPtr value);
  [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);
}
'@
try { [void][ChronoWindow]::SetThreadDpiAwarenessContext([IntPtr](-4)) } catch {}
Add-Type -AssemblyName System.Windows.Forms
$area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$ratio = [double]::Parse($Aspect, [Globalization.CultureInfo]::InvariantCulture)
$panelWidth = [Math]::Min(510, [int]($area.Width * .43))
$streamWidth = [Math]::Min($area.Width - $panelWidth, [int]($area.Height * $ratio))
$height = $area.Height
$x = $area.Left + [int](($area.Width - $panelWidth - $streamWidth) / 2)
$y = $area.Top
$width = $streamWidth
if ($Side -eq 'panel') { $x += $streamWidth; $width = $panelWidth }

function Get-ChronoChrome {
  $profileArgument = '--user-data-dir=(?:"' + [regex]::Escape($Profile) + '"|' + [regex]::Escape($Profile) + '(?=\s|$))'
  Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object {
    $_.CommandLine -match $profileArgument -and
    $_.CommandLine -notmatch '(?:^|\s)--type='
  }
}

function Find-ChronoWindow {
  foreach ($chromeProcess in (Get-ChronoChrome)) {
    $candidate = Get-Process -Id $chromeProcess.ProcessId -ErrorAction SilentlyContinue
    if ($candidate -and $candidate.MainWindowHandle -ne [IntPtr]::Zero -and $chromeProcess.CommandLine -match '(?:^|\s)--app=') {
      $script:windowCommand = $chromeProcess.CommandLine
      return $candidate.MainWindowHandle
    }
  }
  return [IntPtr]::Zero
}

$window = Find-ChronoWindow
if ($window -ne [IntPtr]::Zero -and $windowCommand.IndexOf("--app=$Url", [StringComparison]::OrdinalIgnoreCase) -lt 0) {
  [void][ChronoWindow]::PostMessage($window, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)
  for ($attempt = 0; $attempt -lt 20 -and $window -ne [IntPtr]::Zero; $attempt++) {
    Start-Sleep -Milliseconds 200
    $window = Find-ChronoWindow
  }
  if ($window -ne [IntPtr]::Zero) { throw 'A janela anterior do Chrono ainda esta aberta.' }
}
if ($window -eq [IntPtr]::Zero) {
  $paths = @(
    (Get-Item 'HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe' -ErrorAction SilentlyContinue),
    (Get-Item 'HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe' -ErrorAction SilentlyContinue)
  ) | Where-Object { $_ } | ForEach-Object { $_.GetValue('') }
  $paths = @($paths) + @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) |
    ForEach-Object { if ($_ -and $_ -like '*.exe') { $_ } elseif ($_) { Join-Path $_ 'Google\Chrome\Application\chrome.exe' } }
  $chrome = $paths | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
  if (!$chrome) { throw 'Google Chrome nao encontrado.' }

  Start-Process -FilePath $chrome -ArgumentList @(
    "--app=$Url", ('--user-data-dir="' + $Profile + '"'),
    '--no-first-run', '--no-default-browser-check', '--disable-background-mode', '--disable-extensions',
    '--disable-features=Translate,CalculateNativeWinOcclusion', '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    "--window-size=$width,$height", "--window-position=$x,$y"
  )
  for ($attempt = 0; $attempt -lt 40 -and $window -eq [IntPtr]::Zero; $attempt++) {
    Start-Sleep -Milliseconds 250
    $window = Find-ChronoWindow
  }
}
if ($window -eq [IntPtr]::Zero) { throw 'Janela do Chrono nao encontrada.' }

try {
[void][ChronoWindow]::SetWindowRgn($window, [IntPtr]::Zero, $true)
$style = [ChronoWindow]::GetWindowLong($window, -16)
[void][ChronoWindow]::SetWindowLong($window, -16, ($style -band (-bnot 0x00C50000)))
$noCorners = 1
$noBorder = -2
[void][ChronoWindow]::DwmSetWindowAttribute($window, 33, [ref]$noCorners, 4)
[void][ChronoWindow]::DwmSetWindowAttribute($window, 34, [ref]$noBorder, 4)
[void][ChronoWindow]::SetWindowPos($window, [IntPtr]::Zero, 0, 0, 0, 0, 0x37)
[void][ChronoWindow]::ShowWindowAsync($window, 9)
[void][ChronoWindow]::SetForegroundWindow($window)
if (([ChronoWindow]::GetWindowLong($window, -16) -band 0x00C40000) -ne 0) {
  throw 'O Windows nao aplicou o modo sem bordas.'
}

# Chrome draws its app title inside the window, even without the native caption.
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$rootElement = [Windows.Automation.AutomationElement]::FromHandle($window)
$documentCondition = [Windows.Automation.PropertyCondition]::new(
  [Windows.Automation.AutomationElement]::ControlTypeProperty, [Windows.Automation.ControlType]::Document)
for ($attempt = 0; $attempt -lt 20; $attempt++) {
  $document = $rootElement.FindFirst([Windows.Automation.TreeScope]::Descendants, $documentCondition)
  if ($document -and !$document.Current.BoundingRectangle.IsEmpty) { break }
  Start-Sleep -Milliseconds 200
}
if (!$document) { throw 'A area de conteudo do Chrome nao foi encontrada.' }
$content = $document.Current.BoundingRectangle
$outer = New-Object ChronoWindow+Bounds
$client = New-Object ChronoWindow+Bounds
if ($content.IsEmpty -or ![ChronoWindow]::GetWindowRect($window, [ref]$outer) -or
    ![ChronoWindow]::GetClientRect($window, [ref]$client)) {
  throw 'O Windows nao encontrou as dimensoes da janela.'
}
$left = [int]$content.Left - $outer.Left
$top = [int]$content.Top - $outer.Top
$borderX = $outer.Right - $outer.Left - $client.Right
$borderY = $outer.Bottom - $outer.Top - $client.Bottom
[void][ChronoWindow]::SetWindowPos($window, [IntPtr]::Zero, ($x - $left), ($y - $top),
  ($width + $left + [Math]::Max($left, $borderX - $left)),
  ($height + $top + [Math]::Max($left, $borderY - $left)), 0x34)
$region = [ChronoWindow]::CreateRectRgn($left, $top, ($left + $width), ($top + $height))
if ($region -eq [IntPtr]::Zero -or ![ChronoWindow]::SetWindowRgn($window, $region, $true)) {
  if ($region -ne [IntPtr]::Zero) { [void][ChronoWindow]::DeleteObject($region) }
  throw 'O Windows nao ocultou a barra do Chrome.'
}
} catch {
  if (!$WatchOwner) { throw }
  Write-Warning $_.Exception.Message
}
if ($Side -eq 'stream' -and $WatchOwner) {
  while ([ChronoWindow]::IsWindow($window)) {
    if (!(Get-Process -Id $WatchOwner -ErrorAction SilentlyContinue)) { return }
    Start-Sleep -Milliseconds 350
  }
  $Profile = $Profile -replace '-stream$', '-panel'
  for ($attempt = 0; $attempt -lt 20; $attempt++) {
    $panelChrome = Get-ChronoChrome | Where-Object { $_.CommandLine -match '--app=\S+/painel(?:\s|$)' }
    if ($panelChrome) {
      foreach ($instance in $panelChrome) {
        $panel = Get-Process -Id $instance.ProcessId -ErrorAction SilentlyContinue
        if (!$panel) { continue }
        if ($panel.CloseMainWindow() -and $panel.WaitForExit(1200)) { continue }
        Stop-Process -InputObject $panel -ErrorAction SilentlyContinue
      }
      break
    }
    Start-Sleep -Milliseconds 200
  }
  [Console]::Out.WriteLine('stream-closed')
}
