#!/usr/bin/env bash
# Run UniStaff in the browser without installing anything but Python and Node (development / quick look).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root/app" && [ -d node_modules ] || npm ci
npm run build
cd "$root/engine" && python3 -m pip install -q -c constraints.txt -e .
echo "Open http://127.0.0.1:8765"
python3 -m unistaff --web 127.0.0.1:8765
