"""Daily attendance from the fingerprint device's Excel export.

Devices export either a punch log (one row per punch: ID + date/time) or a daily sheet (ID + date + check-in +
check-out).  Both are recognised from the column headers.  Each person is matched to an employee by the
fingerprint ID stored in the employee file (or the employee number, or the exact name), and every work day in
the file is classified as present, late, absent or on leave using the rules in Settings → Rules → Attendance.
Only lateness and absence are written as attendance records; nothing is stored until the user confirms.
"""
from __future__ import annotations

import re
from datetime import date, datetime, time, timedelta

from ..rpc.server import Ctx, ServiceError, rpc
from .audit import audit
from .employees import _read_table
from .rules import get_rules

ALIASES = {
    "id": ["ac-no", "ac-no.", "ac no", "no.", "no", "id", "user id", "userid", "user", "enroll no", "enrollno", "emp no", "pin", "badge",
           "personnel id", "person id", "رقم البصمة", "رقم المستخدم", "الرقم", "رقم", "الرقم الوظيفي", "المعرف", "التسلسل"],
    "name": ["name", "employee", "user name", "full name", "الاسم", "اسم الموظف", "الموظف"],
    "datetime": ["datetime", "date/time", "date time", "time", "checktime", "check time", "punch time", "التاريخ والوقت", "الوقت والتاريخ", "وقت البصمة"],
    "date": ["date", "day", "التاريخ", "اليوم"],
    "in": ["check in", "check-in", "clock in", "clock-in", "in", "on duty", "in time", "time in", "الحضور", "وقت الحضور", "دخول", "الدخول"],
    "out": ["check out", "check-out", "clock out", "clock-out", "out", "off duty", "out time", "time out", "الانصراف", "وقت الانصراف", "خروج", "الخروج"],
}


def _norm(h) -> str:
    return re.sub(r"\s+", " ", str(h or "").strip().lower().replace("_", " "))


def detect(headers: list) -> dict[str, int]:
    found: dict[str, int] = {}
    hs = [_norm(h) for h in headers]
    for key, names in ALIASES.items():
        # the names are in order of preference: "AC-No." wins over a plain row number called "No."
        for name in names:
            i = next((i for i, h in enumerate(hs) if h == name and i not in found.values()), None)
            if i is not None:
                found[key] = i
                break
    return found


def _minutes(v) -> int | None:
    if v is None or v == "":
        return None
    if isinstance(v, datetime):
        return v.hour * 60 + v.minute
    if isinstance(v, time):
        return v.hour * 60 + v.minute
    if isinstance(v, (int, float)) and (0 <= float(v) < 1 or float(v) > 20000):  # Excel time, or date and time in one number
        return min(24 * 60 - 1, round(float(v) % 1 * 24 * 60))
    m = re.search(r"(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?|ص|م)?", str(v), re.I)
    if not m:
        return None
    h, mi, ap = int(m.group(1)), int(m.group(2)), (m.group(3) or "").lower().replace(".", "")
    if ap in ("pm", "م") and h < 12:
        h += 12
    if ap in ("am", "ص") and h == 12:
        h = 0
    return h * 60 + mi if h < 24 and mi < 60 else None


def _date(v) -> date | None:
    if v is None or v == "":
        return None
    if isinstance(v, datetime):
        return v.date()
    if isinstance(v, date):
        return v
    if isinstance(v, (int, float)) and 20000 < float(v) < 80000:  # Excel serial date
        return date(1899, 12, 30) + timedelta(days=int(float(v)))
    s = str(v).strip()
    m = re.search(r"(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})", s)
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
    else:
        m = re.search(r"(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})", s)
        if not m:
            return None
        a, b, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        d, mo = (a, b) if a > 12 or b <= 12 else (b, a)  # day first unless impossible
    try:
        return date(y, mo, d)
    except ValueError:
        return None


def _hm(m: int | None) -> str | None:
    return None if m is None else f"{m // 60:02d}:{m % 60:02d}"


def _id(v) -> str:
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v if v is not None else "").strip().lstrip("0") or str(v or "").strip()


def owner_of(ctx: Ctx, fingerprint_id, own_id: int | None = None) -> dict | None:
    """The other employee who already has this ID; 007 and 7 are the same finger on the device."""
    fid = _id(fingerprint_id)
    return next(({"id": e["id"], "full_name": e["full_name"]} for e in ctx.db.q(
        "SELECT id, full_name, fingerprint_id FROM employees WHERE COALESCE(fingerprint_id,'')<>'' AND id<>? AND deleted_at IS NULL", (own_id or 0,))
        if _id(e["fingerprint_id"]) == fid), None)


