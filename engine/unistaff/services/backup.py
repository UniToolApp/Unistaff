"""Backup to one .zip (database + attached files) and restore from it."""
from __future__ import annotations

import base64
import json
import shutil
import sqlite3
import tempfile
import zipfile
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
        with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("manifest.json", json.dumps({"magic": MAGIC, "version": __version__, "created": datetime.now().isoformat(),
                                                    "files": len(files)}))
            z.write(snap, "unistaff.db")
            if job:
                job.step(1, "database")
            for p in files:
                z.write(p, p.relative_to(ctx.data_dir).as_posix())
                if job:
                    job.step(1)
    return dest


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
            except KeyError:
                raise ServiceError("bad_backup", "Not a UniStaff backup")
            if man.get("magic") != MAGIC or "unistaff.db" not in z.namelist():
                raise ServiceError("bad_backup", "Not a UniStaff backup")
            for n in z.namelist():
                if n.startswith("/") or ".." in Path(n).parts:
                    raise ServiceError("bad_backup", "Unsafe path in backup")
            z.extractall(tmpdir / "x")
        safety = make_backup(ctx, ctx.data_dir / "backups" / f"before-restore-{datetime.now().strftime('%Y%m%d-%H%M%S')}.zip")
        user = ctx.user
        with ctx.db.lock:
            ctx.db.close()
            for suffix in ("", "-wal", "-shm"):
                (ctx.data_dir / f"unistaff.db{suffix}").unlink(missing_ok=True)
            shutil.copyfile(tmpdir / "x" / "unistaff.db", ctx.data_dir / "unistaff.db")
            if (ctx.data_dir / "files").exists():
                shutil.rmtree(ctx.data_dir / "files")
            if (tmpdir / "x" / "files").exists():
                shutil.copytree(tmpdir / "x" / "files", ctx.data_dir / "files")
            ctx.db = Database(ctx.data_dir / "unistaff.db")
        # keep the session only if the same account exists in the restored data
        u = ctx.db.one("SELECT * FROM users WHERE username=? AND active=1", (user["username"],)) if user else None
        ctx.user = u
        if u:
            audit(ctx, "restore", None, None, src.name)
        return {"restored": man, "safety": str(safety), "signedOut": u is None}
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


@rpc("backup.openFolder", perm=("admin", "read"), unlocked=True)
def folder(ctx: Ctx) -> str:
    d = ctx.data_dir / "backups"
    d.mkdir(exist_ok=True)
    return str(d)
