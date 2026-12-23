"""Generic records: list, get, save, delete (soft, undoable), restore and duplicate for every kind."""
from __future__ import annotations

import math
import re
from datetime import date, timedelta
from typing import Any

from ..db import now
from ..rpc.server import Ctx, ServiceError, rpc
from ..schema import KINDS, Kind
from .audit import audit

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
MONTH_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")

# kinds whose records may hang under an employee (shown in the employee file)
EMPLOYEE_KINDS = [k for k, v in KINDS.items() if v.employee]
# kinds that cannot exist without their employee (a document or a task may stand alone)
OWNED_KINDS = [k for k, v in KINDS.items() if (f := v.field("employee_id")) and f.required]


def kind_of(name: str) -> Kind:
    k = KINDS.get(name)
    if not k:
        raise ServiceError("unknown_kind", f"Unknown kind {name}")
    return k


def parse_date(s: Any) -> date | None:
    if not s:
        return None
    try:
        return date.fromisoformat(str(s)[:10])
    except ValueError:
        return None


def clean(ctx: Ctx, kind: Kind, rec: dict, partial: bool = False) -> dict:
    """Validate and normalise one record. Raises ServiceError('invalid', …, {field})."""
    out: dict[str, Any] = {}
    for f in kind.fields:
        if partial and f.key not in rec:
            continue
        v = rec.get(f.key, f.default if not rec.get("id") else None)
        if isinstance(v, str):
            v = v.strip()
        if v in ("", None):
            v = None
        if v is None:
            if f.required:
                raise ServiceError("required", f"{f.key} is required", {"field": f.key})
            out[f.key] = None
            continue
        try:
            if f.type in ("int", "employee", "document"):
                v = int(v)
                if v < 0:  # counts, days, minutes and links are never negative
                    raise ValueError
            elif f.type in ("money", "percent"):
                v = round(float(str(v).replace(",", "")), 2)
                if v < 0 or not math.isfinite(v):
                    raise ValueError
            elif f.type == "bool":
                v = 1 if v in (True, 1, "1", "true", "yes") else 0
            elif f.type == "date":
                if not DATE_RE.match(str(v)) or not parse_date(v):
                    raise ValueError
            elif f.type == "month":
                if not MONTH_RE.match(str(v)):
                    raise ValueError
            elif f.type == "select":
                if v not in f.options:
                    raise ValueError
            elif f.type in ("text", "combo"):
                v = " ".join(str(v).split())  # exactly one space between words (names print cleanly)
        except (TypeError, ValueError, OverflowError):
            raise ServiceError("invalid", f"{f.key} is invalid", {"field": f.key, "value": rec.get(f.key)})
        if f.type == "employee" and not ctx.db.val("SELECT 1 FROM employees WHERE id=?", (v,)):
            raise ServiceError("invalid", "Employee not found", {"field": f.key})
        if f.type == "document" and not ctx.db.val("SELECT 1 FROM documents WHERE id=?", (v,)):
            raise ServiceError("invalid", "Document not found", {"field": f.key})
        out[f.key] = v
    # cross-field rules
    for a, b in (("start_date", "end_date"), ("delivered_date", "returned_date")):
        if parse_date(out.get(a)) and parse_date(out.get(b)) and parse_date(out[b]) < parse_date(out[a]):
            raise ServiceError("date_order", "End date is before start date", {"field": b})
    return out


def like(q: str) -> str:
    """A LIKE pattern that finds ``q`` literally (use with ``ESCAPE '\\'``)."""
    return "%" + re.sub(r"([\\%_])", r"\\\1", q) + "%"


def state_where(kind: str, state: str) -> tuple[str, list]:
    """SQL for the calculated states shown in lists: active / ended (by end date) and overdue tasks."""
    today = date.today().isoformat()
    if kind in ("assignments", "contracts"):
        if state == "active":
            return "(t.end_date IS NULL OR t.end_date>=?)", [today]
        if state == "ended":
            return "t.end_date<?", [today]
    if kind == "tasks" and state == "overdue":
        return "(t.due_date<? AND t.status IN ('open','in_progress'))", [today]
    raise ServiceError("invalid", "Unknown state", {"field": "state"})