def _punches(table: list[list], cols: dict[str, int]) -> tuple[dict, dict]:
    """(fp_id, date) -> sorted minutes; fp_id -> name."""
    punches: dict[tuple[str, date], list[int]] = {}
    names: dict[str, str] = {}
    cell = lambda r, k: r[cols[k]] if k in cols and cols[k] < len(r) else None  # noqa: E731
    for r in table:
        fid = _id(cell(r, "id"))
        if not fid:
            continue
        if cell(r, "name"):
            names.setdefault(fid, str(cell(r, "name")).strip())
        stamps: list[tuple[date | None, int | None]] = []
        if "in" in cols or "out" in cols:
            d = _date(cell(r, "date")) or _date(cell(r, "datetime"))
            stamps = [(d, _minutes(cell(r, "in"))), (d, _minutes(cell(r, "out")))]
        elif "datetime" in cols:
            v = cell(r, "datetime")
            d = _date(v) or _date(cell(r, "date"))
            stamps = [(d, _minutes(v))]
        for d, m in stamps:
            if d and m is not None:
                punches.setdefault((fid, d), []).append(m)
    for k in punches:
        punches[k] = sorted(set(punches[k]))
    return punches, names


def _start(at: dict, shift: str | None) -> int:
    return _minutes(at["eveningStart"] if shift == "evening" else at["morningStart"]) or 480


def analyse(ctx: Ctx, path: str | None, data: str | None, name: str, mapping: dict | None = None) -> dict:
    table = [r for r in _read_table(path, data, name) if any(c not in (None, "") for c in r)]
    if len(table) < 2:
        raise ServiceError("empty_file", "The file is empty")
    # the header may sit below a title row: take the first row that names an ID column
    head = 0
    for i, r in enumerate(table[:15]):
        if "id" in detect(r):
            head = i
            break
    headers = [str(h if h is not None else "") for h in table[head]]
    cols = {k: int(v) for k, v in (mapping or {}).items() if v is not None and str(v) != ""} or detect(headers)
    if "id" not in cols or not ({"datetime", "in", "out"} & cols.keys()):
        raise ServiceError("fp_columns", "Could not find the ID and time columns", {"headers": headers, "mapping": cols})
    punches, names = _punches(table[head + 1:], cols)
    if not punches:
        raise ServiceError("fp_no_punches", "No punches were read from the file", {"headers": headers, "mapping": cols})

    rules = get_rules(ctx)
    at = rules["attendance"]
    weekend = {int(x) for x in at.get("weekend") or []}
    grace, absent_after = int(at.get("graceMinutes") or 0), int(at.get("absentAfterMinutes") or 0)

    emps = ctx.db.q("SELECT id, full_name, emp_no, fingerprint_id, shift, COALESCE(start_date, hire_date) began FROM employees WHERE deleted_at IS NULL AND status='active'")
    by_fp = {_id(e["fingerprint_id"]): e for e in emps if e.get("fingerprint_id")}
    # the employee number stands in only for people without a fingerprint ID of their own
    by_no = {_id(e["emp_no"]): e for e in emps if e.get("emp_no") and not e.get("fingerprint_id")}
    by_name = {re.sub(r"\s+", " ", e["full_name"].strip()): e for e in emps}
    ids = sorted({fid for fid, _ in punches})
    match: dict[str, dict] = {}
    unmatched = []
    for fid in ids:
        e = by_fp.get(fid) or by_no.get(fid) or by_name.get(re.sub(r"\s+", " ", names.get(fid, "").strip()))
        if e:
            match[fid] = e
        else:
            unmatched.append({"fp_id": fid, "name": names.get(fid, ""), "days": sum(1 for f, _ in punches if f == fid)})

    all_days = sorted({d for _, d in punches})
    days = [d for d in (all_days[0] + timedelta(n) for n in range((all_days[-1] - all_days[0]).days + 1)) if d.weekday() not in weekend]
    lo, hi = days[0].isoformat() if days else "", days[-1].isoformat() if days else ""
    leaves = ctx.db.q("SELECT employee_id, start_date, end_date FROM leaves WHERE status='approved' AND deleted_at IS NULL AND start_date<=? AND end_date>=?",
                      (hi, lo)) if days else []
    existing = {(r["employee_id"], r["date"]) for r in ctx.db.q(
        "SELECT employee_id, date FROM attendance WHERE deleted_at IS NULL AND kind IN ('late','absence') AND date BETWEEN ? AND ?", (lo, hi))} if days else set()
    # everyone in the file, plus everyone who has a fingerprint ID (no punch at all = absent)
    people: dict[int, tuple[str, dict]] = {}
    for fid, e in match.items():
        if e["id"] not in people or by_fp.get(fid) is e:  # known under two IDs: the saved one counts
            people[e["id"]] = (fid, e)
    if at.get("noPunchIsAbsent", True):
        for e in emps:
            if e.get("fingerprint_id") and e["id"] not in people:
                people[e["id"]] = (_id(e["fingerprint_id"]), e)

    rows, summary = [], {d.isoformat(): {"present": 0, "late": 0, "absent": 0, "leave": 0} for d in days}
    for emp_id, (fid, e) in sorted(people.items(), key=lambda x: x[1][1]["full_name"]):
        for d in days:
            ds = d.isoformat()
            if e.get("began") and ds < e["began"]:
                continue  # not at work yet
            ps = punches.get((fid, d), [])
            start = _start(at, e.get("shift"))
            on_leave = any(lv["employee_id"] == emp_id and lv["start_date"] <= ds <= lv["end_date"] for lv in leaves)
            row = {"employee_id": emp_id, "employee_name": e["full_name"], "fp_id": fid, "date": ds, "check_in": _hm(ps[0]) if ps else None,
                   "check_out": _hm(ps[-1]) if len(ps) > 1 else None, "late_minutes": 0, "recorded": (emp_id, ds) in existing}
            if on_leave:
                row["status"] = "leave"
            elif not ps:
                if not at.get("noPunchIsAbsent", True):
                    continue
                row["status"] = "absent"
            else:
                late = ps[0] - start
                if absent_after and late > absent_after:
                    row["status"], row["late_minutes"] = "absent", late
                elif late > grace:
                    row["status"], row["late_minutes"] = "late", late
                else:
                    row["status"] = "present"
            summary[ds][row["status"]] += 1
            rows.append(row)
    return {"headers": headers, "mapping": cols, "days": [d.isoformat() for d in days], "rows": rows, "summary": summary,
            "unmatched": unmatched, "matched": len(match), "rules": at}


