# Freeze the Python engine into app/src-tauri/resources/engine/ (one folder, no console window needed: Tauri hides it).
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location "$root/engine"
python -m pip install --upgrade pip
python -m pip install -c constraints.txt . pyinstaller
$out = "$root/app/src-tauri/resources"
if (Test-Path "$out/engine") { Remove-Item -Recurse -Force "$out/engine" }
python -m PyInstaller --noconfirm --clean --onedir --name unistaff-engine `
  --collect-data unistaff --collect-data reportlab --collect-submodules unistaff --exclude-module numpy --exclude-module lxml --exclude-module yaml --exclude-module fontTools --exclude-module tkinter `
  --distpath "$out" --workpath "$env:TEMP/unistaff-build" --specpath "$env:TEMP/unistaff-build" `
  "$root/scripts/engine_entry.py"
Rename-Item "$out/unistaff-engine" "engine"
& "$out/engine/unistaff-engine.exe" --version