def enrich(ctx: Ctx, kind: Kind, rows: list[dict]) -> list[dict]:
    if not rows:
        return rows
    emp_ids = {r.get("employee_id") for r in rows if r.get("employee_id")}
    doc_ids = {r.get(k) for r in rows for k in ("doc_id", "related_doc_id") if r.get(k)}
    emps = {}
    if emp_ids:
        ph = ",".join("?" * len(emp_ids))
        emps = {e["id"]: e for e in ctx.db.q(
            f"SELECT id, full_name, emp_no, degree, shift, department FROM employees WHERE id IN ({ph})", list(emp_ids))}
    docs = {}
    if doc_ids:
        ph = ",".join("?" * len(doc_ids))
        docs = {d["id"]: d for d in ctx.db.q(f"SELECT id, doc_no, doc_date, subject FROM documents WHERE id IN ({ph})", list(doc_ids))}
    ids = [r["id"] for r in rows]
    ph = ",".join("?" * len(ids))
    att = {a["entity_id"]: a["n"] for a in ctx.db.q(
        f"SELECT entity_id, COUNT(*) n FROM attachments WHERE entity=? AND entity_id IN ({ph}) GROUP BY entity_id", [kind.name] + ids)}
    today = date.today()
    for r in rows:
        if r.get("employee_id") in emps:
            e = emps[r["employee_id"]]
            r["employee_name"] = e["full_name"]
            r["employee_no"] = e["emp_no"]
        for k in ("doc_id", "related_doc_id"):
            if r.get(k) in docs:
                r[k + "_label"] = f"{docs[r[k]]['doc_no']} · {docs[r[k]]['doc_date'] or ''}"
        r["attachments"] = att.get(r["id"], 0)
        if kind.name == "assignments":
            end = parse_date(r.get("end_date"))
            r["state"] = "ended" if end and end < today else "active"
        elif kind.name == "advances":
            from .payroll import advance_state
            paid = ctx.db.val("SELECT COALESCE(SUM(amount),0) FROM advance_payments WHERE advance_id=? AND deleted_at IS NULL", (r["id"],))
            r["paid"] = paid
            r["remaining"] = round((r.get("amount") or 0) - paid, 2)
            if r.get("start_month") and r.get("months"):
                y, m = int(r["start_month"][:4]), int(r["start_month"][5:7]) + int(r["months"]) - 1
                r["end_month"] = f"{y + (m - 1) // 12}-{(m - 1) % 12 + 1:02d}"
            st = advance_state(ctx, r, today.isoformat()[:7]) if r["remaining"] > 0.001 else None
            r["overdue"] = st["arrears"] if st else 0
            r["state"] = "done" if r["remaining"] <= 0.001 else "late" if r["overdue"] else "active"
        elif kind.name == "tasks":
            due = parse_date(r.get("due_date"))
            r["overdue"] = bool(due and due < today and r.get("status") in ("open", "in_progress"))
        elif kind.name == "contracts":
            end = parse_date(r.get("end_date"))
            r["state"] = "ended" if end and end < today else "active"
    return rows


