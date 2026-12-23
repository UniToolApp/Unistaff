"""The employee file: everything about one employee in one place, plus Excel/CSV import."""
from __future__ import annotations

import base64
import csv
import io
from pathlib import Path

from ..labels import FIELDS, OPTIONS
from ..rpc.server import Ctx, ServiceError, rpc
from ..schema import KINDS
from .audit import audit
from .career import career_for
from .leave import balance_for

TIMELINE_KINDS = [k for k, v in KINDS.items() if v.field("employee_id") and k not in ("advance_payments",)]


@rpc("employees.profile", perm=("hr", "read"), unlocked=True)
def profile(ctx: Ctx, id: int) -> dict:
    from .records import get_record
    emp = get_record(ctx, "employees", id)
    timeline: list[dict] = []
    counts: dict[str, int] = {}
    for name in TIMELINE_KINDS:
        k = KINDS[name]
        if not ctx.can(k.group):
            continue
        rows = ctx.db.q(f"SELECT * FROM {name} WHERE employee_id=? AND deleted_at IS NULL", (id,))
        counts[name] = len(rows)
        for r in rows:
            timeline.append({"kind": name, "id": r["id"], "date": r.get(k.date) if k.date else (str(r.get("year")) if r.get("year") else None),
                             "title": r.get(k.title), "type": r.get("kind") or r.get("doc_type") or r.get("leave_type") or r.get("role")
                             or r.get("item_type"), "status": r.get("status"), "doc_id": r.get("doc_id")})
    timeline.sort(key=lambda x: x["date"] or "", reverse=True)
    out = {"employee": emp, "career": career_for(ctx, emp), "timeline": timeline, "counts": counts}
    out["leave"] = balance_for(ctx, id)
    out["photo"] = photo_data(ctx, id)
    if ctx.can("finance"):
        from .payroll import compute_employee, history
        from datetime import date
        out["salary"] = compute_employee(ctx, emp, date.today().strftime("%Y-%m"))
        out["payrollHistory"] = history(ctx, id)[:24]
        out["salaryLog"] = ctx.db.q("SELECT * FROM salary_log WHERE employee_id=? ORDER BY id DESC LIMIT 50", (id,))
    return out


# ------------------------------------------------------------------ photo
def _photo_path(ctx: Ctx, id: int) -> Path:
    return ctx.data_dir / "files" / "photos" / f"{int(id)}.jpg"


def photo_data(ctx: Ctx, id: int) -> str | None:
    p = _photo_path(ctx, id)
    return "data:image/jpeg;base64," + base64.b64encode(p.read_bytes()).decode() if p.exists() else None


@rpc("employees.setPhoto", perm=("hr", "write"))
def set_photo(ctx: Ctx, id: int, data: str | None = None, path: str | None = None) -> str | None:
    """Store the employee's photo as a square JPEG (from image data or a file on disk)."""
    from PIL import Image, ImageOps
    if not ctx.db.val("SELECT 1 FROM employees WHERE id=?", (id,)):
        raise ServiceError("not_found", "Employee not found")
    if path:
        if not Path(path).is_file():
            raise ServiceError("not_found", "File not found")
        raw = Path(path).read_bytes()
    else:
        raw = base64.b64decode((data or "").split(",", 1)[-1])
    try:
        with Image.open(io.BytesIO(raw)) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            im = ImageOps.fit(im, (480, 480), Image.Resampling.LANCZOS)
            dest = _photo_path(ctx, id)
            dest.parent.mkdir(parents=True, exist_ok=True)
            im.save(dest, "JPEG", quality=88)
    except (OSError, ValueError):
        raise ServiceError("unsupported_file", "This image could not be read") from None
    audit(ctx, "photo", "employees", id, "photo")
    return photo_data(ctx, id)


@rpc("employees.removePhoto", perm=("hr", "write"))
def remove_photo(ctx: Ctx, id: int) -> bool:
    _photo_path(ctx, id).unlink(missing_ok=True)
    audit(ctx, "photo_remove", "employees", id, "photo")
    return True


