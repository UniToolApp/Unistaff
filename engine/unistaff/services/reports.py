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
from .records import like
from .rules import get_rules

SELECT_KEYS = {f.key for k in KINDS.values() for f in k.fields if f.type in ("select", "combo")} | {"state", "k_option"}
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
    # the total line adds up the rows shown (one shift, when a shift is chosen)
    totals = {k: round(sum(r[k] or 0 for r in rows), 2) for k in ("nominal", "allowances", "rewards", "gross", "deductions", "net")}
    return {"columns": ["emp_no", "full_name", "shift", "nominal", "allowances", "rewards", "gross", "deductions", "net"], "rows": rows,
            "totals": totals, "subtitle": month}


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
    return {"columns": ["emp_no", "full_name", "shift", "deduction_code", "amount"], "rows": rows, "subtitle": month,
            "totals": {"amount": round(sum(r["amount"] or 0 for r in rows), 2)}}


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


@report("monthly_summary", params=["month"])
def _monthly(ctx, p):
    """One page that sums up the month: people, payroll, leave, attendance, documents and career."""
    import calendar
    import json
    month = p.get("month") or date.today().strftime("%Y-%m")
    y, m = int(month[:4]), int(month[5:7])
    lo, hi = f"{month}-01", f"{month}-{calendar.monthrange(y, m)[1]:02d}"
    db = ctx.db
    rows: list[dict] = []
    add = lambda sec, item, value: rows.append({"section": sec, "item": item, "value": value})  # noqa: E731
    if ctx.can("hr"):
        add("ms_people", "ms_active", db.val("SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL AND status='active'"))
        add("ms_people", "ms_hired", db.val("SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL AND hire_date BETWEEN ? AND ?", (lo, hi)))
        # the log tells when a status really changed; editing an old file must not count as leaving
        add("ms_people", "ms_left", db.val(
            "SELECT COUNT(DISTINCT e.id) FROM audit a JOIN employees e ON e.id=a.entity_id WHERE a.entity='employees' AND a.action='update' "
            "AND a.ts BETWEEN ? AND ? AND json_extract(a.after,'$.status') NOT IN ('active') AND e.deleted_at IS NULL AND e.status<>'active'",
            (lo, hi + "T23:59:59")))
        add("ms_people", "ms_evening", db.val("SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL AND status='active' AND shift IN ('evening','both')"))
        lv = db.one("SELECT COUNT(*) n, COALESCE(SUM(days),0) d FROM leaves WHERE deleted_at IS NULL AND status='approved' AND start_date BETWEEN ? AND ?",
                    (lo, hi))
        add("ms_leave", "ms_leaves", lv["n"])
        add("ms_leave", "ms_leave_days", lv["d"])
        add("ms_leave", "ms_leave_pending", db.val("SELECT COUNT(*) FROM leaves l JOIN employees e ON e.id=l.employee_id "
                                                   "WHERE l.deleted_at IS NULL AND e.deleted_at IS NULL AND l.status='pending'"))
        at = db.one("SELECT SUM(CASE WHEN kind='absence' THEN COALESCE(days,1) ELSE 0 END) ab, SUM(CASE WHEN kind='late' THEN 1 ELSE 0 END) lt, "
                    "SUM(CASE WHEN kind='late' THEN COALESCE(minutes,0) ELSE 0 END) lm FROM attendance WHERE deleted_at IS NULL AND date BETWEEN ? AND ?",
                    (lo, hi))
        add("ms_attendance", "absence_days", at["ab"] or 0)
        add("ms_attendance", "late_times", at["lt"] or 0)
        add("ms_attendance", "late_minutes", at["lm"] or 0)
        for d in ("incoming", "outgoing", "internal"):
            add("ms_documents", d, db.val("SELECT COUNT(*) FROM documents WHERE deleted_at IS NULL AND direction=? AND doc_date BETWEEN ? AND ?", (d, lo, hi)))
        add("ms_documents", "incomplete", db.val("SELECT COUNT(*) FROM documents WHERE deleted_at IS NULL AND status='incomplete'"))
        for k in ("bonus", "promotion"):
            add("ms_career", k, db.val("SELECT COUNT(*) FROM promotions WHERE deleted_at IS NULL AND kind=? AND date BETWEEN ? AND ?", (k, lo, hi)))
        add("ms_career", "thanks", db.val("SELECT COUNT(*) FROM recognition WHERE deleted_at IS NULL AND kind IN ('thanks','appreciation','praise') "
                                          "AND date BETWEEN ? AND ?", (lo, hi)))
        add("ms_career", "penalty", db.val("SELECT COUNT(*) FROM recognition WHERE deleted_at IS NULL AND kind IN ('notice','warning','penalty') "
                                           "AND date BETWEEN ? AND ?", (lo, hi)))
        add("ms_career", "ms_assign_new", db.val("SELECT COUNT(*) FROM assignments WHERE deleted_at IS NULL AND start_date BETWEEN ? AND ?", (lo, hi)))
        add("ms_career", "ms_assign_end", db.val("SELECT COUNT(*) FROM assignments WHERE deleted_at IS NULL AND end_date BETWEEN ? AND ?", (lo, hi)))
        add("ms_work", "ms_tasks_done", db.val("SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status='done' AND updated_at BETWEEN ? AND ?",
                                               (lo, hi + "T23:59:59")))
        add("ms_work", "ms_tasks_open", db.val("SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status IN ('open','in_progress')"))
    if ctx.can("finance"):
        run = db.one("SELECT id, status, totals FROM payroll_runs WHERE month=?", (month,))
        t = json.loads(run["totals"] or "{}") if run else {}
        add("ms_payroll", "ms_payroll_state", ("approved" if run["status"] == "approved" else "draft_run") if run else "ms_none")
        add("ms_payroll", "gross", t.get("gross", 0))
        add("ms_payroll", "deductions", t.get("deductions", 0))
        add("ms_payroll", "net", t.get("net", 0))
        for sh in ("morning", "evening"):
            add("ms_payroll", f"ms_net_{sh}", (t.get("byShift") or {}).get(sh, {}).get("net", 0))
        add("ms_payroll", "ms_adv_issued", db.val("SELECT COALESCE(SUM(amount),0) FROM advances WHERE deleted_at IS NULL AND date BETWEEN ? AND ?", (lo, hi)))
        add("ms_payroll", "ms_adv_paid", db.val("SELECT COALESCE(SUM(amount),0) FROM advance_payments WHERE deleted_at IS NULL AND month=?", (month,)))
    return {"columns": ["section", "item", "value"], "rows": rows, "subtitle": month}


