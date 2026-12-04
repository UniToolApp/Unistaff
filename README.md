<p align="center"><img src="docs/assets/icon.png" width="96" alt="UniStaff icon"></p>

<h1 align="center">UniStaff</h1>
<p align="center">Department administration for one Windows computer: employees, official documents, leave, payroll and reports. Offline, with your data kept on the machine.</p>

<p align="center">
  <a href="https://github.com/UniToolApp/Unistaff/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/UniToolApp/Unistaff?label=release&color=2e7d57"></a>
  <a href="https://github.com/UniToolApp/Unistaff/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/UniToolApp/Unistaff/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows-0078d4">
  <img alt="Offline" src="https://img.shields.io/badge/data-offline-2e7d57">
</p>

<p align="center">
  <a href="README.ar.md">العربية</a> ·
  <a href="https://github.com/UniToolApp/Unistaff/releases/latest">Download</a> ·
  <a href="docs/GUIDE.ar.md">Guide (Arabic)</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

---

## See it working

<p align="center"><img src="docs/screenshots/demo.gif" width="860" alt="A short tour: dashboard, employees, new employee, employee file, leave limits, payroll"></p>

## What's new in 0.3.0

- **Add employee:** job title, specialization, university, department, division and unit are typed once and offered afterwards. Grade and stage are optional.
- **Official papers in the employee form:** each paper is scanned or attached as its own named file, and new names are kept for the next employee.
- **Leave limit and hourly leave:** days over a monthly or yearly limit, and hourly leave, are deducted from the next month's salary.
- **Advances:** repaid over a number of months or by a fixed installment, with an optional late fine.
- **Top bar** shows every section's name, and buttons use the app's colour in light and dark mode.
- **Excel and PDF reports** follow the department's template, and wrapped Arabic lines in PDFs now read in the right order.

Full list: [CHANGELOG.md](CHANGELOG.md).

## How leave reaches the salary

```mermaid
flowchart LR
    A[Leave approved] --> B{Type is hourly?}
    B -- no --> C{Days over the limit?}
    B -- yes --> D{Hourly count above the free allowance?}
    C -- yes --> E[Excess days]
    C -- no --> F[Balance only]
    D -- yes --> G[Every N hourly = one day, rest carries over]
    D -- no --> F
    E --> H[Next month's payroll: deducted at one day's pay or a set amount]
    G --> H
    H --> I[Net salary]
```

## Screenshots

<p align="center"><img src="docs/screenshots/dashboard.png" width="860" alt="Dashboard"></p>

<table>
  <tr>
    <td><img src="docs/screenshots/employee-file.png" alt="Employee file"></td>
    <td><img src="docs/screenshots/leave-limits.png" alt="Leave limits and hourly leave"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/payroll.png" alt="Monthly payroll"></td>
    <td><img src="docs/screenshots/reports.png" alt="Reports"></td>
  </tr>
</table>

## Features

| Area | What you get |
|---|---|
| **Employee file** | Personal, job and degree data, grade and stage (optional), service length, next bonus and promotion, leave balance, this month's salary, every transaction on one timeline, the whole file printed as one PDF. |
| **Official papers** | Degree, residence card, appointment order and other papers, each scanned or attached as its own file, with expiry alerts. |
| **Documents** | Incoming and outgoing letters of every type, PDF and image attachments, search by number, date and type, letters generated from templates. |
| **Leave** | Requests, approval, return to work, yearly balances with carry-over, a monthly or yearly leave limit, and hourly leave deducted from the next salary. |
| **Payroll** | Monthly sheet with allowances, deductions, salary cuts, rewards and advance installments. Bachelor's holders on the evening shift get a **separate evening line**. Compare months and see every salary change. |
| **Advances** | Repaid over a number of months or by a fixed installment, with an optional late fine. |
| **Career** | Upcoming bonuses and promotions, promotion history, transfers and secondments. |
| **Follow-up** | Assignments, attendance, recognition and penalties, training and missions, evaluations, contracts, retirement, assets, tasks. |
| **Saved lists** | Job titles, specializations, universities and departments are typed once and offered afterwards. |
| **Archive and reports** | Search everything at once; 14 reports exported to Excel and PDF in Arabic or English, styled with the department's colours. |
| **System** | No sign-in (one user, one computer), activity log with before and after values, backup and restore, editable payroll and leave rules, updates from GitHub verified with SHA-256. |

## Install

1. Download `UniStaff_x.y.z_x64-setup.exe` from the [latest release](https://github.com/UniToolApp/Unistaff/releases/latest) and run it. Administrator rights are not needed.
2. If Windows shows *“Windows protected your PC”*, choose **More info → Run anyway**. The installer is not code-signed yet.
3. Open the app. **Try an example** on the dashboard fills it with sample data so you can explore every section.

Verify the download against `SHA256SUMS.txt` on the release page:

```bash
certutil -hashfile UniStaff_x.y.z_x64-setup.exe SHA256
```

## Build from source

Requirements: Python 3.11+, Node 20+, Rust stable, and WebView2 (already part of Windows 10/11).

```bash
cd engine && python -m pip install -c constraints.txt -e ".[dev]" && python -m pytest -q
cd app && npm ci && npm run build
```

Run in a browser without building the desktop shell:

```bash
./scripts/start-web.sh
```

Desktop development, using the engine from source:

```bash
cd app && UNISTAFF_ENGINE_PYTHON=python npx tauri dev
```

The Windows installer is built by `scripts/build-engine.ps1` followed by `npx tauri build`. CI does both on every push and publishes a release with checksums for each `v*` tag.

## How it is built

A Tauri 2 window draws the React interface. A Python engine, frozen with PyInstaller and shipped inside the installer, owns the SQLite database and answers JSON-RPC over stdin and stdout. See [ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Your data

Everything lives in `%APPDATA%\com.uni.unistaff`: the database, attached files and backups. Settings → Data makes a backup or restores one.

---

<p align="center">Made by Uni</p>
