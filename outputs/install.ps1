$ErrorActionPreference = 'Stop'
$appDir = Join-Path $env:LOCALAPPDATA 'Programs\BALVI Industrial ERP'
New-Item -ItemType Directory -Force -Path $appDir | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'BalviIndustrialERP.exe') -Destination (Join-Path $appDir 'BalviIndustrialERP.exe') -Force
$shell = New-Object -ComObject WScript.Shell
$desktop = $shell.SpecialFolders('Desktop')
$startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\BALVI Industrial ERP'
New-Item -ItemType Directory -Force -Path $startMenu | Out-Null
foreach ($shortcutPath in @((Join-Path $desktop 'BALVI Industrial ERP.lnk'), (Join-Path $startMenu 'BALVI Industrial ERP.lnk'))) {
    $shortcut = $shell.CreateShortcut($shortcutPath)
    $shortcut.TargetPath = Join-Path $appDir 'BalviIndustrialERP.exe'
    $shortcut.WorkingDirectory = $appDir
    $shortcut.Description = 'BALVI Industrial Corporation ERP'
    $shortcut.Save()
}
Start-Process -FilePath (Join-Path $appDir 'BalviIndustrialERP.exe')