@rpc("reports.analytics", unlocked=True)
def analytics(ctx: Ctx, year: int | None = None) -> dict:
    """Series for the analytics charts."""
    db = ctx.db
    t = date.today()
    year = int(year or t.year)
    months = [f"{year}-{m:02d}" for m in range(1, 13)]
    out: dict = {"year": year, "months": months}
    if ctx.can("hr"):
        lv = {r["m"]: r for r in db.q("SELECT substr(start_date,1,7) m, COUNT(*) n, COALESCE(SUM(days),0) d FROM leaves WHERE deleted_at IS NULL "
                                      "AND status='approved' AND substr(start_date,1,4)=? GROUP BY m", (str(year),))}
        out["leaves"] = [{"month": m, "requests": (lv.get(m) or {}).get("n", 0), "days": (lv.get(m) or {}).get("d", 0)} for m in months]
        at = {r["m"]: r for r in db.q("SELECT substr(date,1,7) m, SUM(CASE WHEN kind='absence' THEN COALESCE(days,1) ELSE 0 END) absence, "
                                      "SUM(CASE WHEN kind='late' THEN 1 ELSE 0 END) late FROM attendance WHERE deleted_at IS NULL "
                                      "AND substr(date,1,4)=? GROUP BY m", (str(year),))}
        out["attendance"] = [{"month": m, "absence": (at.get(m) or {}).get("absence") or 0, "late": (at.get(m) or {}).get("late") or 0} for m in months]
        rc = {r["m"]: r for r in db.q("SELECT substr(date,1,7) m, SUM(CASE WHEN kind IN ('thanks','appreciation','praise') THEN 1 ELSE 0 END) good, "
                                      "SUM(CASE WHEN kind IN ('notice','warning','penalty') THEN 1 ELSE 0 END) bad FROM recognition "
                                      "WHERE deleted_at IS NULL AND substr(date,1,4)=? GROUP BY m", (str(year),))}
        out["recognition"] = [{"month": m, "thanks": (rc.get(m) or {}).get("good") or 0, "penalties": (rc.get(m) or {}).get("bad") or 0} for m in months]
        emps = db.q("SELECT birth_date, hire_date, degree, gender FROM employees WHERE deleted_at IS NULL AND status='active'")

        def bucket(vals, edges):
            res = [{"k": f"{a}–{b - 1}" if b < 99 else f"{a}+", "n": 0} for a, b in zip(edges, edges[1:] + [99])]
            for v in vals:
                for i, (a, b) in enumerate(zip(edges, edges[1:] + [99])):
                    if a <= v < b:
                        res[i]["n"] += 1
                        break
            return res

        def years(d):
            try:
                x = date.fromisoformat(str(d)[:10])
                return t.year - x.year - ((t.month, t.day) < (x.month, x.day))
            except ValueError:
                return None
        ages = [a for a in (years(e["birth_date"]) for e in emps if e["birth_date"]) if a is not None]
        svc = [a for a in (years(e["hire_date"]) for e in emps if e["hire_date"]) if a is not None]
        out["age"] = bucket(ages, [20, 30, 40, 50, 60])
        out["service"] = bucket(svc, [0, 5, 10, 20, 30])
        out["hires"] = [{"year": r["y"], "n": r["n"]} for r in db.q(
            "SELECT substr(hire_date,1,4) y, COUNT(*) n FROM employees WHERE deleted_at IS NULL AND hire_date IS NOT NULL GROUP BY y ORDER BY y DESC LIMIT 12")][::-1]
        out["gender"] = db.q("SELECT gender k, COUNT(*) n FROM employees WHERE deleted_at IS NULL AND status='active' AND gender IS NOT NULL GROUP BY gender")
        out["degree"] = db.q("SELECT degree k, COUNT(*) n FROM employees WHERE deleted_at IS NULL AND status='active' GROUP BY degree ORDER BY n DESC")
    if ctx.can("finance"):
        pay = {}
        for r in db.q("SELECT r.month m, l.shift s, COALESCE(SUM(l.net),0) net FROM payroll_lines l JOIN payroll_runs r ON r.id=l.run_id "
                      "WHERE substr(r.month,1,4)=? GROUP BY r.month, l.shift", (str(year),)):
            pay.setdefault(r["m"], {})[r["s"]] = r["net"]
        out["payroll"] = [{"month": m, "morning": (pay.get(m) or {}).get("morning", 0), "evening": (pay.get(m) or {}).get("evening", 0),
                           "has": m in pay} for m in months]
    return out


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
    "advance": ("قسط سلفة", "Advance installment"), "advance_fine": ("غرامة تأخير سلفة", "Advance late fine"),
    "leave_excess": ("إجازات فوق الحد", "Leave over the limit"), "hourly_leave": ("إجازات زمنية", "Hourly leave"), "salary_cut": ("قطع راتب", "Salary cut"), "deduction": ("استقطاع", "Deduction"),
    "section": ("القسم", "Section"), "item": ("البند", "Item"), "value": ("القيمة", "Value"),
    "ms_people": ("الموظفون", "People"), "ms_active": ("الموظفون المستمرون", "Active employees"), "ms_hired": ("المعيّنون هذا الشهر", "Hired this month"),
    "ms_left": ("تركوا الخدمة هذا الشهر", "Left this month"), "ms_evening": ("بدوام مسائي", "On the evening shift"),
    "ms_leave": ("الإجازات", "Leave"), "ms_leaves": ("الإجازات الموافق عليها", "Approved leave"), "ms_leave_days": ("أيام الإجازات", "Leave days"),
    "ms_leave_pending": ("طلبات بانتظار الموافقة", "Requests waiting"), "ms_attendance": ("الدوام", "Attendance"),
    "ms_documents": ("الكتب والأوامر", "Documents"), "incoming": ("وارد", "Incoming"), "outgoing": ("صادر", "Outgoing"), "internal": ("داخلي", "Internal"),
    "incomplete": ("غير مكتملة (الكل)", "Incomplete (all)"), "ms_career": ("المسار الوظيفي", "Career"), "bonus": ("علاوات", "Yearly bonuses"),
    "promotion": ("ترفيعات", "Promotions"), "thanks": ("شكر وتقدير", "Thanks"), "penalty": ("تنبيه وإنذار وعقوبة", "Penalties"),
    "ms_assign_new": ("تكليفات جديدة", "New assignments"), "ms_assign_end": ("تكليفات انتهت", "Assignments ended"), "ms_work": ("المهام", "Tasks"),
    "ms_tasks_done": ("مهام أُنجزت", "Tasks done"), "ms_tasks_open": ("مهام مفتوحة", "Open tasks"), "ms_payroll": ("الرواتب", "Payroll"),
    "ms_payroll_state": ("حالة الكشف", "Payroll status"), "approved": ("معتمد", "Approved"), "draft_run": ("مسودة", "Draft"), "ms_none": ("لم يُعدّ", "Not prepared"),
    "gross": ("إجمالي الرواتب", "Gross"), "net": ("صافي الرواتب", "Net"), "ms_net_morning": ("صافي الدوام الصباحي", "Morning net"),
    "ms_net_evening": ("صافي الدوام المسائي", "Evening net"), "ms_adv_issued": ("سلف صُرفت", "Advances issued"), "ms_adv_paid": ("أقساط استُقطعت", "Installments repaid"),
}

