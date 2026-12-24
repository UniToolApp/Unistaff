# Architecture

```
┌────────────── Tauri 2 window (no native frame) ──────────────┐
│  React 19 + TypeScript + Tailwind 4  (app/src)                │
│     invoke("engine_call", {method, params})                   │
└───────────────┬──────────────────────────────────────────────┘
                │ Rust (app/src-tauri): spawns the engine, routes replies by id
                ▼ stdin/stdout, one JSON object per line
┌────────────── Python engine (engine/unistaff) ───────────────┐
│  rpc/server.py   Dispatcher, permissions, background jobs      │
│  schema.py       every record kind → SQLite table + UI form    │
│  services/       records, payroll, leave, career, reports,     │
│                  files, backup, updates, templates, audit      │
│  db/             SQLite (WAL), migrations add columns          │
└──────────────────────────────────────────────────────────────┘
```

## Engine

- **One schema, three uses.** `schema.py` declares each kind (employees, documents, leaves, …) with its fields, list columns, filters and search fields. The same declaration creates the table, validates saves, and is sent to the interface (`meta.schema`) to draw forms and lists.
- **Business rules live in hooks** (`services/hooks.py`): leave overlap and balance, duplicate document numbers per year, a promotion updating the employee's grade/stage/salary, a transfer or retirement updating the status, the salary log.
- **One local user.** There is no sign-in screen: the first call creates a single administrator (with no usable password) and every call runs as it, so the activity log still records who-did-what as that account. The role checks remain in the engine.
- **Soft delete** with undo, restore from the trash, and purge. Every change goes to the audit log with the values before and after.
- **Payroll** (`services/payroll.py`) produces one line per shift. A bachelor's holder whose shift is *evening* or *both* gets an evening line, paid from the employee's evening salary or `eveningPct` % of the nominal salary. Whether allowances and the retirement deduction also apply to the evening line is a rule (default: no). Approving a month records advance installments; reopening removes them.
- **Rules** (`services/rules.py`) — salary scale, allowances, leave entitlements, promotion periods, alert windows — are defaults that the administrator edits in Settings.
- **Long work** (exports, backup, demo data, update download) runs as a job the interface polls, so the window never freezes.
- **Updates** read GitHub releases (API, with the Atom feed as fallback), download the installer and check it against the published `SHA256SUMS.txt` before it may run.

## Interface

- Hash router, lazy-loaded pages, a typed Arabic/English dictionary (`lib/i18n.tsx`; labels shared with the engine in `lib/i18n-more.ts`).
- Generic list (`KindView`) and form (`RecordForm`) for every kind; pages add what is special (payroll sheet, leave balances, employee file).
- The window frame is drawn by the app: title, version, and minimise / maximise / close on the right edge. There is no application icon inside the window and no close animation.
- Navigation can sit at the top, either side or as a bottom dock, be reordered and hidden; motion follows `Uni-Transitions-and-Nav-Motion`, components, colours and type follow [DESIGN.md](DESIGN.md).

## Files on disk

`%APPDATA%\com.uni.unistaff\` — `unistaff.db`, `files\` (attachments), `backups\`, `updates\`, `engine-crash.log`.
