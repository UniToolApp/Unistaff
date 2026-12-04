#!/usr/bin/env bash
# Freeze the Python engine into app/src-tauri/resources/engine/ (Linux/macOS developer builds).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root/engine"
python3 -m pip install -c constraints.txt . pyinstaller
out="$root/app/src-tauri/resources"
rm -rf "$out/engine" "$out/unistaff-engine"
python3 -m PyInstaller --noconfirm --clean --onedir --name unistaff-engine \
  --collect-data unistaff --collect-data reportlab --collect-submodules unistaff --exclude-module numpy --exclude-module lxml --exclude-module yaml --exclude-module fontTools --exclude-module tkinter \
  --distpath "$out" --workpath /tmp/unistaff-build --specpath /tmp/unistaff-build "$root/scripts/engine_entry.py"
mv "$out/unistaff-engine" "$out/engine"
"$out/engine/unistaff-engine" --version
