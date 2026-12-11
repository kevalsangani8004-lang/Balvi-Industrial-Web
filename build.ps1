$ErrorActionPreference = 'Stop'
if (Test-Path (Join-Path $PSScriptRoot 'outputs')) { $projectRoot = $PSScriptRoot } else { $projectRoot = Split-Path -Parent $PSScriptRoot }
Push-Location $projectRoot
$out = Join-Path $projectRoot 'outputs'
$work = Join-Path $projectRoot 'work'
$deps = Join-Path $work 'builddeps'
$env:TEMP = Join-Path $work 'piptemp'
$env:TMP = $env:TEMP
$env:PIP_CACHE_DIR = Join-Path $work 'pipcache'
New-Item -ItemType Directory -Force -Path $env:TEMP,$env:PIP_CACHE_DIR | Out-Null
python -m pip install --upgrade --target $deps -r (Join-Path $out 'requirements.txt')
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
if (-not (Test-Path (Join-Path $out 'balvi.ico'))) { throw 'BALVI app icon is missing from outputs.' }
if (-not (Test-Path (Join-Path $projectRoot 'finished_products.py'))) { throw 'Finished Product Management database module is missing.' }
$env:PYTHONPATH = $deps
python -m PyInstaller --clean --noconfirm --windowed --onefile --name BalviIndustrialERP --icon (Join-Path $out 'balvi.ico') --paths $projectRoot --collect-all webview --collect-all pythonnet --collect-all clr_loader --add-data "$out\Balvi_ERP.html;." --distpath $out --workpath (Join-Path $work 'pywebview-build') --specpath $work (Join-Path $out 'balvi_desktop.py')
if ($LASTEXITCODE -ne 0) { throw 'PyInstaller build failed.' }
$source = (Resolve-Path $out).Path
$sed = @"
[Version]
Class=IEXPRESS
SEDVersion=3
[Options]
PackagePurpose=InstallApp
ShowInstallProgramWindow=1
HideExtractAnimation=1
UseLongFileName=1
InsideCompressed=0
CAB_FixedSize=0
CAB_ResvCodeSigning=0
RebootMode=N
InstallPrompt=
DisplayLicense=
FinishMessage=
TargetName=$source\Balvi_Industrial_ERP_Setup.exe
FriendlyName=BALVI Industrial ERP Setup
AppLaunched=install.cmd
PostInstallCmd=<None>
AdminQuietInstCmd=
UserQuietInstCmd=
SourceFiles=SourceFiles
[SourceFiles]
SourceFiles0=$source\
[SourceFiles0]
%FILE0%=BalviIndustrialERP.exe
%FILE1%=install.ps1
%FILE2%=install.cmd
[Strings]
FILE0="BalviIndustrialERP.exe"
FILE1="install.ps1"
FILE2="install.cmd"
"@
$sedPath = Join-Path $work 'BalviSetup.sed'
Set-Content -LiteralPath $sedPath -Value $sed -Encoding ASCII
iexpress.exe /Q /N $sedPath
if ($LASTEXITCODE -ne 0) { throw 'IExpress installer build failed.' }
if (-not (Test-Path (Join-Path $out 'BalviIndustrialERP.exe'))) { throw 'Application executable was not created.' }
if (-not (Test-Path (Join-Path $out 'Balvi_Industrial_ERP_Setup.exe'))) { throw 'Installer executable was not created.' }
Write-Host "Application: $source\BalviIndustrialERP.exe"
Write-Host "Installer:   $source\Balvi_Industrial_ERP_Setup.exe"
Pop-Location
