"""Reports: a preview table in the UI and export to Excel or PDF (Arabic or English)."""
from __future__ import annotations

import base64
import tempfile
from datetime import date
from pathlib import Path
from typing import Any, Callable

from .. import pdf
from ..labels import field_label, kind_title, option_label
from ..rpc.server import Ctx, Job, ServiceError, rpc
from ..schema import KINDS
from .audit import audit
from .rules import get_rules

SELECT_KEYS = {f.key for k in KINDS.values() for f in k.fields if f.type == "select"} | {"state", "k_option"}
MONEY_KEYS = {"nominal_salary", "evening_salary", "amount", "salary", "old_salary", "new_salary", "installment", "paid", "remaining",
              "nominal", "allowances", "rewards", "gross", "deductions", "net"}


class R:
    """A report definition."""

    def __init__(self, name: str, group: str, params: list[str], fn: Callable[[Ctx, dict], dict], wide: bool = False):
        self.name, self.group, self.params, self.fn, self.wide = name, group, params, fn, wide


REPORTS: dict[str, R] = {}


def report(name: str, group: str = "hr", params: list[str] | None = None, wide: bool = False):
    def deco(fn):
        REPORTS[name] = R(name, group, params or [], fn, wide)
        return fn
    return deco


def _emp_names(ctx: Ctx, rows: list[dict]) -> None:
    ids = {r.get("employee_id") for r in rows if r.get("employee_id")}
    if not ids:
        return
    names = {e["id"]: e["full_name"] for e in ctx.db.q(f"SELECT id, full_name FROM employees WHERE id IN ({','.join('?' * len(ids))})", list(ids))}
    for r in rows:
        if r.get("employee_id"):
            r["employee_id"] = names.get(r["employee_id"], r["employee_id"])


def _range(p: dict, col: str) -> tuple[str, list]:
    w, a = "", []
    if p.get("date_from"):
        w += f" AND {col}>=?"
        a.append(p["date_from"])
    if p.get("date_to"):
        w += f" AND {col}<=?"
        a.append(p["date_to"])
    return w, a


def _kind_rows(ctx: Ctx, kind: str, p: dict, extra: str = "", args: list | None = None, cols: list[str] | None = None) -> dict:
    k = KINDS[kind]
    w, a = _range(p, k.date) if k.date else ("", [])
    rows = ctx.db.q(f"SELECT * FROM {kind} WHERE deleted_at IS NULL{w}{extra} ORDER BY {k.date or 'id'} DESC", a + (args or []))
    if kind == "assignments":
        today = date.today().isoformat()
        for r in rows:
            r["state"] = "ended" if r.get("end_date") and r["end_date"] < today else "active"
    _emp_names(ctx, rows)
    return {"columns": cols or list(k.columns), "rows": rows}


@report("employees_list", params=["status", "department", "degree"], wide=True)
def _employees(ctx, p):
    w, a = "", []
    for c in ("status", "department", "degree"):
        if p.get(c):
            w += f" AND {c}=?"
            a.append(p[c])
    rows = ctx.db.q(f"SELECT * FROM employees WHERE deleted_at IS NULL{w} ORDER BY full_name", a)
    return {"columns": ["emp_no", "full_name", "job_title", "degree", "specialization", "grade", "stage", "department", "division",
                        "hire_date", "status"], "rows": rows}


@report("by_department", params=["status"])
def _by_dept(ctx, p):
    st = p.get("status") or "active"
    rows = ctx.db.q("SELECT COALESCE(NULLIF(department,''),'—') department, COALESCE(NULLIF(specialization,''),'—') specialization, "
                    "COUNT(*) n FROM employees WHERE deleted_at IS NULL AND status=? GROUP BY 1,2 ORDER BY 1, n DESC", (st,))
    return {"columns": ["department", "specialization", "n"], "rows": rows, "chart": {"label": "department", "value": "n"}}


@report("by_degree", params=["status"])
def _by_degree(ctx, p):
    st = p.get("status") or "active"
    rows = ctx.db.q("SELECT degree, job_title, COUNT(*) n FROM employees WHERE deleted_at IS NULL AND status=? GROUP BY 1,2 "
                    "ORDER BY 1, n DESC", (st,))
    return {"columns": ["degree", "job_title", "n"], "rows": rows, "chart": {"label": "degree", "value": "n"}}