# ------------------------------------------------------------------ import
EMP_FIELDS = [f for f in KINDS["employees"].fields]


def _header_map(headers: list[str]) -> dict[int, str]:
    alias: dict[str, str] = {}
    for f in EMP_FIELDS:
        alias[f.key.lower()] = f.key
        if f.key in FIELDS:
            alias[FIELDS[f.key][0].strip()] = f.key
            alias[FIELDS[f.key][1].strip().lower()] = f.key
    out = {}
    for i, h in enumerate(headers):
        key = alias.get(str(h or "").strip()) or alias.get(str(h or "").strip().lower())
        if key:
            out[i] = key
    return out


# common spellings people type in spreadsheets (feminine forms, short forms)
_ALIASES = {"دائم": "permanent", "ملاك": "permanent", "عزباء": "single", "متزوجة": "married", "مطلقة": "divorced",
            "أرملة": "widowed", "مستمرة": "active", "متقاعدة": "retired", "منقولة": "transferred", "صباحي": "morning",
            "مسائي": "evening", "ذكر": "male", "انثى": "female", "أنثى": "female"}


def _option_value(field, v):
    if v is None:
        return None
    s = str(v).strip()
    if _ALIASES.get(s) in field.options:
        return _ALIASES[s]
    if s in field.options:
        return s
    for key, (ar, en) in OPTIONS.items():
        if key in field.options and s in (ar, en, en.lower()):
            return key
    return s


def _read_table(path: str | None, data: str | None, name: str) -> list[list]:
    suffix = Path(name or path or "").suffix.lower()
    raw = base64.b64decode(data) if data else Path(path).read_bytes()
    if suffix in (".xlsx", ".xlsm"):
        from openpyxl import load_workbook
        wb = load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
        ws = wb.worksheets[0]
        return [list(r) for r in ws.iter_rows(values_only=True)]
    if suffix == ".xls" and raw[:8] == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":  # real (old) Excel file
        import xlrd
        book = xlrd.open_workbook(file_contents=raw)
        sh = book.sheet_by_index(0)
        out = []
        for i in range(sh.nrows):
            row = []
            for c in sh.row(i):
                if c.ctype == xlrd.XL_CELL_DATE:
                    row.append(xlrd.xldate.xldate_as_datetime(c.value, book.datemode))
                elif c.ctype == xlrd.XL_CELL_NUMBER and float(c.value).is_integer():
                    row.append(int(c.value))
                else:
                    row.append(c.value)
            out.append(row)
        return out
    if suffix in (".csv", ".txt", ".xls", ".tsv", ".dat"):
        text = None
        # UTF-16 only with its mark: without it, Arabic Windows (cp1256) files would be read as nonsense
        utf16 = raw[:2] in (b"\xff\xfe", b"\xfe\xff")
        for enc in ("utf-16",) if utf16 else ("utf-8-sig", "cp1256"):
            try:
                text = raw.decode(enc)
                break
            except UnicodeDecodeError:
                continue
        text = text if text is not None else raw.decode("utf-8", "replace")
        if "<table" in text.lower():  # some devices save an HTML table with an .xls name
            return _html_table(text)
        first = next((ln for ln in text.splitlines() if ln.strip()), "")
        sep = max("\t;,", key=first.count)  # Excel writes ";" where the comma is the decimal mark
        return list(csv.reader(io.StringIO(text), delimiter=sep if first.count(sep) else ","))
    raise ServiceError("unsupported_file", "Use an Excel (.xlsx, .xls) or .csv file", {"name": name})


def _html_table(text: str) -> list[list]:
    from html.parser import HTMLParser

    class P(HTMLParser):
        def __init__(self):
            super().__init__()
            self.rows: list[list] = []
            self.cell: list[str] | None = None

        def handle_starttag(self, tag, attrs):
            if tag == "tr":
                self.rows.append([])
            elif tag in ("td", "th"):
                self.cell = []

        def handle_endtag(self, tag):
            if tag in ("td", "th") and self.cell is not None and self.rows:
                self.rows[-1].append("".join(self.cell).strip())
                self.cell = None

        def handle_data(self, d):
            if self.cell is not None:
                self.cell.append(d)
    p = P()
    p.feed(text)
    return [r for r in p.rows if r]