REPORT_TITLES = {
    "employees_list": ("قائمة الموظفين", "Employees list"), "by_department": ("الموظفون حسب القسم والتخصص", "Employees by department"),
    "by_degree": ("الموظفون حسب الشهادة والعنوان الوظيفي", "Employees by degree and title"), "leaves": ("كشف الإجازات", "Leave list"),
    "leave_balances": ("أرصدة الإجازات", "Leave balances"), "payroll": ("كشف الرواتب", "Payroll"),
    "deductions": ("الاستقطاعات", "Deductions"), "thanks": ("كتب الشكر والتقدير", "Thanks and appreciation"),
    "penalties": ("سجل العقوبات", "Penalties"), "promotions": ("سجل الترقيات والعلاوات", "Promotions and bonuses"),
    "assignments": ("التكليفات", "Assignments"), "transfers": ("النقل والتنسيب", "Transfers"),
    "attendance_monthly": ("تقرير الغياب الشهري", "Monthly attendance"), "training": ("الدورات والإيفادات", "Training and missions"),
    "employee_file": ("الملف الوظيفي", "Employee file"), "monthly_summary": ("الملخص الشهري", "Monthly summary"),
}


def label(key: str, lang: str) -> str:
    if key in EXTRA_LABELS:
        return EXTRA_LABELS[key][0 if lang == "ar" else 1]
    return field_label(key, lang)


