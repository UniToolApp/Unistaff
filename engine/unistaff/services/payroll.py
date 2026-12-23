"""Monthly payroll.

Each employee gets one line per shift.  Bachelor's degree holders working the evening shift
(``shift`` = evening or both) get a separate **evening** line with its own salary; everyone
else gets a single **morning** line.  Deductions follow the rules in Settings → Rules.
"""
from __future__ import annotations

import calendar
import json
from datetime import date

from ..db import now
from ..rpc.server import Ctx, ServiceError, rpc
from .audit import audit
from .hooks import PAYROLL_NOTE
from .records import MONTH_RE, parse_date
from .rules import get_rules, rule_on


def _month_bounds(month: str) -> tuple[date, date]:
    if not MONTH_RE.match(month or ""):
        raise ServiceError("invalid", "Month must be YYYY-MM", {"field": "month"})
    y, m = int(month[:4]), int(month[5:])
    return date(y, m, 1), date(y, m, calendar.monthrange(y, m)[1])


def _overlap_days(a: str, b: str, lo: date, hi: date) -> int:
    s, e = parse_date(a), parse_date(b) or parse_date(a)
    if not s:
        return 0
    s, e = max(s, lo), min(e, hi)
    return max(0, (e - s).days + 1)


def evening_allowed(rules: dict, emp: dict) -> bool:
    return emp.get("degree") == "bachelor" or bool(rules["payroll"].get("eveningAnyDegree"))


def shifts_of(emp: dict, rules: dict | None = None) -> list[str]:
    ok = evening_allowed(rules, emp) if rules else emp.get("degree") == "bachelor"
    if ok and emp.get("shift") in ("evening", "both"):
        return ["morning", "evening"] if emp["shift"] == "both" else ["evening"]
    return ["morning"]


def _applies(item_shift: str | None, line_shift: str) -> bool:
    return (item_shift or "morning") in (line_shift, "both")