@rpc("records.list", unlocked=True)
def list_records(ctx: Ctx, kind: str, q: str = "", filters: dict | None = None, employee_id: int | None = None,
                 date_from: str = "", date_to: str = "", sort: str = "", desc: bool = True, limit: int = 500,
                 offset: int = 0, deleted: bool = False, ids: list[int] | None = None, state: str = "") -> dict:
    k = kind_of(kind)
    ctx.require(k.group, "read")
    where = ["t.deleted_at IS NOT NULL" if deleted else "t.deleted_at IS NULL"]
    args: list[Any] = []
    if q:
        terms = [f"t.{c} LIKE ? ESCAPE '\\'" for c in k.search]
        if k.field("employee_id"):
            terms.append("e.full_name LIKE ? ESCAPE '\\'")
        if k.field("doc_id"):
            terms.append("d.doc_no LIKE ? ESCAPE '\\'")
        if terms:
            where.append("(" + " OR ".join(terms) + ")")
            args += [like(q)] * len(terms)
    if state:
        w, a = state_where(k.name, state)
        where.append(w)
        args += a
    for key, v in (filters or {}).items():
        f = k.field(key)
        if f is None or v in (None, "", []):
            continue
        if isinstance(v, list):
            where.append(f"t.{key} IN ({','.join('?' * len(v))})")
            args += v
        else:
            where.append(f"t.{key}=?")
            args.append(v)
    if employee_id and k.field("employee_id"):
        where.append("t.employee_id=?")
        args.append(employee_id)
    if ids is not None:  # an empty selection is an empty list, not "everything"
        where.append(f"t.id IN ({','.join('?' * len(ids))})")
        args += ids
    if k.date and date_from:
        where.append(f"t.{k.date}>=?")
        args.append(date_from)
    if k.date and date_to:
        where.append(f"t.{k.date}<=?")
        args.append(date_to)
    joins = ""
    if k.field("employee_id"):
        joins += " LEFT JOIN employees e ON e.id=t.employee_id"
    if k.field("doc_id"):
        joins += " LEFT JOIN documents d ON d.id=t.doc_id"
    col = sort if sort and (k.field(sort) or sort in ("id", "created_at", "updated_at")) else (k.date or "id")
    if sort == "employee_id" and k.field("employee_id"):
        order = "e.full_name"
    else:
        order = f"t.{col}"
        if col in ("emp_no", "doc_no", "fingerprint_id"):  # numbers kept as text: 9 comes before 10
            order = f"CAST(t.{col} AS INTEGER) {'DESC' if desc else 'ASC'}, t.{col}"
    w = " AND ".join(where)
    total = ctx.db.val(f"SELECT COUNT(*) FROM {k.name} t{joins} WHERE {w}", args)
    rows = ctx.db.q(f"SELECT t.* FROM {k.name} t{joins} WHERE {w} ORDER BY {order} {'DESC' if desc else 'ASC'}, t.id DESC "
                    f"LIMIT ? OFFSET ?", args + [int(limit), int(offset)])
    return {"total": total, "rows": enrich(ctx, k, rows)}


@rpc("records.get", unlocked=True)
def get_record(ctx: Ctx, kind: str, id: int) -> dict:
    k = kind_of(kind)
    ctx.require(k.group, "read")
    r = ctx.db.one(f"SELECT * FROM {k.name} WHERE id=?", (id,))
    if not r:
        raise ServiceError("not_found", "Record not found")
    r = enrich(ctx, k, [r])[0]
    r["files"] = ctx.db.q("SELECT id, file_name, size, mime, added_at FROM attachments WHERE entity=? AND entity_id=? ORDER BY id",
                          (k.name, id))
    if k.name == "documents":
        r["linked"] = linked_to_document(ctx, id)
    return r


def linked_to_document(ctx: Ctx, doc_id: int) -> list[dict]:
    out = []
    for name, k in KINDS.items():
        cols = [f.key for f in k.fields if f.type == "document"]
        for c in cols:
            for r in ctx.db.q(f"SELECT * FROM {name} WHERE {c}=? AND deleted_at IS NULL", (doc_id,)):
                if name == "documents" and r["id"] == doc_id:
                    continue
                out.append({"kind": name, "id": r["id"], "title": r.get(k.title), "date": r.get(k.date) if k.date else None,
                            "employee_id": r.get("employee_id")})
    # documents this one links to
    d = ctx.db.one("SELECT related_doc_id FROM documents WHERE id=?", (doc_id,))
    if d and d["related_doc_id"]:
        rd = ctx.db.one("SELECT * FROM documents WHERE id=?", (d["related_doc_id"],))
        if rd:
            out.append({"kind": "documents", "id": rd["id"], "title": rd["subject"], "date": rd["doc_date"], "employee_id": rd["employee_id"]})
    return out


def leave_days(start: str | None, end: str | None) -> int | None:
    a, b = parse_date(start), parse_date(end)
    if not a or not b:
        return None
    return (b - a).days + 1


