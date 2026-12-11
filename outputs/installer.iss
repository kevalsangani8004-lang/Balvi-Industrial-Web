#define AppName "BALVI Industrial ERP"
#define AppVersion "1.0.0"
[Setup]
AppId={{9BD1B846-2832-41E9-A961-9A1B1E000001}
AppName={#AppName}
AppVersion={#AppVersion}
DefaultDirName={autopf}\BALVI Industrial ERP
DefaultGroupName={#AppName}
OutputDir=dist
OutputBaseFilename=Balvi_Industrial_ERP_Setup
ArchitecturesInstallIn64BitMode=x64
PrivilegesRequired=admin
[Files]
Source: "dist\BalviIndustrialERP\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion
[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\BalviIndustrialERP.exe"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\BalviIndustrialERP.exe"