@rpc("employees.importPreview", perm=("hr", "write"))
def import_preview(ctx: Ctx, path: str | None = None, data: str | None = None, name: str = "") -> dict:
    from datetime import date, datetime
    from .fingerprint import _date
    from .records import clean
    table = [r for r in _read_table(path, data, name) if any(c not in (None, "") for c in r)]
    if not table:
        raise ServiceError("empty_file", "The file is empty")
    # a title row may sit above the headings
    head = next((i for i, r in enumerate(table[:10]) if "full_name" in _header_map(r).values()), 0)
    hmap = _header_map(table[head])
    if "full_name" not in hmap.values():
        raise ServiceError("no_name_column", "No full-name column found", {"headers": [str(h) for h in table[head]]})
    rows, ok = [], 0
    seen: set = set()
    for n, r in enumerate(table[head + 1:], start=head + 2):
        rec: dict = {}
        for i, key in hmap.items():
            v = r[i] if i < len(r) else None
            f = KINDS["employees"].field(key)
            if isinstance(v, (datetime, date)):
                v = v.strftime("%Y-%m-%d")
            elif isinstance(v, float) and v.is_integer():
                v = int(v)
            if f and f.type == "select":
                v = _option_value(f, v)
            elif f and f.type == "date" and isinstance(v, (str, int)) and str(v).strip():
                d = _date(v)  # 5/3/1990, 1990.3.5 and Excel's day numbers
                v = d.isoformat() if d else v
            rec[key] = v
        rec.setdefault("degree", "bachelor")
        rec.setdefault("job_title", "—")
        try:
            clean(ctx, KINDS["employees"], rec)
            for key, hi in (("grade", 10), ("stage", 11)):
                if rec.get(key) is not None and not 1 <= int(rec[key]) <= hi:
                    raise ServiceError("invalid", key, {"field": key})
            err = None
            ok += 1
        except ServiceError as e:
            err = {"code": e.code, "field": (e.data or {}).get("field")}
        dup = ctx.db.val("SELECT id FROM employees WHERE deleted_at IS NULL AND (full_name=? OR (emp_no IS NOT NULL AND emp_no=?))",
                         (rec.get("full_name"), rec.get("emp_no")))
        same = {("name", rec.get("full_name")), ("no", str(rec["emp_no"])) if rec.get("emp_no") not in (None, "") else None} - {None}
        rows.append({"line": n, "record": rec, "error": err, "duplicate": bool(dup) or bool(same & seen)})
        seen |= same
    return {"columns": sorted(set(hmap.values()), key=[f.key for f in EMP_FIELDS].index), "rows": rows, "ok": ok, "total": len(rows)}


@rpc("employees.importCommit", perm=("hr", "write"))
def import_commit(ctx: Ctx, rows: list[dict], skip_duplicates: bool = True) -> dict:
    from .records import save_record
    added, skipped, failed = 0, 0, []
    for r in rows:
        rec = r.get("record", r)
        dup = ctx.db.val("SELECT id FROM employees WHERE deleted_at IS NULL AND (full_name=? OR (emp_no IS NOT NULL AND emp_no=?))",
                         (rec.get("full_name"), rec.get("emp_no")))
        if dup and skip_duplicates:
            skipped += 1
            continue
        try:
            save_record(ctx, "employees", {k: v for k, v in rec.items() if k != "id"}, force=True)
            added += 1
        except ServiceError as e:
            failed.append({"line": r.get("line"), "code": e.code, "field": (e.data or {}).get("field")})
    audit(ctx, "import", "employees", None, f"{added} added, {skipped} skipped, {len(failed)} failed")
    return {"added": added, "skipped": skipped, "failed": failed}


@rpc("employees.departments", unlocked=True)
def departments(ctx: Ctx) -> dict:
    """Saved choices for the text fields of the forms (see services/lists.py)."""
    from .lists import lists_get
    return lists_get(ctx)