@rpc("attendance.fpPreview", perm=("hr", "write"))
def fp_preview(ctx: Ctx, path: str | None = None, data: str | None = None, name: str = "", mapping: dict | None = None) -> dict:
    return analyse(ctx, path, data, name, mapping)


@rpc("attendance.fpLink", perm=("hr", "write"))
def fp_link(ctx: Ctx, employee_id: int, fingerprint_id: str) -> bool:
    fid = _id(fingerprint_id)
    if not fid:
        raise ServiceError("invalid", "Fingerprint ID is empty", {"field": "fingerprint_id"})
    if not ctx.db.val("SELECT 1 FROM employees WHERE id=? AND deleted_at IS NULL", (employee_id,)):
        raise ServiceError("not_found", "Employee not found")
    other = owner_of(ctx, fid, employee_id)
    if other:
        raise ServiceError("duplicate", "This fingerprint ID belongs to another employee", {"field": "fingerprint_id", "other": other})
    old = ctx.db.val("SELECT fingerprint_id FROM employees WHERE id=?", (employee_id,))
    ctx.db.ex("UPDATE employees SET fingerprint_id=? WHERE id=?", (fid, employee_id))
    audit(ctx, "update", "employees", employee_id, "fingerprint_id", {"fingerprint_id": old}, {"fingerprint_id": fid})
    return True


@rpc("attendance.fpImport", perm=("hr", "write"))
def fp_import(ctx: Ctx, rows: list[dict], approved: bool = False) -> dict:
    """Write lateness and absence for the rows the user kept. Days already recorded are skipped."""
    from .records import save_record
    added = skipped = 0
    shifts = {e["id"]: e["shift"] for e in ctx.db.q("SELECT id, shift FROM employees")}
    for r in rows or []:
        st = r.get("status")
        if st not in ("late", "absent"):
            continue
        d = _date(r.get("date"))
        if not d or not r.get("employee_id"):
            continue
        if ctx.db.val("SELECT 1 FROM attendance WHERE employee_id=? AND date=? AND kind IN ('late','absence') AND deleted_at IS NULL",
                      (int(r["employee_id"]), d.isoformat())):
            skipped += 1
            continue
        rec = {"employee_id": int(r["employee_id"]), "date": d.isoformat(), "approved": bool(approved),
               "check_in": r.get("check_in"), "check_out": r.get("check_out"), "shift": "both",
               "notes": "البصمة" if st == "late" or r.get("check_in") else "البصمة: لا توجد بصمة"}
        if st == "late":
            rec.update(kind="late", minutes=int(r.get("late_minutes") or 0), days=None)
            if shifts.get(int(r["employee_id"])) == "both":
                rec["shift"] = "morning"  # late against the morning start: not taken from the evening pay as well
        else:
            rec.update(kind="absence", days=1)
        save_record(ctx, "attendance", rec)
        added += 1
    return {"added": added, "skipped": skipped}
