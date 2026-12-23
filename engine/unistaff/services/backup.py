"""Backup to one .zip (database + attached files) and restore from it."""
from __future__ import annotations

import base64
import json
import shutil
import sqlite3
import tempfile
import zipfile
import zlib
from datetime import datetime
from pathlib import Path

from .. import __version__
from ..db import Database
from ..rpc.server import Ctx, Job, ServiceError, rpc
from .audit import audit

MAGIC = "unistaff-backup"


def make_backup(ctx: Ctx, dest: Path, job: Job | None = None) -> Path:
    files = [p for p in (ctx.data_dir / "files").rglob("*") if p.is_file()] if (ctx.data_dir / "files").exists() else []
    if job:
        job.total = len(files) + 1
    with tempfile.TemporaryDirectory() as tmp:
        snap = Path(tmp) / "unistaff.db"
        with ctx.db.lock:
            dst = sqlite3.connect(snap)
            ctx.db.conn.backup(dst)
            dst.close()
        dest.parent.mkdir(parents=True, exist_ok=True)
        # written beside the target and renamed when complete: a stopped backup never looks like a good one
        part = dest.with_name(dest.name + ".part")
        try:
            with zipfile.ZipFile(part, "w", zipfile.ZIP_DEFLATED) as z:
                z.writestr("manifest.json", json.dumps({"magic": MAGIC, "version": __version__, "created": datetime.now().isoformat(),
                                                        "files": len(files)}))
                z.write(snap, "unistaff.db")
                if job:
                    job.step(1, "database")
                for p in files:
                    if p.exists():  # an attachment may be removed meanwhile
                        z.write(p, p.relative_to(ctx.data_dir).as_posix())
                    if job:
                        job.step(1)
            part.replace(dest)
        finally:
            part.unlink(missing_ok=True)
    return dest


def _check_db(path: Path) -> None:
    """Refuse a damaged database before anything of the current data is touched."""
    try:
        con = sqlite3.connect(path)
        try:
            ok = con.execute("PRAGMA quick_check").fetchone()[0] == "ok"
            tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        finally:
            con.close()
    except sqlite3.DatabaseError:
        ok, tables = False, set()
    if not ok or not {"meta", "users", "employees"} <= tables:
        raise ServiceError("damaged_backup", "The database in this backup is damaged")


@rpc("backup.create", perm=("admin", "write"))
def create(ctx: Ctx, path: str | None = None) -> dict:
    def work(job: Job):
        if path:
            dest = Path(path)
        else:
            dest = ctx.data_dir / "backups" / f"UniStaff-{datetime.now().strftime('%Y%m%d-%H%M%S')}.zip"
        make_backup(ctx, dest, job)
        audit(ctx, "backup", None, None, dest.name)
        return {"path": str(dest), "size": dest.stat().st_size}
    return ctx.start_job("backup", work)


@rpc("backup.list", perm=("admin", "read"), unlocked=True)
def list_backups(ctx: Ctx) -> list[dict]:
    d = ctx.data_dir / "backups"
    if not d.exists():
        return []
    return [{"name": p.name, "path": str(p), "size": p.stat().st_size, "time": datetime.fromtimestamp(p.stat().st_mtime).isoformat()}
            for p in sorted(d.glob("*.zip"), key=lambda p: p.stat().st_mtime, reverse=True)]


@rpc("backup.restore", perm=("admin", "write"))
def restore(ctx: Ctx, path: str | None = None, data: str | None = None) -> dict:
    """Replace the current data with a backup. A safety backup of the current data is made first."""
    tmpdir = Path(tempfile.mkdtemp())
    try:
        src = Path(path) if path else tmpdir / "in.zip"
        if data:
            src.write_bytes(base64.b64decode(data))
        if not zipfile.is_zipfile(src):
            raise ServiceError("bad_backup", "Not a UniStaff backup")
        with zipfile.ZipFile(src) as z:
            try:
                man = json.loads(z.read("manifest.json"))
            except (KeyError, ValueError, zipfile.BadZipFile):
                raise ServiceError("bad_backup", "Not a UniStaff backup") from None
            if man.get("magic") != MAGIC or "unistaff.db" not in z.namelist():
                raise ServiceError("bad_backup", "Not a UniStaff backup")
            for n in z.namelist():
                if n.startswith("/") or ".." in Path(n).parts:
                    raise ServiceError("bad_backup", "Unsafe path in backup")
            try:
                z.extractall(tmpdir / "x")
            except (zipfile.BadZipFile, zlib.error, EOFError):
                raise ServiceError("damaged_backup", "The backup file is damaged") from None
        _check_db(tmpdir / "x" / "unistaff.db")
        safety = make_backup(ctx, ctx.data_dir / "backups" / f"before-restore-{datetime.now().strftime('%Y%m%d-%H%M%S')}.zip")
        user = ctx.user
        live, old = ctx.data_dir / "files", ctx.data_dir / "files.old"
        shutil.rmtree(old, ignore_errors=True)
        with ctx.db.lock:
            # the current data is set aside, not deleted, until the restored data opens
            snap = tmpdir / "current.db"
            keep = sqlite3.connect(snap)
            ctx.db.conn.backup(keep)
            keep.close()
            ctx.db.close()
            if live.exists():
                live.rename(old)
            try:
                _swap_db(ctx, tmpdir / "x" / "unistaff.db")
                if (tmpdir / "x" / "files").exists():
                    shutil.copytree(tmpdir / "x" / "files", live)
            except Exception:
                shutil.rmtree(live, ignore_errors=True)
                if old.exists():
                    old.rename(live)
                _swap_db(ctx, snap)
                raise
        shutil.rmtree(old, ignore_errors=True)
        # keep the session only if the same account exists in the restored data
        u = ctx.db.one("SELECT * FROM users WHERE username=? AND active=1", (user["username"],)) if user else None
        ctx.user = u
        if u:
            audit(ctx, "restore", None, None, src.name)
        return {"restored": man, "safety": str(safety), "signedOut": u is None}
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


def _swap_db(ctx: Ctx, src: Path) -> None:
    try:
        ctx.db.close()
    except sqlite3.Error:
        pass
    for suffix in ("", "-wal", "-shm"):
        (ctx.data_dir / f"unistaff.db{suffix}").unlink(missing_ok=True)
    shutil.copyfile(src, ctx.data_dir / "unistaff.db")
    ctx.db = Database(ctx.data_dir / "unistaff.db")


@rpc("backup.openFolder", perm=("admin", "read"), unlocked=True)
def folder(ctx: Ctx) -> str:
    d = ctx.data_dir / "backups"
    d.mkdir(exist_ok=True)
    return str(d)