@report("leaves", params=["date_from", "date_to", "leave_type", "status"])
def _leaves(ctx, p):
    w, a = "", []
    for c in ("leave_type", "status"):
        if p.get(c):
            w += f" AND {c}=?"
            a.append(p[c])
    return _kind_rows(ctx, "leaves", p, w, a)


@report("leave_balances", params=["year"])
def _balances(ctx, p):
    from .leave import leave_balances
    rows = []
    for r in leave_balances(ctx, int(p.get("year") or date.today().year)):
        rows.append({"emp_no": r["emp_no"], "full_name": r["full_name"], "carried": r["carried"],
                     "ord_entitled": r["ordinary"]["entitled"], "ord_used": r["ordinary"]["used"], "ord_remaining": r["ordinary"]["remaining"],
                     "sick_used": r["sick"]["used"], "unpaid_used": r["unpaid"]["used"]})
    return {"columns": ["emp_no", "full_name", "carried", "ord_entitled", "ord_used", "ord_remaining", "sick_used", "unpaid_used"], "rows": rows}


@report("payroll", group="finance", params=["month", "shift"], wide=True)
def _payroll(ctx, p):
    from .payroll import get
    month = p.get("month") or date.today().strftime("%Y-%m")
    data = get(ctx, month, p.get("shift") or "")
    rows = [{"emp_no": l["employee_no"], "full_name": l["employee_name"], "shift": l["shift"], "nominal": l["nominal"],
             "allowances": l["allowances"], "rewards": l["rewards"], "gross": l["gross"], "deductions": l["deductions"], "net": l["net"]}
            for l in data["lines"]]
    t = data["totals"] or {}
    return {"columns": ["emp_no", "full_name", "shift", "nominal", "allowances", "rewards", "gross", "deductions", "net"], "rows": rows,
            "totals": {k: t.get(k) for k in ("nominal", "allowances", "rewards", "gross", "deductions", "net")}, "subtitle": month}


@report("deductions", group="finance", params=["month"], wide=True)
def _deductions(ctx, p):
    from .payroll import get
    month = p.get("month") or date.today().strftime("%Y-%m")
    rows = []
    for l in get(ctx, month)["lines"]:
        for d in l["detail"]:
            if d["type"] == "deduction":
                rows.append({"emp_no": l["employee_no"], "full_name": l["employee_name"], "shift": l["shift"],
                             "deduction_code": d.get("name") or d["code"], "amount": d["amount"]})
    return {"columns": ["emp_no", "full_name", "shift", "deduction_code", "amount"], "rows": rows, "subtitle": month}


@report("thanks", params=["date_from", "date_to"])
def _thanks(ctx, p):
    return _kind_rows(ctx, "recognition", p, " AND kind IN ('thanks','appreciation','praise')", [])


@report("penalties", params=["date_from", "date_to"])
def _penalties(ctx, p):
    return _kind_rows(ctx, "recognition", p, " AND kind IN ('notice','warning','penalty','investigation')", [])


@report("promotions", params=["date_from", "date_to", "kind"])
def _promotions(ctx, p):
    w, a = (" AND kind=?", [p["kind"]]) if p.get("kind") else ("", [])
    return _kind_rows(ctx, "promotions", p, w, a)


@report("assignments", params=["state"])
def _assignments(ctx, p):
    today = date.today().isoformat()
    if p.get("state") == "active":
        w, a = " AND (end_date IS NULL OR end_date>=?)", [today]
    elif p.get("state") == "ended":
        w, a = " AND end_date<?", [today]
    else:
        w, a = "", []
    r = _kind_rows(ctx, "assignments", {}, w, a)
    r["columns"] = r["columns"] + ["state"]
    return r


@report("transfers", params=["date_from", "date_to", "kind"])
def _transfers(ctx, p):
    w, a = (" AND kind=?", [p["kind"]]) if p.get("kind") else ("", [])
    return _kind_rows(ctx, "transfers", p, w, a)