def compute_employee(ctx: Ctx, emp: dict, month: str, rules: dict | None = None, items: list[dict] | None = None) -> list[dict]:
    rules = rules or get_rules(ctx)
    pr = rules["payroll"]
    lo, hi = _month_bounds(month)
    items = items if items is not None else ctx.db.q("SELECT * FROM payroll_items WHERE employee_id=? AND deleted_at IS NULL AND (recurring=1 OR month=?)",
                     (emp["id"], month))
    leaves = ctx.db.q("SELECT * FROM leaves WHERE employee_id=? AND leave_type='unpaid' AND status='approved' AND deleted_at IS NULL "
                      "AND start_date<=? AND end_date>=?", (emp["id"], hi.isoformat(), lo.isoformat()))
    att = ctx.db.q("SELECT * FROM attendance WHERE employee_id=? AND approved=1 AND deleted_at IS NULL AND date BETWEEN ? AND ?",
                   (emp["id"], lo.isoformat(), hi.isoformat()))
    lines = []
    base = float(emp.get("nominal_salary") or 0)
    on = lambda k: rule_on(rules, k)  # noqa: E731
    shifts = shifts_of(emp, rules)
    for shift in shifts:
        detail: list[dict] = []
        if shift == "morning":
            nominal = base
            with_allow = True
            with_retire = True
        else:
            nominal = float(emp.get("evening_salary") or round(base * pr["eveningPct"] / 100))
            with_allow = bool(pr["eveningAllowances"])
            with_retire = bool(pr["eveningRetirement"])
        allowances = 0.0
        if with_allow:
            pct = float(pr["certificatePct"].get(emp.get("degree") or "", 0))
            if pct and on("certificate"):
                a = round(nominal * pct / 100)
                detail.append({"type": "allowance", "code": "certificate", "amount": a, "pct": pct})
                allowances += a
            if on("marital") and emp.get("marital_status") == "married" and pr["maritalAllowance"]:
                detail.append({"type": "allowance", "code": "marital", "amount": pr["maritalAllowance"]})
                allowances += pr["maritalAllowance"]
            kids = min(int(emp.get("children_count") or 0), int(pr["maxChildren"]))
            if kids and pr["childAllowance"] and on("children"):
                a = kids * pr["childAllowance"]
                detail.append({"type": "allowance", "code": "children", "amount": a, "count": kids})
                allowances += a
        custom_ded: list[dict] = []
        for r in pr.get("customRules") or []:
            if not r.get("enabled", True) or not _applies(r.get("shift") or "both", shift):
                continue
            if r.get("degrees") and emp.get("degree") not in r["degrees"]:
                continue
            if r["type"] == "allowance" and not with_allow:
                continue
            val = float(r.get("value") or 0)
            amt = round(nominal * val / 100) if r.get("mode") == "pct" else val
            if not amt:
                continue
            row = {"type": r["type"], "code": "rule", "name": r.get("name"), "amount": amt, "rule_id": r.get("id")}
            if r.get("mode") == "pct":
                row["pct"] = val
            if r["type"] == "allowance":
                allowances += amt
                detail.append(row)
            else:
                custom_ded.append(row)
        rewards = 0.0
        manual_ded: list[dict] = []
        for it in items:
            if not _applies(it["shift"], shift):
                continue
            amt = float(it["amount"] or 0) + round(nominal * float(it["percent"] or 0) / 100)
            if not amt:
                continue
            if it["item_type"] == "allowance":
                allowances += amt
                detail.append({"type": "allowance", "code": "item", "name": it["name"], "amount": amt, "item_id": it["id"]})
            elif it["item_type"] == "reward":
                rewards += amt
                detail.append({"type": "reward", "code": "reward", "name": it["name"], "amount": amt, "item_id": it["id"]})
            else:
                manual_ded.append({"type": "deduction", "code": it["item_type"], "name": it["name"], "amount": amt, "item_id": it["id"]})
        gross = nominal + allowances + rewards
        daily = (nominal + allowances) / float(pr["dayBase"] or 30)
        deductions = 0.0
        if with_retire and pr["retirementPct"] and on("retirement"):
            a = round(nominal * pr["retirementPct"] / 100)
            detail.append({"type": "deduction", "code": "retirement", "amount": a, "pct": pr["retirementPct"]})
            deductions += a
        if pr["taxPct"] and on("tax"):
            a = round(gross * pr["taxPct"] / 100)
            detail.append({"type": "deduction", "code": "tax", "amount": a, "pct": pr["taxPct"]})
            deductions += a
        if rules["leave"]["unpaidDeducts"] and on("unpaidLeave"):
            days = sum(_overlap_days(l["start_date"], l["end_date"], lo, hi) for l in leaves if _applies(l["shift"] or "both", shift))
            if days:
                a = round(daily * days)
                detail.append({"type": "deduction", "code": "unpaid_leave", "amount": a, "days": days})
                deductions += a
        if pr["deductApprovedAbsence"] and on("absence"):
            days = sum(int(x["days"] or 1) for x in att if x["kind"] in ("absence", "interruption") and _applies(x["shift"] or "both", shift))
            if days:
                a = round(daily * days)
                detail.append({"type": "deduction", "code": "absence", "amount": a, "days": days})
                deductions += a
        if pr["deductLate"] and on("late"):
            mins = sum(int(x["minutes"] or 0) for x in att if x["kind"] == "late" and _applies(x["shift"] or "both", shift))
            if mins:
                a = round(daily * mins / (float(pr.get("workHoursPerDay") or 7) * 60))
                detail.append({"type": "deduction", "code": "late", "amount": a, "minutes": mins})
                deductions += a
        for d in custom_ded + manual_ded:
            detail.append(d)
            deductions += d["amount"]
        if shift == shifts[0]:
            # last month's leave beyond the limit, and hourly leave, come off this month's salary
            from .leave import prev_month, usage
            lm = prev_month(month)
            u = usage(ctx, emp["id"], lm, rules)
            lv = rules["leave"]
            if u["excess"]:
                a = round(u["excess"] * (daily if lv.get("excessMode", "daily") == "daily" else float(lv.get("excessAmount") or 0)))
                if a:
                    detail.append({"type": "deduction", "code": "leave_excess", "amount": a, "days": u["excess"], "month": lm})
                    deductions += a
            if u["hourlyCharged"]:
                if lv.get("hourlyMode", "days") == "days":
                    a = round(daily * u["hourlyDays"])
                else:
                    a = round(u["hourlyCharged"] * float(lv.get("hourlyAmount") or 0))
                if a:
                    detail.append({"type": "deduction", "code": "hourly_leave", "amount": a, "count": u["hourlyCharged"],
                                   "days": u["hourlyDays"], "month": lm})
                    deductions += a
            for adv in ctx.db.q("SELECT * FROM advances WHERE employee_id=? AND deleted_at IS NULL AND COALESCE(start_month,'')<=? ORDER BY id",
                                (emp["id"], month)):
                st = advance_state(ctx, adv, month)
                # never take more than the salary still holds: what is recorded as repaid must really be withheld,
                # and the rest stays overdue for the next month
                a = round(min(st["due"], st["left"], max(0.0, gross - deductions)), 2)
                if a > 0.001:
                    row = {"type": "deduction", "code": "advance", "amount": a, "advance_id": adv["id"], "remaining": round(st["left"] - a, 2)}
                    if st["arrears"]:
                        row["arrears"] = st["arrears"]
                    detail.append(row)
                    deductions += a
                fine = min(st["fine"], max(0.0, gross - deductions))
                if fine > 0.001:
                    detail.append({"type": "deduction", "code": "advance_fine", "amount": fine, "advance_id": adv["id"],
                                   "arrears": st["arrears"]})
                    deductions += fine
        deductions = min(deductions, gross)
        lines.append({"employee_id": emp["id"], "shift": shift, "nominal": nominal, "allowances": allowances, "rewards": rewards,
                      "gross": gross, "deductions": deductions, "net": round(gross - deductions, 2), "detail": detail})
    return lines


