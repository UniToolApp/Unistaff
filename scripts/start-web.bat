@echo off
rem Run UniStaff in the browser (development / quick look). Needs Python 3.11+ and Node 20+.
cd /d "%~dp0..\app"
if not exist node_modules call npm ci
call npm run build
cd /d "%~dp0..\engine"
python -m pip install -q -c constraints.txt -e .
start "" http://127.0.0.1:8765
python -m unistaff --web 127.0.0.1:8765