@report("attendance_monthly", params=["month"])
def _attendance(ctx, p):
    month = p.get("month") or date.today().strftime("%Y-%m")
    rows = ctx.db.q(
        "SELECT e.emp_no, e.full_name, "
        "SUM(CASE WHEN a.kind='absence' THEN COALESCE(a.days,1) ELSE 0 END) absence_days, "
        "SUM(CASE WHEN a.kind='interruption' THEN COALESCE(a.days,1) ELSE 0 END) interruption_days, "
        "SUM(CASE WHEN a.kind='late' THEN 1 ELSE 0 END) late_times, "
        "SUM(CASE WHEN a.kind='late' THEN COALESCE(a.minutes,0) ELSE 0 END) late_minutes, "
        "SUM(CASE WHEN a.approved=1 THEN 1 ELSE 0 END) approved "
        "FROM attendance a JOIN employees e ON e.id=a.employee_id WHERE a.deleted_at IS NULL AND substr(a.date,1,7)=? "
        "GROUP BY e.id ORDER BY absence_days DESC, e.full_name", (month,))
    return {"columns": ["emp_no", "full_name", "absence_days", "interruption_days", "late_times", "late_minutes", "approved"], "rows": rows,
            "subtitle": month}


@report("training", params=["date_from", "date_to", "kind"])
def _training(ctx, p):
    w, a = (" AND kind=?", [p["kind"]]) if p.get("kind") else ("", [])
    return _kind_rows(ctx, "training", p, w, a)


EXTRA_LABELS = {
    "carried": ("المدور", "Carried"), "ord_entitled": ("الاعتيادية المستحقة", "Ordinary entitled"), "ord_used": ("المستخدم", "Used"),
    "ord_remaining": ("المتبقي", "Remaining"), "sick_used": ("المرضية", "Sick used"), "unpaid_used": ("بدون راتب", "Unpaid used"),
    "deduction_code": ("الاستقطاع", "Deduction"), "absence_days": ("أيام الغياب", "Absence days"),
    "interruption_days": ("أيام الانقطاع", "Interruption days"), "late_times": ("مرات التأخير", "Late times"),
    "late_minutes": ("دقائق التأخير", "Late minutes"), "retirement": ("التوقيفات التقاعدية", "Retirement"), "tax": ("الضريبة", "Tax"),
    "unpaid_leave": ("إجازة بدون راتب", "Unpaid leave"), "absence": ("غياب", "Absence"), "late": ("تأخير", "Late"),
    "advance": ("قسط سلفة", "Advance installment"), "salary_cut": ("قطع راتب", "Salary cut"), "deduction": ("استقطاع", "Deduction"),
}

REPORT_TITLES = {
    "employees_list": ("قائمة الموظفين", "Employees list"), "by_department": ("الموظفون حسب القسم والتخصص", "Employees by department"),
    "by_degree": ("الموظفون حسب الشهادة والعنوان الوظيفي", "Employees by degree and title"), "leaves": ("كشف الإجازات", "Leave list"),
    "leave_balances": ("أرصدة الإجازات", "Leave balances"), "payroll": ("كشف الرواتب", "Payroll"),
    "deductions": ("الاستقطاعات", "Deductions"), "thanks": ("كتب الشكر والتقدير", "Thanks and appreciation"),
    "penalties": ("سجل العقوبات", "Penalties"), "promotions": ("سجل الترقيات والعلاوات", "Promotions and bonuses"),
    "assignments": ("التكليفات", "Assignments"), "transfers": ("النقل والتنسيب", "Transfers"),
    "attendance_monthly": ("تقرير الغياب الشهري", "Monthly attendance"), "training": ("الدورات والإيفادات", "Training and missions"),
    "employee_file": ("الملف الوظيفي", "Employee file"),
}


def label(key: str, lang: str) -> str:
    if key in EXTRA_LABELS:
        return EXTRA_LABELS[key][0 if lang == "ar" else 1]
    return field_label(key, lang)


def fmt(key: str, v: Any, lang: str) -> Any:
    if v is None:
        return ""
    if key in SELECT_KEYS or key == "deduction_code":
        if key == "deduction_code" and v in EXTRA_LABELS:
            return EXTRA_LABELS[v][0 if lang == "ar" else 1]
        return option_label(v, lang)
    if key in ("approved", "recurring", "lifted"):
        return ("نعم" if lang == "ar" else "Yes") if v else ("لا" if lang == "ar" else "No")
    if key in MONEY_KEYS and isinstance(v, (int, float)):
        return f"{v:,.0f}"
    return v