def _months_between(a: str, b: str) -> int:
    return (int(b[:4]) - int(a[:4])) * 12 + int(b[5:7]) - int(a[5:7])


def advance_state(ctx: Ctx, adv: dict, month: str) -> dict:
    """Where an advance stands at the start of ``month``.

    ``arrears``: installments that fell due in earlier months and were not paid; they are taken
    this month on top of the installment (``due``), and, when the advance has a fine, the fine is
    charged for every month that starts with arrears.
    """
    paid_before = float(ctx.db.val("SELECT COALESCE(SUM(amount),0) FROM advance_payments WHERE advance_id=? AND deleted_at IS NULL "
                                   "AND COALESCE(month, substr(date,1,7))<?", (adv["id"], month)) or 0)
    # everything repaid except this month's own payroll installment (so an approved month still computes the same)
    paid_other = float(ctx.db.val("SELECT COALESCE(SUM(amount),0) FROM advance_payments WHERE advance_id=? AND deleted_at IS NULL "
                                  "AND NOT (COALESCE(month,'')=? AND COALESCE(notes,'')=?)", (adv["id"], month, PAYROLL_NOTE)) or 0)
    by_hand = float(ctx.db.val("SELECT COALESCE(SUM(amount),0) FROM advance_payments WHERE advance_id=? AND deleted_at IS NULL "
                               "AND COALESCE(month, substr(date,1,7))=? AND COALESCE(notes,'')<>?", (adv["id"], month, PAYROLL_NOTE)) or 0)
    amount, inst = float(adv["amount"]), float(adv["installment"] or adv["amount"])
    start = adv.get("start_month") or (adv.get("date") or month)[:7]
    elapsed = max(0, _months_between(start, month))
    expected = min(amount, inst * elapsed)
    arrears = round(max(0.0, expected - paid_before), 2)
    left = round(amount - paid_other, 2)
    fine = 0.0
    if arrears > 0.001 and left > 0.001 and (adv.get("fine_type") or "none") != "none":
        v = float(adv.get("fine_value") or 0)
        fine = round(v if adv["fine_type"] == "fixed" else arrears * v / 100)
    # what was already paid by hand this month is not taken again from the salary
    return {"left": left, "due": max(0.0, inst + arrears - by_hand), "arrears": arrears, "fine": fine, "expected": expected, "paid": paid_before}