@rpc("records.save")
def save_record(ctx: Ctx, kind: str, record: dict, force: bool = False, apply: bool = True) -> dict:
    k = kind_of(kind)
    ctx.require(k.group, "write")
    rid = record.get("id")
    old = ctx.db.one(f"SELECT * FROM {k.name} WHERE id=?", (rid,)) if rid else None
    if rid and not old:
        raise ServiceError("not_found", "Record not found")
    data = clean(ctx, k, record)
    warnings: list[dict] = []

    from . import hooks
    hooks.before_save(ctx, k.name, data, old, force, warnings)

    with ctx.db.tx():
        cols = list(data.keys())
        if old:
            sets = ", ".join(f"{c}=?" for c in cols) + ", updated_at=?"
            ctx.db.ex(f"UPDATE {k.name} SET {sets} WHERE id=?", [data[c] for c in cols] + [now(), rid])
        else:
            cols2 = cols + ["created_at", "updated_at", "created_by"]
            rid = ctx.db.ex(f"INSERT INTO {k.name}({', '.join(cols2)}) VALUES({', '.join('?' * len(cols2))})",
                            [data[c] for c in cols] + [now(), now(), ctx.username])
        new = ctx.db.one(f"SELECT * FROM {k.name} WHERE id=?", (rid,))
        hooks.after_save(ctx, k.name, new, old, apply, warnings)
        diff_before = {c: old[c] for c in cols if old and old[c] != new[c]} if old else None
        diff_after = {c: new[c] for c in cols if not old or old[c] != new[c]}
        audit(ctx, "update" if old else "create", k.name, rid, str(new.get(k.title) or rid), diff_before, diff_after)
    out = get_record(ctx, kind, rid)
    out["warnings"] = warnings
    return out


@rpc("records.delete")
def delete_records(ctx: Ctx, kind: str, ids: list[int]) -> dict:
    from . import hooks
    k = kind_of(kind)
    ctx.require(k.group, "write")
    done = []
    with ctx.db.tx():
        for i in ids:
            r = ctx.db.one(f"SELECT * FROM {k.name} WHERE id=? AND deleted_at IS NULL", (i,))
            if not r:
                continue
            hooks.before_delete(ctx, k.name, r)
            ctx.db.ex(f"UPDATE {k.name} SET deleted_at=? WHERE id=?", (now(), i))
            hooks.after_remove_or_restore(ctx, k.name, r)
            audit(ctx, "delete", k.name, i, str(r.get(k.title) or i), r, None)
            done.append(i)
    return {"ids": done}


@rpc("records.restore")
def restore_records(ctx: Ctx, kind: str, ids: list[int]) -> dict:
    from . import hooks
    k = kind_of(kind)
    ctx.require(k.group, "write")
    done = []
    with ctx.db.tx():
        for i in ids:
            r = ctx.db.one(f"SELECT * FROM {k.name} WHERE id=? AND deleted_at IS NOT NULL", (i,))
            if not r:
                continue
            hooks.before_restore(ctx, k.name, r)
            ctx.db.ex(f"UPDATE {k.name} SET deleted_at=NULL WHERE id=?", (i,))
            hooks.after_remove_or_restore(ctx, k.name, r)
            audit(ctx, "restore", k.name, i, str(r.get(k.title) or i))
            done.append(i)
    return {"ids": done}