def fmt(key: str, v: Any, lang: str) -> Any:
    if v is None:
        return ""
    if key in ("section", "item") or (key == "value" and isinstance(v, str)):
        return EXTRA_LABELS.get(v, (v, v))[0 if lang == "ar" else 1]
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


# Report look (matches the department's Excel template): blue title band, gray headings,
# light-blue alternate rows, thin column rules inside a thick frame.
X_BLUE, X_HEAD, X_BAND, X_FONT = "29559C", "D3D3D3", "F0F8FF", "Calibri"
NUMERIC_KEYS = {"n", "days", "grade", "stage", "year", "score", "minutes", "children_count", "graduation_year", "hours", "months",
                "absence_days", "interruption_days", "late_times", "late_minutes", "seniority_months"}


def _text_width(v: Any) -> float:
    """Rough Excel width of a value (Arabic letters are a little wider than the column unit)."""
    s = str(v if v is not None else "")
    return sum(1.15 if "\u0600" <= ch <= "\u06ff" else 1.0 for ch in s)


def write_xlsx(path: Path, title: str, columns: list[str], rows: list[dict], lang: str, totals: dict | None = None,
               subtitle: str = "", org: str = "") -> None:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter
    wb = Workbook()
    ws = wb.active
    ws.title = "".join(ch for ch in title if ch not in "[]:*?/\\")[:31] or "Report"
    rtl = lang == "ar"
    ws.sheet_view.rightToLeft = rtl
    ws.sheet_view.showGridLines = False
    n = max(1, len(columns))
    last = get_column_letter(n)
    start = "right" if rtl else "left"
    medium, thick, thin = Side(style="medium"), Side(style="thick"), Side(style="thin")
    fill = lambda c: PatternFill("solid", fgColor=c)  # noqa: E731

    def box(r1: int, r2: int, side: Side, top: Side | None = None, bottom: Side | None = None) -> None:
        for r in range(r1, r2 + 1):
            for ci in range(1, n + 1):
                cell = ws.cell(row=r, column=ci)
                b = cell.border
                cell.border = Border(left=side if ci == 1 else b.left, right=side if ci == n else b.right,
                                     top=(top or side) if r == r1 else b.top, bottom=(bottom or side) if r == r2 else b.bottom)

    # title band (rows 1-2) and the "made by" line (row 3), framed together
    ws.merge_cells(f"A1:{last}2")
    ws["A1"] = title
    ws["A1"].font = Font(name=X_FONT, size=20, color="FFFFFF")
    ws["A1"].fill = fill(X_BLUE)
    ws["A1"].alignment = Alignment(horizontal=start, vertical="center", indent=2)
    ws.row_dimensions[1].height = 22
    ws.row_dimensions[2].height = 22
    made = f"أُنشئ بواسطة UniStaff بتاريخ {date.today().isoformat()}" if rtl else f"Created with UniStaff on {date.today().isoformat()}"
    ws.merge_cells(f"A3:{last}3")
    ws["A3"] = "   ·   ".join(x for x in (org, made) if x)
    ws["A3"].font = Font(name=X_FONT, size=11)
    ws["A3"].alignment = Alignment(horizontal=start, vertical="center", indent=2)
    ws.row_dimensions[3].height = 20
    box(1, 3, medium)
    # a line about what the report holds
    ws.row_dimensions[4].height = 8
    info = "   ·   ".join(x for x in (subtitle, f"{len(rows)} " + ("سجل" if rtl else "records")) if x)
    ws.merge_cells(f"A5:{last}5")
    ws["A5"] = info
    ws["A5"].font = Font(name=X_FONT, size=11, color="404040")
    ws["A5"].alignment = Alignment(horizontal=start, vertical="center", indent=1)
    ws.row_dimensions[5].height = 20
    # the table
    head = 6
    for ci, c in enumerate(columns, start=1):
        cell = ws.cell(row=head, column=ci, value=label(c, lang))
        cell.font = Font(name=X_FONT, size=11, bold=True)
        cell.fill = fill(X_HEAD)
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = Border(left=thin if ci > 1 else None)
    ws.row_dimensions[head].height = 24
    widths = [_text_width(label(c, lang)) for c in columns]
    long_text = [False] * n
    r = head
    for i, rec in enumerate(rows):
        r += 1
        for ci, c in enumerate(columns, start=1):
            v = rec.get(c)
            val = v if (c in MONEY_KEYS or isinstance(v, (int, float))) and c not in SELECT_KEYS and not isinstance(v, bool) else fmt(c, v, lang)
            if isinstance(val, str):
                val = " ".join(val.split())  # one space between words
            cell = ws.cell(row=r, column=ci, value=val if val != "" else None)
            if isinstance(val, str) and val.startswith("="):
                cell.data_type = "s"  # typed text, never a formula
            cell.font = Font(name=X_FONT, size=11)
            if i % 2 == 0:
                cell.fill = fill(X_BAND)
            numeric = isinstance(val, (int, float))
            if c in MONEY_KEYS and numeric:
                cell.number_format = "#,##0"
                cell.alignment = Alignment(horizontal="center", vertical="center")
            elif numeric or c in NUMERIC_KEYS or c in SELECT_KEYS or "date" in c or c in ("month", "start_month", "end_month"):
                cell.alignment = Alignment(horizontal="center", vertical="center")
            else:
                w = _text_width(val)
                long_text[ci - 1] |= w > 48
                cell.alignment = Alignment(horizontal=start, vertical="center", indent=1, wrap_text=w > 48)
            cell.border = Border(left=thin if ci > 1 else None)
            if i < 400:
                shown = f"{val:,.0f}" if c in MONEY_KEYS and numeric else val
                widths[ci - 1] = max(widths[ci - 1], _text_width(shown))
        if not any(long_text):
            ws.row_dimensions[r].height = 20
    last_body = r
    if totals:
        r += 1
        for ci, c in enumerate(columns, start=1):
            v = ("المجموع" if rtl else "Total") if ci == 1 else totals.get(c)
            cell = ws.cell(row=r, column=ci, value=v)
            cell.font = Font(name=X_FONT, size=11, bold=True)
            cell.fill = fill(X_HEAD)
            cell.alignment = Alignment(horizontal="center" if ci > 1 else start, vertical="center", indent=0 if ci > 1 else 1)
            if isinstance(v, (int, float)):
                cell.number_format = "#,##0"
            cell.border = Border(left=thin if ci > 1 else None, top=medium, bottom=medium)
        ws.row_dimensions[r].height = 22
    box(head, max(r, head), thick, top=thick, bottom=medium if totals else thick)
    for ci in range(1, n + 1):
        ws.column_dimensions[get_column_letter(ci)].width = round(min(50, max(10, widths[ci - 1] + 5)), 1)
    ws.freeze_panes = ws.cell(row=head + 1, column=2 if n > 2 else 1)
    # printing: fit to the page width, repeat the headings
    ws.print_title_rows = f"{head}:{head}"
    ws.page_setup.orientation = "landscape" if n > 6 else "portrait"
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_options.horizontalCentered = True
    ws.page_margins.left = ws.page_margins.right = 0.4
    ws.page_margins.top = ws.page_margins.bottom = 0.5
    ws.oddFooter.center.text = "&P / &N"
    del last_body
    wb.save(path)