def _run(ctx: Ctx, month: str) -> dict | None:
    return ctx.db.one("SELECT * FROM payroll_runs WHERE month=?", (month,))


def _totals(ctx: Ctx, run_id: int) -> dict:
    r = ctx.db.one("SELECT COUNT(DISTINCT employee_id) employees, COUNT(*) lines, COALESCE(SUM(nominal),0) nominal, "
                   "COALESCE(SUM(allowances),0) allowances, COALESCE(SUM(rewards),0) rewards, COALESCE(SUM(gross),0) gross, "
                   "COALESCE(SUM(deductions),0) deductions, COALESCE(SUM(net),0) net FROM payroll_lines WHERE run_id=?", (run_id,))
    by = {s["shift"]: s for s in ctx.db.q("SELECT shift, COUNT(*) n, COALESCE(SUM(net),0) net, COALESCE(SUM(gross),0) gross "
                                          "FROM payroll_lines WHERE run_id=? GROUP BY shift", (run_id,))}
    return {**r, "byShift": by}


@rpc("payroll.preview", perm=("finance", "read"), unlocked=True)
def preview(ctx: Ctx, employee_id: int, month: str, patch: dict | None = None, items: list | None = None) -> list[dict]:
    """Salary lines for one employee with unsaved changes applied (nothing is stored)."""
    emp = ctx.db.one("SELECT * FROM employees WHERE id=? AND deleted_at IS NULL", (employee_id,))
    if not emp:
        raise ServiceError("not_found", "Employee not found")
    emp = {**emp, **{k: v for k, v in (patch or {}).items() if k in emp}}
    its = None
    if items is not None:
        its = [{"id": it.get("id"), "item_type": it.get("item_type") or "allowance", "name": it.get("name") or "",
                "amount": float(it.get("amount") or 0), "percent": float(it.get("percent") or 0), "shift": it.get("shift") or "morning"}
               for it in items if it.get("recurring", True) or it.get("month") == month]
    return compute_employee(ctx, emp, month, None, its)


def _on_payroll(ctx: Ctx, month: str) -> list[dict]:
    """Active employees who had started work by the end of the month."""
    return ctx.db.q("SELECT * FROM employees WHERE deleted_at IS NULL AND status='active' "
                    "AND COALESCE(NULLIF(start_date,''), NULLIF(hire_date,''), '')<=? ORDER BY full_name", (_month_bounds(month)[1].isoformat(),))


def _changed(ctx: Ctx, run: dict) -> int:
    """How many employees of a draft would get a different salary if it were calculated now."""
    rules = get_rules(ctx)
    was: dict[int, dict] = {}
    for ln in ctx.db.q("SELECT employee_id, shift, gross, net, detail FROM payroll_lines WHERE run_id=?", (run["id"],)):
        was.setdefault(ln["employee_id"], {})[ln["shift"]] = (ln["gross"], ln["net"], ln["detail"])
    now_: dict[int, dict] = {}
    for e in _on_payroll(ctx, run["month"]):
        now_[e["id"]] = {ln["shift"]: (ln["gross"], ln["net"], json.dumps(ln["detail"], ensure_ascii=False))
                         for ln in compute_employee(ctx, e, run["month"], rules)}
    return sum(1 for i in was.keys() | now_.keys() if was.get(i) != now_.get(i))