@rpc("records.purge", perm=("admin", "write"))
def purge_records(ctx: Ctx, kind: str, ids: list[int]) -> dict:
    """Delete for good (only records already in the bin), with the attached files."""
    k = kind_of(kind)
    done: list[int] = []
    stored: list[str] = []
    with ctx.db.tx():
        for i in ids:
            r = ctx.db.one(f"SELECT * FROM {k.name} WHERE id=? AND deleted_at IS NOT NULL", (i,))
            if not r:
                continue
            if k.name == "employees":
                stored.append(f"files/photos/{int(i)}.jpg")
                # an employee's own records are meaningless without the employee; payroll history stays
                for child in OWNED_KINDS:
                    for c in ctx.db.q(f"SELECT id FROM {child} WHERE employee_id=?", (i,)):
                        stored += _forget_files(ctx, child, c["id"])
                    ctx.db.ex(f"DELETE FROM {child} WHERE employee_id=?", (i,))
                for other in ("documents", "tasks"):
                    ctx.db.ex(f"UPDATE {other} SET employee_id=NULL WHERE employee_id=?", (i,))
            stored += _forget_files(ctx, k.name, i)
            ctx.db.ex(f"DELETE FROM {k.name} WHERE id=?", (i,))
            audit(ctx, "purge", k.name, i, str(r.get(k.title) or i), r, None)
            done.append(i)
    for rel in stored:  # only after the database change is safe
        try:
            (ctx.data_dir / rel).unlink(missing_ok=True)
        except OSError:
            pass
    return {"ids": done}


def _forget_files(ctx: Ctx, entity: str, entity_id: int) -> list[str]:
    """Drop the attachment rows of a record and return the files to delete."""
    rows = ctx.db.q("SELECT stored FROM attachments WHERE entity=? AND entity_id=?", (entity, entity_id))
    ctx.db.ex("DELETE FROM attachments WHERE entity=? AND entity_id=?", (entity, entity_id))
    return [r["stored"] for r in rows]


@rpc("records.duplicate")
def duplicate_record(ctx: Ctx, kind: str, id: int) -> dict:
    k = kind_of(kind)
    r = ctx.db.one(f"SELECT * FROM {k.name} WHERE id=?", (id,))
    if not r:
        raise ServiceError("not_found", "Record not found")
    rec = {f.key: r.get(f.key) for f in k.fields}
    if k.name == "employees":
        rec["full_name"] = (rec["full_name"] or "") + " (2)"
        for key in ("emp_no", "fingerprint_id", "national_id"):  # these belong to one person only
            rec[key] = None
    if k.name == "documents":
        rec["doc_no"] = (rec["doc_no"] or "") + "-2"
    if k.name == "leaves":  # the copy is a new request; its dates are moved after the original
        s, e = parse_date(r["start_date"]), parse_date(r["end_date"]) or parse_date(r["start_date"])
        step = e - s + timedelta(days=1)
        while ctx.db.val("SELECT 1 FROM leaves WHERE employee_id=? AND deleted_at IS NULL AND status<>'rejected' AND start_date<=? AND end_date>=?",
                         (r["employee_id"], (e + step).isoformat(), (s + step).isoformat())):
            step += timedelta(days=1)
        rec.update(start_date=(s + step).isoformat(), end_date=(e + step).isoformat(), status="pending", approved_by=None,
                   resumed_date=None, request_date=date.today().isoformat())
    return save_record(ctx, kind, rec, force=True, apply=False)


@rpc("records.lookup", unlocked=True)
def lookup(ctx: Ctx, kind: str, q: str = "", limit: int = 30, ids: list[int] | None = None) -> list[dict]:
    """Small list for pickers (employees and documents)."""
    k = kind_of(kind)
    ctx.require(k.group, "read")
    if kind == "employees":
        cols = "id, full_name AS label, emp_no AS hint, job_title AS sub, status, degree, shift"
        search = "(full_name LIKE ? ESCAPE '\\' OR emp_no LIKE ? ESCAPE '\\' OR job_title LIKE ? ESCAPE '\\')"
    elif kind == "documents":
        cols = "id, doc_no || ' · ' || COALESCE(doc_date,'') AS label, subject AS sub, doc_type AS hint"
        search = "(doc_no LIKE ? ESCAPE '\\' OR subject LIKE ? ESCAPE '\\' OR doc_date LIKE ? ESCAPE '\\')"
    else:
        raise ServiceError("invalid", "Lookup only for employees and documents")
    if ids:
        return ctx.db.q(f"SELECT {cols} FROM {kind} WHERE id IN ({','.join('?' * len(ids))})", ids)
    return ctx.db.q(f"SELECT {cols} FROM {kind} WHERE deleted_at IS NULL AND {search} ORDER BY id DESC LIMIT ?",
                    [like(q)] * 3 + [limit])