@rpc("reports.list", unlocked=True)
def reports_list(ctx: Ctx) -> list[dict]:
    return [{"name": r.name, "group": r.group, "params": r.params} for r in REPORTS.values() if ctx.can(r.group)]


@rpc("reports.run", unlocked=True)
def run(ctx: Ctx, name: str, params: dict | None = None) -> dict:
    r = REPORTS.get(name)
    if not r:
        raise ServiceError("not_found", "Unknown report")
    ctx.require(r.group)
    out = r.fn(ctx, params or {})
    out["name"] = name
    return out


def _org(ctx: Ctx) -> str:
    o = get_rules(ctx)["org"]
    return " · ".join(x for x in (o.get("parent"), o.get("name"), o.get("department")) if x)


def write_xlsx(path: Path, title: str, columns: list[str], rows: list[dict], lang: str, totals: dict | None = None) -> None:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    wb = Workbook()
    ws = wb.active
    ws.title = title[:28] or "Report"
    ws.sheet_view.rightToLeft = lang == "ar"
    ws.append([title])
    ws["A1"].font = Font(bold=True, size=14, color="1F5A3D")
    ws.append([])
    ws.append([label(c, lang) for c in columns])
    head = ws.max_row
    thin = Side(style="thin", color="DFE2E7")
    for cell in ws[head]:
        cell.font = Font(bold=True)
        cell.fill = PatternFill("solid", fgColor="E3F1E9")
        cell.border = Border(bottom=Side(style="medium", color="2E7D57"))
    for r in rows:
        vals = []
        for c in columns:
            v = r.get(c)
            vals.append(v if (c in MONEY_KEYS or isinstance(v, (int, float))) and c not in SELECT_KEYS else fmt(c, v, lang))
        ws.append(vals)
    if totals:
        ws.append([("المجموع" if lang == "ar" else "Total") if i == 0 else (totals.get(c) if c in totals else None)
                   for i, c in enumerate(columns)])
        for cell in ws[ws.max_row]:
            cell.font = Font(bold=True)
    for row in ws.iter_rows(min_row=head + 1):
        for cell in row:
            cell.border = Border(bottom=thin)
            if isinstance(cell.value, float):
                cell.number_format = "#,##0"
            cell.alignment = Alignment(vertical="center")
    for i, c in enumerate(columns, start=1):
        width = max([len(str(label(c, lang)))] + [len(str(fmt(c, r.get(c), lang))) for r in rows[:300]]) + 3
        ws.column_dimensions[ws.cell(row=head, column=i).column_letter].width = min(48, max(9, width))
    ws.freeze_panes = ws.cell(row=head + 1, column=1)
    wb.save(path)


def write_pdf(ctx: Ctx, path: Path, title: str, subtitle: str, columns: list[str], rows: list[dict], lang: str, wide: bool,
              totals: dict | None = None) -> None:
    body = [[fmt(c, r.get(c), lang) for c in columns] for r in rows]
    if totals:
        body.append([("المجموع" if lang == "ar" else "Total") if i == 0 else fmt(c, totals.get(c), lang) for i, c in enumerate(columns)])
    numeric = {i for i, c in enumerate(columns) if c in MONEY_KEYS or c in ("n", "days", "grade", "stage", "year", "score")}
    t = pdf.table(body, [label(c, lang) for c in columns], lang, numeric=numeric)
    count = f"{len(rows)} " + ("سجل" if lang == "ar" else "records")
    pdf.build(path, title, f"{subtitle} · {count}" if subtitle else count, [t], lang, wide, _org(ctx))


def _out_path(path: str | None, suffix: str) -> tuple[Path, bool]:
    if path:
        return Path(path), False
    fd = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    fd.close()
    return Path(fd.name), True


def _deliver(p: Path, temp: bool) -> dict:
    if not temp:
        return {"path": str(p)}
    data = base64.b64encode(p.read_bytes()).decode()
    p.unlink(missing_ok=True)
    return {"data": data}