@rpc("payroll.generate", perm=("finance", "write"))
def generate(ctx: Ctx, month: str) -> dict:
    _month_bounds(month)
    run = _run(ctx, month)
    if run and run["status"] == "approved":
        raise ServiceError("approved", "This month is approved; reopen it first")
    rules = get_rules(ctx)
    emps = _on_payroll(ctx, month)
    with ctx.db.tx():
        if run:
            ctx.db.ex("DELETE FROM payroll_lines WHERE run_id=?", (run["id"],))
            run_id = run["id"]
        else:
            run_id = ctx.db.ex("INSERT INTO payroll_runs(month,status,created_at) VALUES(?,?,?)", (month, "draft", now()))
        for e in emps:
            for ln in compute_employee(ctx, e, month, rules):
                ctx.db.ex("INSERT INTO payroll_lines(run_id,employee_id,shift,nominal,allowances,rewards,gross,deductions,net,detail) "
                          "VALUES(?,?,?,?,?,?,?,?,?,?)",
                          (run_id, ln["employee_id"], ln["shift"], ln["nominal"], ln["allowances"], ln["rewards"], ln["gross"],
                           ln["deductions"], ln["net"], json.dumps(ln["detail"], ensure_ascii=False)))
        t = _totals(ctx, run_id)
        ctx.db.ex("UPDATE payroll_runs SET totals=?, created_at=? WHERE id=?", (json.dumps(t), now(), run_id))
        audit(ctx, "generate", "payroll", run_id, month, None, t)
    return get(ctx, month)


@rpc("payroll.get", perm=("finance", "read"), unlocked=True)
def get(ctx: Ctx, month: str, shift: str = "", q: str = "") -> dict:
    run = _run(ctx, month)
    if not run:
        return {"month": month, "run": None, "lines": [], "totals": None}
    where, args = ["l.run_id=?"], [run["id"]]
    if shift:
        where.append("l.shift=?")
        args.append(shift)
    if q:
        where.append("(e.full_name LIKE ? OR e.emp_no LIKE ?)")
        args += [f"%{q}%", f"%{q}%"]
    lines = ctx.db.q("SELECT l.*, e.full_name employee_name, e.emp_no employee_no, e.degree, e.grade, e.stage, e.department "
                     f"FROM payroll_lines l LEFT JOIN employees e ON e.id=l.employee_id WHERE {' AND '.join(where)} "
                     "ORDER BY e.full_name, l.shift DESC", args)
    for ln in lines:
        ln["detail"] = json.loads(ln["detail"] or "[]")
        ln["employee_name"] = ln["employee_name"] or f"#{ln['employee_id']}"  # purged since
    return {"month": month, "run": run, "lines": lines, "totals": _totals(ctx, run["id"]),
            "changed": _changed(ctx, run) if run["status"] == "draft" else 0}


@rpc("payroll.months", perm=("finance", "read"), unlocked=True)
def months(ctx: Ctx) -> list[dict]:
    rows = ctx.db.q("SELECT id, month, status, created_at, approved_at, approved_by, totals FROM payroll_runs ORDER BY month DESC")
    for r in rows:
        r["totals"] = json.loads(r["totals"] or "null")
    return rows


@rpc("payroll.approve", perm=("finance", "write"))
def approve(ctx: Ctx, month: str) -> dict:
    run = _run(ctx, month)
    if not run:
        raise ServiceError("not_found", "Generate the payroll first")
    if run["status"] == "approved":
        return get(ctx, month)
    n = _changed(ctx, run)
    if n:
        raise ServiceError("payroll_changed", "Data changed after this payroll was prepared; recalculate it first", {"n": n})
    with ctx.db.tx():
        for ln in ctx.db.q("SELECT * FROM payroll_lines WHERE run_id=?", (run["id"],)):
            for d in json.loads(ln["detail"] or "[]"):
                if d.get("code") == "advance":
                    ctx.db.ex("INSERT INTO advance_payments(advance_id,employee_id,amount,date,month,notes,created_at,updated_at,created_by) "
                              "VALUES(?,?,?,?,?,?,?,?,?)",
                              (d["advance_id"], ln["employee_id"], d["amount"], date.today().isoformat(), month, PAYROLL_NOTE, now(), now(),
                               ctx.username))
        ctx.db.ex("UPDATE payroll_runs SET status='approved', approved_at=?, approved_by=? WHERE id=?", (now(), ctx.username, run["id"]))
        audit(ctx, "approve", "payroll", run["id"], month)
    return get(ctx, month)


