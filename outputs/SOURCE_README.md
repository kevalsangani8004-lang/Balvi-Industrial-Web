# BALVI ERP source code

This package contains the source used to build the latest BALVI Industrial ERP desktop application.

## Build on Windows

1. Install Python 3.10 or newer.
2. Extract this ZIP file.
3. Open PowerShell in the extracted `BALVI_ERP_Source_Code` folder.
4. Run `.outputsuild.ps1`.

The build script creates the desktop application and installer in `outputs`. The build requires an internet connection to download Python build dependencies the first time it runs.

## Main source files

- `outputs/Balvi_ERP.html` — ERP interface and application behavior.
- `outputs/balvi_desktop.py` — Windows desktop shell.
- `finished_products.py` — finished-products database and API.
- `outputs/balvi.ico` — BALVI application icon.

## Data note

This source matches the latest local desktop build. It stores each computer's data locally. Automatic cross-computer cloud synchronization is not included in this build. Use the in-app full JSON backup and restore to transfer records.
