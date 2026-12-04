<p align="center"><img src="docs/assets/icon.png" width="96" alt=""></p>

<h1 align="center">UniStaff</h1>
<p align="center">Department Administration System — employees, official documents, leave, payroll and reports, on one Windows computer.</p>
<p align="center"><a href="README.ar.md">العربية</a> · <a href="https://github.com/iraqi-man1/unistaff/releases/latest">Download</a> · <a href="docs/GUIDE.ar.md">Guide (Arabic)</a></p>

---

UniStaff keeps a department's staff records and their administrative and financial transactions in one place: a file per employee, every official letter with its scan, leave balances, promotions and yearly bonuses, the monthly payroll and the reports the department sends upward. It runs offline; the data never leaves the computer.

## What it does

| | |
|---|---|
| **Employee file** | Personal, job and degree data, grade and stage, service length, next bonus and promotion (thanks letters counted), leave balance, this month's salary, every transaction on one timeline, the whole file printed as one PDF. |
| **Official documents** | Incoming and outgoing letters of every type, PDF and image attachments, search by number, date and type, letters generated from templates. |
| **Leave** | Requests, approval, return to work, yearly balances with carry-over, warning when a request exceeds the balance. |
| **Payroll** | Monthly sheet with allowances, deductions, salary cuts, rewards and advance installments. Holders of a bachelor's degree who work the evening shift get a **separate evening line**. Compare months, see every salary change. |
| **Career** | Upcoming bonuses and promotions, promotions history, transfers and secondments. |
| **Follow-up** | Assignments, attendance, recognition and penalties, training and missions, evaluations, contracts, retirement, advances and assets, tasks. |
| **Archive and reports** | Search everything at once; 14 reports exported to Excel and PDF in Arabic or English. |
| **System** | No sign-in (one user, one computer), activity log with before/after, backup and restore, editable payroll and leave rules, updates from GitHub verified with SHA-256. |

## Install

Download `UniStaff_x.y.z_x64-setup.exe` from [Releases](https://github.com/iraqi-man1/unistaff/releases/latest) and run it. No administrator rights are needed. Windows may show *“Windows protected your PC”* because the installer is not signed yet: choose **More info → Run anyway**.

UniStaff is made for one person on one computer: it opens straight to the dashboard, with no account or password. **Try an example** on the dashboard fills the program with sample data so every section can be explored.

## Build from source

Requirements: Python 3.11+, Node 20+, Rust stable, and on Windows the WebView2 runtime (already part of Windows 10/11).

```bash
cd engine && python -m pip install -c constraints.txt -e ".[dev]" && python -m pytest -q
```

```bash
cd app && npm ci && npm run build
```

Run in a browser without building the desktop shell:

```bash
./scripts/start-web.sh
```

Desktop development (engine from source):

```bash
cd app && UNISTAFF_ENGINE_PYTHON=python npx tauri dev
```

Windows installer: `scripts/build-engine.ps1`, then `cd app && npx tauri build`. CI does both on every push and publishes a release with checksums for each `v*` tag.

## How it is built

A Tauri 2 window draws the React interface; a Python engine, frozen with PyInstaller and shipped inside the installer, owns the SQLite database and answers JSON-RPC over stdin/stdout. See [ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Data

Everything lives in `%APPDATA%\com.uni.unistaff`: the database, attached files and backups. Settings → Data makes a backup or restores one.

---

<p align="center">Made by Uni</p>
