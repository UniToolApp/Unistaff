"""Attachments (PDF and images) stored inside the data folder and linked to any record."""
from __future__ import annotations

import base64
import mimetypes
import shutil
import uuid
from datetime import date
from pathlib import Path

from ..db import now
from ..rpc.server import Ctx, ServiceError, rpc
from ..schema import KINDS
from .audit import audit

ALLOWED = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tif", ".tiff", ".doc", ".docx", ".xls", ".xlsx"}
MAX_BYTES = 50 * 1024 * 1024


def _files_dir(ctx: Ctx) -> Path:
    d = ctx.data_dir / "files" / str(date.today().year)
    d.mkdir(parents=True, exist_ok=True)
    return d


def _check_entity(ctx: Ctx, entity: str, entity_id: int, level: str) -> None:
    k = KINDS.get(entity)
    if not k:
        raise ServiceError("unknown_kind", f"Unknown kind {entity}")
    ctx.require(k.group, level)
    if not ctx.db.val(f"SELECT 1 FROM {entity} WHERE id=?", (entity_id,)):
        raise ServiceError("not_found", "Record not found")


def path_of(ctx: Ctx, att_id: int) -> Path:
    a = ctx.db.one("SELECT * FROM attachments WHERE id=?", (att_id,))
    if not a:
        raise ServiceError("not_found", "File not found")
    p = (ctx.data_dir / a["stored"]).resolve()
    if ctx.data_dir.resolve() not in p.parents or not p.exists():
        raise ServiceError("not_found", "File missing from the data folder")
    return p


def _store(ctx: Ctx, entity: str, entity_id: int, name: str, write) -> dict:
    ext = Path(name).suffix.lower()
    if ext not in ALLOWED:
        raise ServiceError("unsupported_file", "This file type is not supported", {"name": name})
    dest = _files_dir(ctx) / f"{uuid.uuid4().hex}{ext}"
    write(dest)
    size = dest.stat().st_size
    if size > MAX_BYTES:
        dest.unlink(missing_ok=True)
        raise ServiceError("too_large", "File is larger than 50 MB", {"name": name})
    rel = dest.relative_to(ctx.data_dir).as_posix()
    aid = ctx.db.ex("INSERT INTO attachments(entity,entity_id,file_name,stored,size,mime,added_at,added_by) VALUES(?,?,?,?,?,?,?,?)",
                    (entity, entity_id, Path(name).name, rel, size, mimetypes.guess_type(name)[0], now(), ctx.username))
    audit(ctx, "attach", entity, entity_id, Path(name).name)
    return ctx.db.one("SELECT id, file_name, size, mime, added_at FROM attachments WHERE id=?", (aid,))


@rpc("files.add")
def add(ctx: Ctx, entity: str, entity_id: int, paths: list[str]) -> list[dict]:
    _check_entity(ctx, entity, entity_id, "write")
    out = []
    for p in paths:
        src = Path(p)
        if not src.is_file():
            raise ServiceError("not_found", "File not found", {"name": p})
        out.append(_store(ctx, entity, entity_id, src.name, lambda d, s=src: shutil.copyfile(s, d)))
    return out


@rpc("files.addData")
def add_data(ctx: Ctx, entity: str, entity_id: int, name: str, data: str) -> dict:
    _check_entity(ctx, entity, entity_id, "write")
    raw = base64.b64decode(data)
    return _store(ctx, entity, entity_id, name, lambda d: d.write_bytes(raw))


@rpc("files.list", unlocked=True)
def list_files(ctx: Ctx, entity: str, entity_id: int) -> list[dict]:
    _check_entity(ctx, entity, entity_id, "read")
    return ctx.db.q("SELECT id, file_name, size, mime, added_at FROM attachments WHERE entity=? AND entity_id=? ORDER BY id",
                    (entity, entity_id))


@rpc("files.path", unlocked=True)
def file_path(ctx: Ctx, id: int) -> str:
    a = ctx.db.one("SELECT entity, entity_id FROM attachments WHERE id=?", (id,))
    if not a:
        raise ServiceError("not_found", "File not found")
    _check_entity(ctx, a["entity"], a["entity_id"], "read")
    return str(path_of(ctx, id))


@rpc("files.data", unlocked=True)
def file_data(ctx: Ctx, id: int) -> dict:
    p = Path(file_path(ctx, id))
    return {"name": p.name, "mime": mimetypes.guess_type(p.name)[0], "data": base64.b64encode(p.read_bytes()).decode()}


@rpc("files.remove")
def remove(ctx: Ctx, id: int) -> bool:
    a = ctx.db.one("SELECT * FROM attachments WHERE id=?", (id,))
    if not a:
        return False
    _check_entity(ctx, a["entity"], a["entity_id"], "write")
    try:
        path_of(ctx, id).unlink()
    except (ServiceError, OSError):
        pass
    ctx.db.ex("DELETE FROM attachments WHERE id=?", (id,))
    audit(ctx, "detach", a["entity"], a["entity_id"], a["file_name"])
    return True


@rpc("files.search", perm=("hr", "read"), unlocked=True)
def search(ctx: Ctx, q: str = "", entity: str = "", limit: int = 200) -> list[dict]:
    where, args = ["1=1"], []
    if q:
        where.append("a.file_name LIKE ?")
        args.append(f"%{q}%")
    if entity:
        where.append("a.entity=?")
        args.append(entity)
    return ctx.db.q("SELECT a.*, CASE WHEN a.entity='personal_docs' THEN (SELECT employee_id FROM personal_docs p WHERE p.id=a.entity_id) END owner_employee "
                    f"FROM attachments a WHERE {' AND '.join(where)} ORDER BY a.id DESC LIMIT ?", args + [limit])
