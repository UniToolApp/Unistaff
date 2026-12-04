"""SQLite storage: one file in the data folder, schema built from the kinds plus fixed tables."""
from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime
from pathlib import Path
from typing import Any, Iterable

from ..schema import KINDS, table_sql

SCHEMA_VERSION = 1

FIXED = [
    """CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)""",
    """CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL COLLATE NOCASE, full_name TEXT,
        role TEXT NOT NULL, password_hash TEXT NOT NULL, active INTEGER DEFAULT 1,
        created_at TEXT, last_login TEXT)""",
    """CREATE TABLE IF NOT EXISTS audit (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, username TEXT, action TEXT NOT NULL,
        entity TEXT, entity_id INTEGER, summary TEXT, before TEXT, after TEXT)""",
    "CREATE INDEX IF NOT EXISTS ix_audit_ts ON audit(ts)",
    "CREATE INDEX IF NOT EXISTS ix_audit_entity ON audit(entity, entity_id)",
    """CREATE TABLE IF NOT EXISTS attachments (
        id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL, entity_id INTEGER NOT NULL,
        file_name TEXT NOT NULL, stored TEXT NOT NULL, size INTEGER, mime TEXT, added_at TEXT, added_by TEXT)""",
    "CREATE INDEX IF NOT EXISTS ix_att_entity ON attachments(entity, entity_id)",
    """CREATE TABLE IF NOT EXISTS payroll_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT, month TEXT UNIQUE NOT NULL, status TEXT DEFAULT 'draft',
        created_at TEXT, approved_at TEXT, approved_by TEXT, totals TEXT)""",
    """CREATE TABLE IF NOT EXISTS payroll_lines (
        id INTEGER PRIMARY KEY AUTOINCREMENT, run_id INTEGER NOT NULL, employee_id INTEGER NOT NULL, shift TEXT NOT NULL,
        nominal REAL, allowances REAL, rewards REAL, gross REAL, deductions REAL, net REAL, detail TEXT)""",
    "CREATE INDEX IF NOT EXISTS ix_pl_run ON payroll_lines(run_id)",
    """CREATE TABLE IF NOT EXISTS salary_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, employee_id INTEGER, field TEXT, old_value TEXT, new_value TEXT,
        reason TEXT, username TEXT)""",
    """CREATE TABLE IF NOT EXISTS doc_templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, doc_type TEXT, body TEXT, updated_at TEXT)""",
]


def now() -> str:
    return datetime.now().isoformat(timespec="seconds")


class Database:
    """A single connection shared by threads behind a re-entrant lock."""

    def __init__(self, path: Path | str):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self.conn = sqlite3.connect(str(self.path), check_same_thread=False, isolation_level=None)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("PRAGMA foreign_keys=ON")
        self.migrate()

    # ------------------------------------------------------------------ schema
    def migrate(self) -> None:
        with self.lock:
            for s in FIXED:
                self.conn.execute(s)
            for kind in KINDS.values():
                for s in table_sql(kind):
                    self.conn.execute(s)
                # columns added to a kind later are added to old databases
                have = {r[1] for r in self.conn.execute(f"PRAGMA table_info({kind.name})")}
                from ..schema import SQL_TYPES
                for f in kind.fields:
                    if f.key not in have:
                        self.conn.execute(f"ALTER TABLE {kind.name} ADD COLUMN {f.key} {SQL_TYPES.get(f.type, 'TEXT')}")
                        have.add(f.key)
            self.set_meta("schema_version", SCHEMA_VERSION)

    # ------------------------------------------------------------------ helpers
    def q(self, sql: str, args: Iterable[Any] = ()) -> list[dict]:
        with self.lock:
            return [dict(r) for r in self.conn.execute(sql, tuple(args)).fetchall()]

    def one(self, sql: str, args: Iterable[Any] = ()) -> dict | None:
        with self.lock:
            r = self.conn.execute(sql, tuple(args)).fetchone()
            return dict(r) if r else None

    def val(self, sql: str, args: Iterable[Any] = ()) -> Any:
        with self.lock:
            r = self.conn.execute(sql, tuple(args)).fetchone()
            return r[0] if r else None

    def ex(self, sql: str, args: Iterable[Any] = ()) -> int:
        with self.lock:
            cur = self.conn.execute(sql, tuple(args))
            return cur.lastrowid or cur.rowcount

    def tx(self):
        return _Tx(self)

    def get_meta(self, key: str, default: Any = None) -> Any:
        r = self.one("SELECT value FROM meta WHERE key=?", (key,))
        return json.loads(r["value"]) if r else default

    def set_meta(self, key: str, value: Any) -> None:
        self.ex("INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                (key, json.dumps(value, ensure_ascii=False)))

    def close(self) -> None:
        with self.lock:
            self.conn.close()


class _Tx:
    def __init__(self, db: Database):
        self.db = db

    def __enter__(self):
        self.db.lock.acquire()
        self.db.conn.execute("BEGIN")
        return self.db

    def __exit__(self, et, ev, tb):
        try:
            self.db.conn.execute("ROLLBACK" if et else "COMMIT")
        finally:
            self.db.lock.release()
        return False