def write_pdf(ctx: Ctx, path: Path, title: str, subtitle: str, columns: list[str], rows: list[dict], lang: str, wide: bool,
              totals: dict | None = None) -> None:
    body = [[fmt(c, r.get(c), lang) for c in columns] for r in rows]
    if totals:
        body.append([("المجموع" if lang == "ar" else "Total") if i == 0 else fmt(c, totals.get(c), lang) for i, c in enumerate(columns)])
    numeric = {i for i, c in enumerate(columns) if c in MONEY_KEYS or c in NUMERIC_KEYS or c in SELECT_KEYS or "date" in c or "month" in c}
    from reportlab.lib.pagesizes import A4, landscape
    avail = (landscape(A4) if wide else A4)[0] - 2 * pdf.MARGIN
    t = pdf.table(body, [label(c, lang) for c in columns], lang, numeric=numeric, avail=avail, totals=bool(totals))
    count = f"{len(rows)} " + ("سجل" if lang == "ar" else "records")
    pdf.build(path, title, f"{subtitle}  ·  {count}" if subtitle else count, [t], lang, wide, _org(ctx))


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
            write_xlsx(out, title, data["columns"], data["rows"], lang, data.get("totals"), data.get("subtitle", ""), _org(ctx))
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
            write_xlsx(out, title, cols, rows, lang, org=_org(ctx))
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
    blocks.append("البيانات الشخصية والوظيفية" if lang == "ar" else "Personal and job details")
    blocks.append(pdf.kv_table(pairs, lang))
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
        num = {i for i, col in enumerate(cols) if col in MONEY_KEYS or col in NUMERIC_KEYS or col in SELECT_KEYS or "date" in col}
        blocks.append(pdf.table([[fmt(col, r.get(col), lang) for col in cols] for r in rows], [label(col, lang) for col in cols], lang, numeric=num))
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
            terms = [f"t.{c} LIKE ? ESCAPE '\\'" for c in k.search]
            if k.field("employee_id") and name != "employees":
                terms.append("e.full_name LIKE ? ESCAPE '\\'")
            if k.field("doc_id"):
                terms += ["d.doc_no LIKE ? ESCAPE '\\'", "d.subject LIKE ? ESCAPE '\\'"]
            where.append("(" + " OR ".join(terms or ["0"]) + ")")
            args += [like(q)] * len(terms)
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
        for r in ctx.db.q(f"SELECT {sel} FROM {name} t{joins} WHERE {' AND '.join(where)} ORDER BY t.{k.date or 'id'} DESC LIMIT ?", args + [limit]):
            out.append({"kind": name, "id": r["id"], "title": r.get(k.title), "date": r.get(k.date) if k.date else None,
                        "type": r.get("kind") or r.get("doc_type") or r.get("leave_type") or r.get("role") or r.get("status"),
                        "employee_id": r["id"] if name == "employees" else r.get("employee_id"),
                        "employee_name": r.get("full_name") if name == "employees" else r.get("employee_name"),
                        "doc_no": r.get("doc_no") or r.get("doc_no_")})
    out.sort(key=lambda x: x["date"] or "", reverse=True)
    return out[:limit]


