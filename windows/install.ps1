# Vela for Windows: installer.
#
# Adds Vela to the Start menu (and optionally the desktop and
# sign-in), with its own icon. Nothing is copied: the shortcuts run the files
# in this folder, so keep the folder where it is (or run this again after
# moving it).
#
#   powershell -ExecutionPolicy Bypass -File install.ps1 [-Desktop] [-StartWithWindows] [-Uninstall]
#
# Vela used to be called Storage Cleaner. Installing over it replaces the old
# shortcuts and keeps its settings and logs. (-Migrate is used by tray.ps1 to
# do the same without stopping the running app.)

param([switch]$Desktop, [switch]$StartWithWindows, [switch]$Uninstall, [switch]$Migrate)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$Here = $PSScriptRoot
$Data = Join-Path $env:LOCALAPPDATA 'Vela'
$Ico = Join-Path $Data 'app.ico'
$Tray = Join-Path $Here 'tray.ps1'
$Links = @(
  (Join-Path ([Environment]::GetFolderPath('Programs')) 'Vela.lnk'),
  (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Vela.lnk'),
  (Join-Path ([Environment]::GetFolderPath('Startup')) 'Vela.lnk')
)
$OldData = Join-Path $env:LOCALAPPDATA 'Storage Cleaner'
$OldLinks = $Links | ForEach-Object { Join-Path (Split-Path $_) 'Storage Cleaner.lnk' }

function Stop-Running {
  # Stop the tray app (and the server it started) and the window if they are running.
  Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" |
    Where-Object { $_.CommandLine -like '*tray.ps1*' -and $_.ProcessId -ne $PID } |
    ForEach-Object { & taskkill.exe /pid $_.ProcessId /t /f 2>$null | Out-Null }
  Get-Process Vela, StorageCleaner -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Milliseconds 500
}

if ($Uninstall) {
  Stop-Running
  foreach ($l in $Links + $OldLinks) { if (Test-Path $l) { Remove-Item $l -Force; Write-Host "Removed $l" } }
  Remove-Item 'HKCU:\Software\Vela', 'HKCU:\Software\Storage Cleaner' -Recurse -Force -ErrorAction SilentlyContinue
  foreach ($d in $Data, $OldData) { if (Test-Path $d) { Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue; Write-Host "Removed $d" } }
  Write-Host "`nVela was removed. Delete this folder to remove the program files too."
  return
}

if (-not (Get-Command node.exe -ErrorAction SilentlyContinue) -and -not (Test-Path "$env:ProgramFiles\nodejs\node.exe")) {
  Write-Warning "Node.js is not installed. Install it first, then run this again:`n    winget install OpenJS.NodeJS.LTS"
}

# Coming from Storage Cleaner: keep its data folder and replace its shortcuts
# (the old ones point at StorageCleaner.exe, which is replaced by Vela.exe).
if (-not $Migrate -and ((Test-Path $OldData) -or ($OldLinks | Where-Object { Test-Path $_ }))) { Stop-Running }
if (-not (Test-Path $Data) -and (Test-Path $OldData)) {
  try { Rename-Item $OldData 'Vela' -ErrorAction Stop; Write-Host "Moved $OldData to $Data" } catch { Write-Warning "Could not move $OldData ($($_.Exception.Message))." }
}
if (Test-Path $OldLinks[1]) { $Desktop = $true }
if (Test-Path $OldLinks[2]) { $StartWithWindows = $true }
foreach ($l in $OldLinks) { if (Test-Path $l) { Remove-Item $l -Force; Write-Host "Removed $l" } }
Remove-Item 'HKCU:\Software\Storage Cleaner' -Recurse -Force -ErrorAction SilentlyContinue

New-Item -ItemType Directory -Force $Data | Out-Null

# App icon and native window (downloads the WebView2 SDK once). If this fails,
# Vela still works and opens in an Edge app window instead.
$exe = $null
try {
  $exe = & (Join-Path $Here 'build-window.ps1') | Select-Object -Last 1
  Write-Host "Built $exe"
} catch {
  Write-Warning "Could not build the app window ($($_.Exception.Message)). Vela will open in an Edge window."
}

# Shortcuts that open the window point straight at Vela.exe, so
# Windows brings it to the front and lists it as an app in search. It starts
# the tray app itself when needed. The sign-in shortcut only starts the tray.
function New-Link([string]$path, [string]$extra, [string]$hotkey = '') {
  $sh = New-Object -ComObject WScript.Shell
  $lnk = $sh.CreateShortcut($path)
  if ($extra -eq '-Open' -and $exe -and (Test-Path $exe)) {
    $lnk.TargetPath = $exe
    $lnk.Arguments = ''
    $lnk.WorkingDirectory = Split-Path $exe
    $lnk.WindowStyle = 1
  } else {
    $lnk.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
    $lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$Tray`" $extra".Trim()
    $lnk.WorkingDirectory = $Here
    $lnk.WindowStyle = 7
  }
  $lnk.IconLocation = $Ico
  $lnk.Description = 'Clean, boost, fix and control your Windows PC'
  if ($hotkey) { $lnk.Hotkey = $hotkey }
  $lnk.Save()
  Write-Host "Created $path$(if ($hotkey) { "  (shortcut key: $hotkey)" })"
}

# Ctrl+Alt+M opens the app from anywhere. Windows reads shortcut keys from
# Start menu shortcuts, so only that one carries it.
New-Link $Links[0] '-Open' 'CTRL+ALT+M'
if ($Desktop) { New-Link $Links[1] '-Open' }
if ($StartWithWindows) { New-Link $Links[2] '-Background' }

Write-Host "`nVela is installed. Press Ctrl+Alt+M, open it from the Start menu, or run:"
Write-Host "    powershell -ExecutionPolicy Bypass -File `"$Tray`" -Open"