@rpc("payroll.reopen", perm=("admin", "write"))
def reopen(ctx: Ctx, month: str) -> dict:
    run = _run(ctx, month)
    if not run:
        raise ServiceError("not_found", "No payroll for this month")
    with ctx.db.tx():
        ctx.db.ex("DELETE FROM advance_payments WHERE month=? AND notes=?", (month, PAYROLL_NOTE))
        ctx.db.ex("UPDATE payroll_runs SET status='draft', approved_at=NULL, approved_by=NULL WHERE id=?", (run["id"],))
        audit(ctx, "reopen", "payroll", run["id"], month)
    return get(ctx, month)


@rpc("payroll.delete", perm=("finance", "write"))
def delete(ctx: Ctx, month: str) -> bool:
    run = _run(ctx, month)
    if not run:
        return False
    if run["status"] == "approved":
        raise ServiceError("approved", "Reopen the month before deleting it")
    with ctx.db.tx():
        ctx.db.ex("DELETE FROM payroll_lines WHERE run_id=?", (run["id"],))
        ctx.db.ex("DELETE FROM payroll_runs WHERE id=?", (run["id"],))
        audit(ctx, "delete", "payroll", run["id"], month)
    return True


@rpc("payroll.compare", perm=("finance", "read"), unlocked=True)
def compare(ctx: Ctx, a: str, b: str) -> dict:
    ra, rb = _run(ctx, a), _run(ctx, b)
    if not ra or not rb:
        raise ServiceError("not_found", "Both months must have a payroll")
    sql = ("SELECT employee_id, SUM(net) net, SUM(gross) gross, SUM(deductions) deductions FROM payroll_lines "
           "WHERE run_id=? GROUP BY employee_id")
    xa = {r["employee_id"]: r for r in ctx.db.q(sql, (ra["id"],))}
    xb = {r["employee_id"]: r for r in ctx.db.q(sql, (rb["id"],))}
    ids = set(xa) | set(xb)
    names = {e["id"]: e for e in ctx.db.q(
        f"SELECT id, full_name, emp_no FROM employees WHERE id IN ({','.join('?' * len(ids)) or 'NULL'})", list(ids))}
    rows = []
    for i in ids:
        na = (xa.get(i) or {}).get("net") or 0
        nb = (xb.get(i) or {}).get("net") or 0
        rows.append({"employee_id": i, "employee_name": names.get(i, {}).get("full_name"), "employee_no": names.get(i, {}).get("emp_no"),
                     "a": na, "b": nb, "diff": round(nb - na, 2)})
    rows.sort(key=lambda r: -abs(r["diff"]))
    return {"a": a, "b": b, "rows": rows, "totalA": sum(r["a"] for r in rows), "totalB": sum(r["b"] for r in rows)}


@rpc("payroll.history", perm=("finance", "read"), unlocked=True)
def history(ctx: Ctx, employee_id: int) -> list[dict]:
    return ctx.db.q("SELECT r.month, r.status, l.shift, l.nominal, l.allowances, l.rewards, l.gross, l.deductions, l.net "
                    "FROM payroll_lines l JOIN payroll_runs r ON r.id=l.run_id WHERE l.employee_id=? ORDER BY r.month DESC, l.shift DESC",
                    (employee_id,))


@rpc("payroll.log", perm=("finance", "read"), unlocked=True)
def salary_log(ctx: Ctx, employee_id: int | None = None, limit: int = 300) -> list[dict]:
    if employee_id:
        return ctx.db.q("SELECT s.*, e.full_name employee_name FROM salary_log s LEFT JOIN employees e ON e.id=s.employee_id "
                        "WHERE s.employee_id=? ORDER BY s.id DESC LIMIT ?", (employee_id, limit))
    return ctx.db.q("SELECT s.*, e.full_name employee_name FROM salary_log s LEFT JOIN employees e ON e.id=s.employee_id "
                    "ORDER BY s.id DESC LIMIT ?", (limit,))