@rpc("reports.export", unlocked=True)
def export(ctx: Ctx, name: str, params: dict | None = None, format: str = "xlsx", lang: str = "ar", path: str | None = None) -> dict:
    """Runs in the background; poll ``job.status``. Result: {path} or {data} (base64) when no path was given."""
    r = REPORTS.get(name)
    if not r and name != "employee_file":
        raise ServiceError("not_found", "Unknown report")
    if format not in ("xlsx", "pdf"):
        raise ServiceError("invalid", "Format must be xlsx or pdf")

    def work(job: Job):
        job.total = 3
        if name == "employee_file":
            out, temp = _out_path(path, ".pdf")
            employee_file_pdf(ctx, int((params or {})["employee_id"]), out, lang)
            job.step(3)
            audit(ctx, "export", "employees", int((params or {})["employee_id"]), "employee_file.pdf")
            return _deliver(out, temp)
        data = run(ctx, name, params)
        job.step(1, "data")
        title = REPORT_TITLES.get(name, (name, name))[0 if lang == "ar" else 1]
        out, temp = _out_path(path, "." + format)
        if format == "xlsx":
            write_xlsx(out, title, data["columns"], data["rows"], lang, data.get("totals"))
        else:
            write_pdf(ctx, out, title, data.get("subtitle", ""), data["columns"], data["rows"], lang, r.wide, data.get("totals"))
        job.step(2, "written")
        audit(ctx, "export", "reports", None, f"{name}.{format}", None, params)
        return _deliver(out, temp)

    return ctx.start_job("export", work)


@rpc("reports.exportKind", unlocked=True)
def export_kind(ctx: Ctx, kind: str, ids: list[int] | None = None, format: str = "xlsx", lang: str = "ar", path: str | None = None,
                columns: list[str] | None = None) -> dict:
    """Export the rows of a list (all, or the selected ids)."""
    from .records import list_records
    k = KINDS.get(kind)
    if not k:
        raise ServiceError("unknown_kind", "Unknown kind")
    ctx.require(k.group)

    def work(job: Job):
        job.total = 2
        rows = list_records(ctx, kind, ids=ids, limit=100000)["rows"]
        for r in rows:
            if r.get("employee_name"):
                r["employee_id"] = r["employee_name"]
            for c in ("doc_id", "related_doc_id"):
                if r.get(c + "_label"):
                    r[c] = r[c + "_label"]
        cols = [c for c in (columns or list(k.columns)) if k.field(c) or c in ("state", "remaining", "paid")]
        job.step(1)
        out, temp = _out_path(path, "." + format)
        title = kind_title(kind, lang)
        if format == "xlsx":
            write_xlsx(out, title, cols, rows, lang)
        else:
            write_pdf(ctx, out, title, "", cols, rows, lang, len(cols) > 6)
        job.step(1)
        audit(ctx, "export", kind, None, f"{len(rows)} rows.{format}")
        return _deliver(out, temp)

    return ctx.start_job("export", work)


def employee_file_pdf(ctx: Ctx, emp_id: int, out: Path, lang: str) -> None:
    from .employees import profile
    p = profile(ctx, emp_id)
    e = p["employee"]
    blocks: list = []
    info_keys = ["emp_no", "full_name", "mother_name", "gender", "birth_date", "national_id", "marital_status", "children_count", "phone",
                 "address", "degree", "specialization", "university", "graduation_year", "job_title", "grade", "stage", "hire_date",
                 "start_date", "department", "division", "unit", "employment_type", "status", "shift", "nominal_salary", "evening_salary",
                 "last_bonus_date", "last_promotion_date", "contract_end", "retirement_date"]
    pairs = [(label(k, lang), fmt(k, e.get(k), lang)) for k in info_keys if e.get(k) not in (None, "")]
    from .employees import _photo_path
    ph = _photo_path(ctx, emp_id)
    if ph.exists():
        from reportlab.lib.units import mm
        from reportlab.platypus import Image as RLImage
        img = RLImage(str(ph), 30 * mm, 30 * mm)
        img.hAlign = "RIGHT" if lang == "ar" else "LEFT"
        blocks.append(img)
    half = (len(pairs) + 1) // 2
    grid = [[a[0], a[1], *(pairs[half + i] if half + i < len(pairs) else ("", ""))] for i, a in enumerate(pairs[:half])]
    blocks.append("البيانات الشخصية والوظيفية" if lang == "ar" else "Personal and job details")
    blocks.append(pdf.table(grid, ["", "", "", ""], lang))
    c = p["career"]
    if c.get("service"):
        s = c["service"]
        txt = (f"مدة الخدمة: {s['years']} سنة و{s['months']} شهر و{s['days']} يوم" if lang == "ar"
               else f"Service: {s['years']} y {s['months']} m {s['days']} d")
        if c.get("nextBonus"):
            txt += (f" · العلاوة القادمة: {c['nextBonus']}" if lang == "ar" else f" · next bonus: {c['nextBonus']}")
        if c.get("nextPromotion"):
            txt += (f" · الترفيع القادم: {c['nextPromotion']}" if lang == "ar" else f" · next promotion: {c['nextPromotion']}")
        blocks.append(("p", txt))
    by_kind: dict[str, list] = {}
    for t in p["timeline"]:
        by_kind.setdefault(t["kind"], []).append(t)
    for kind, items in by_kind.items():
        k = KINDS[kind]
        if not ctx.can(k.group):
            continue
        rows = ctx.db.q(f"SELECT * FROM {kind} WHERE employee_id=? AND deleted_at IS NULL ORDER BY {k.date or 'id'} DESC", (emp_id,))
        cols = [col for col in k.columns if col != "employee_id"]
        blocks.append(kind_title(kind, lang))
        blocks.append(pdf.table([[fmt(col, r.get(col), lang) for col in cols] for r in rows], [label(col, lang) for col in cols], lang))
    title = REPORT_TITLES["employee_file"][0 if lang == "ar" else 1] + " — " + str(e["full_name"])
    pdf.build(out, title, f"{e.get('job_title') or ''} · {e.get('department') or ''}", blocks, lang, False, _org(ctx))


@rpc("archive.search", perm=("hr", "read"), unlocked=True)
def archive_search(ctx: Ctx, q: str = "", kind: str = "", employee_id: int | None = None, date_from: str = "", date_to: str = "",
                   limit: int = 300) -> list[dict]:
    """Search every transaction by name, number, subject and date."""
    out: list[dict] = []
    kinds = [kind] if kind else [k for k in KINDS if k not in ("advance_payments",)]
    for name in kinds:
        k = KINDS[name]
        if not ctx.can(k.group):
            continue
        where, args = ["t.deleted_at IS NULL"], []
        if q:
            terms = [f"t.{c} LIKE ?" for c in k.search]
            if k.field("employee_id") and name != "employees":
                terms.append("e.full_name LIKE ?")
            if k.field("doc_id"):
                terms += ["d.doc_no LIKE ?", "d.subject LIKE ?"]
            where.append("(" + " OR ".join(terms or ["0"]) + ")")
            args += [f"%{q}%"] * len(terms)
        if employee_id:
            if name == "employees":
                where.append("t.id=?")
            elif k.field("employee_id"):
                where.append("t.employee_id=?")
            else:
                continue
            args.append(employee_id)
        if k.date and date_from:
            where.append(f"t.{k.date}>=?")
            args.append(date_from)
        if k.date and date_to:
            where.append(f"t.{k.date}<=?")
            args.append(date_to)
        if (date_from or date_to) and not k.date:
            continue
        joins = ""
        if k.field("employee_id") and name != "employees":
            joins += " LEFT JOIN employees e ON e.id=t.employee_id"
        if k.field("doc_id"):
            joins += " LEFT JOIN documents d ON d.id=t.doc_id"
        sel = "t.*" + (", e.full_name employee_name" if "employees e" in joins else "") + (", d.doc_no doc_no_" if "documents d" in joins else "")
        for r in ctx.db.q(f"SELECT {sel} FROM {name} t{joins} WHERE {' AND '.join(where)} LIMIT ?", args + [limit]):
            out.append({"kind": name, "id": r["id"], "title": r.get(k.title), "date": r.get(k.date) if k.date else None,
                        "type": r.get("kind") or r.get("doc_type") or r.get("leave_type") or r.get("role") or r.get("status"),
                        "employee_id": r["id"] if name == "employees" else r.get("employee_id"),
                        "employee_name": r.get("full_name") if name == "employees" else r.get("employee_name"),
                        "doc_no": r.get("doc_no") or r.get("doc_no_")})
    out.sort(key=lambda x: x["date"] or "", reverse=True)
    return out[:limit]


