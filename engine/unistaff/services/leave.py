"""Leave balances: entitlement per year, carry-over of ordinary leave, used, pending and remaining days."""
from __future__ import annotations

from datetime import date

from ..db import now
from ..rpc.server import Ctx, ServiceError, rpc
from .audit import audit
from .records import parse_date
from .rules import get_rules, rule_on


def _used(ctx: Ctx, emp_id: int, year: int, ltype: str, status: str, exclude_id: int | None) -> int:
    """Days of a leave type in a year (a leave crossing the new year is split at 1 January)."""
    rows = ctx.db.q("SELECT id, start_date, end_date FROM leaves WHERE employee_id=? AND leave_type=? AND status=? "
                    "AND deleted_at IS NULL AND start_date<=? AND end_date>=?",
                    (emp_id, ltype, status, f"{year}-12-31", f"{year}-01-01"))
    total = 0
    for r in rows:
        if exclude_id and r["id"] == exclude_id:
            continue
        a = max(parse_date(r["start_date"]), date(year, 1, 1))
        b = min(parse_date(r["end_date"]), date(year, 12, 31))
        total += max(0, (b - a).days + 1)
    return total


def balance_for(ctx: Ctx, emp_id: int, year: int | None = None, exclude_id: int | None = None) -> dict:
    year = year or date.today().year
    rules = get_rules(ctx)["leave"]
    emp = ctx.db.one("SELECT hire_date, start_date FROM employees WHERE id=?", (emp_id,))
    if not emp:
        raise ServiceError("not_found", "Employee not found")
    begin = parse_date(emp["start_date"]) or parse_date(emp["hire_date"]) or date(year, 1, 1)

    def entitlement(y: int, per_year: float) -> float:
        if y < begin.year:
            return 0
        if y == begin.year:
            return round(per_year * (12 - begin.month + 1) / 12)
        return per_year

    # ordinary: carry over earlier years, capped
    carried = 0.0
    for y in range(begin.year, year):
        used_y = _used(ctx, emp_id, y, "ordinary", "approved", exclude_id)
        carried = min(rules["ordinaryMaxBalance"], max(0.0, carried + entitlement(y, rules["ordinaryPerYear"]) - used_y))
    out: dict = {"year": year, "carried": carried}
    for t, per in (("ordinary", rules["ordinaryPerYear"]), ("sick", rules["sickPerYear"]), ("special", rules["specialPerYear"])):
        ent = entitlement(year, per) + (carried if t == "ordinary" else 0)
        used = _used(ctx, emp_id, year, t, "approved", exclude_id)
        pending = _used(ctx, emp_id, year, t, "pending", exclude_id)
        out[t] = {"entitled": ent, "used": used, "pending": pending, "remaining": max(0, ent - used - pending)}
    for t in ("unpaid", "study", "maternity"):
        used = _used(ctx, emp_id, year, t, "approved", exclude_id)
        pending = _used(ctx, emp_id, year, t, "pending", exclude_id)
        out[t] = {"entitled": None, "used": used, "pending": pending, "remaining": None}
    return out


@rpc("leave.balance", perm=("hr", "read"), unlocked=True)
def leave_balance(ctx: Ctx, employee_id: int, year: int | None = None) -> dict:
    return balance_for(ctx, employee_id, year)


@rpc("leave.balances", perm=("hr", "read"), unlocked=True)
def leave_balances(ctx: Ctx, year: int | None = None, q: str = "") -> list[dict]:
    year = year or date.today().year
    emps = ctx.db.q("SELECT id, full_name, emp_no, department FROM employees WHERE deleted_at IS NULL AND status='active' "
                    "AND (full_name LIKE ? OR emp_no LIKE ?) ORDER BY full_name", (f"%{q}%", f"%{q}%"))
    out = []
    for e in emps:
        b = balance_for(ctx, e["id"], year)
        over = b["ordinary"]["used"] + b["ordinary"]["pending"] > b["ordinary"]["entitled"]
        out.append({**e, **{k: b[k] for k in ("ordinary", "sick", "special", "unpaid")}, "carried": b["carried"], "over": over})
    return out


@rpc("leave.decide", perm=("hr", "write"))
def leave_decide(ctx: Ctx, id: int, status: str, approved_by: str = "") -> dict:
    if status not in ("approved", "rejected", "pending"):
        raise ServiceError("invalid", "Unknown status", {"field": "status"})
    r = ctx.db.one("SELECT * FROM leaves WHERE id=? AND deleted_at IS NULL", (id,))
    if not r:
        raise ServiceError("not_found", "Leave not found")
    if status != "rejected" and r["status"] == "rejected":
        # its days may have been given to another leave while it was rejected
        from .hooks import check_overlap
        check_overlap(ctx, r, id)
    by = None if status == "pending" else approved_by or ctx.user.get("full_name") or r["approved_by"]
    ctx.db.ex("UPDATE leaves SET status=?, approved_by=?, updated_at=? WHERE id=?", (status, by, now(), id))
    audit(ctx, "update", "leaves", id, status, {"status": r["status"]}, {"status": status})
    return ctx.db.one("SELECT * FROM leaves WHERE id=?", (id,))


@rpc("leave.resume", perm=("hr", "write"))
def leave_resume(ctx: Ctx, id: int, on: str | None = None) -> dict:
    """Record the return to work after a leave."""
    r = ctx.db.one("SELECT * FROM leaves WHERE id=? AND deleted_at IS NULL", (id,))
    if not r:
        raise ServiceError("not_found", "Leave not found")
    d = on or date.today().isoformat()
    if not parse_date(d):
        raise ServiceError("invalid", "Invalid date", {"field": "resumed_date"})
    if parse_date(d) < parse_date(r["start_date"]):
        raise ServiceError("not_started", "This leave has not started yet", {"field": "resumed_date"})
    ctx.db.ex("UPDATE leaves SET resumed_date=?, updated_at=? WHERE id=?", (d, now(), id))
    audit(ctx, "update", "leaves", id, "resume", {"resumed_date": r["resumed_date"]}, {"resumed_date": d})
    return ctx.db.one("SELECT * FROM leaves WHERE id=?", (id,))


# ------------------------------------------------------------------ leave limit and hourly leave
def prev_month(month: str) -> str:
    y, m = int(month[:4]), int(month[5:7])
    return f"{y - 1}-12" if m == 1 else f"{y}-{m - 1:02d}"


def next_month(month: str) -> str:
    y, m = int(month[:4]), int(month[5:7])
    return f"{y + 1}-01" if m == 12 else f"{y}-{m + 1:02d}"


def _bounds(month: str) -> tuple[date, date]:
    import calendar
    y, m = int(month[:4]), int(month[5:7])
    return date(y, m, 1), date(y, m, calendar.monthrange(y, m)[1])


def _leave_days(ctx: Ctx, emp_id: int, types: list[str], lo: date, hi: date) -> int:
    types = [t for t in types if t != "hourly"]
    if not types:
        return 0
    rows = ctx.db.q(f"SELECT start_date, end_date FROM leaves WHERE employee_id=? AND status='approved' AND deleted_at IS NULL "
                    f"AND leave_type IN ({','.join('?' * len(types))}) AND start_date<=? AND end_date>=?",
                    [emp_id, *types, hi.isoformat(), lo.isoformat()])
    total = 0
    for r in rows:
        a, b = parse_date(r["start_date"]), parse_date(r["end_date"]) or parse_date(r["start_date"])
        total += max(0, (min(b, hi) - max(a, lo)).days + 1)
    return total


def _hourly(ctx: Ctx, emp_id: int, lo: date, hi: date) -> int:
    return int(ctx.db.val("SELECT COUNT(*) FROM leaves WHERE employee_id=? AND leave_type='hourly' AND status='approved' "
                          "AND deleted_at IS NULL AND start_date BETWEEN ? AND ?", (emp_id, lo.isoformat(), hi.isoformat())) or 0)


def usage(ctx: Ctx, emp_id: int, month: str, rules: dict | None = None) -> dict:
    """Leave taken in ``month`` that goes beyond the rules; it is deducted from the following month's salary.

    * limit: approved days of the counted types above ``limitDays`` in the month (or in the year so far);
    * hourly: hourly leaves above ``hourlyFree`` a month; in ``days`` mode every ``hourlyPerDay`` of them
      (counted through the year, so the remainder carries over) make one day's absence.
    """
    rules = rules or get_rules(ctx)
    lv = rules["leave"]
    lo, hi = _bounds(month)
    types = list(lv.get("limitTypes") or [])
    if lv.get("unpaidDeducts") and rule_on(rules, "unpaidLeave"):
        types = [t for t in types if t != "unpaid"]  # already deducted in its own month: never charged twice
    days = _leave_days(ctx, emp_id, types, lo, hi)
    limit = float(lv.get("limitDays") or 0)
    excess = 0.0
    if lv.get("limitEnabled"):
        if lv.get("limitPeriod") == "year":
            cum = _leave_days(ctx, emp_id, types, date(lo.year, 1, 1), hi)
            excess = max(0.0, cum - limit) - max(0.0, cum - days - limit)
        else:
            excess = max(0.0, days - limit)
    hourly = _hourly(ctx, emp_id, lo, hi)
    free = int(lv.get("hourlyFree") or 0)
    charged = max(0, hourly - free) if lv.get("hourlyEnabled", True) else 0
    hourly_days, left = 0, 0
    if charged and lv.get("hourlyMode", "days") == "days":
        per = max(1, int(lv.get("hourlyPerDay") or 3))
        before = 0
        for m in range(1, lo.month):
            a, b = _bounds(f"{lo.year}-{m:02d}")
            before += max(0, _hourly(ctx, emp_id, a, b) - free)
        hourly_days = (before + charged) // per - before // per
        left = (before + charged) % per
    return {"month": month, "days": days, "limit": limit if lv.get("limitEnabled") else None, "excess": excess,
            "hourly": hourly, "hourlyCharged": charged, "hourlyDays": hourly_days, "hourlyLeft": left}


@rpc("leave.usage", perm=("hr", "read"), unlocked=True)
def leave_usage(ctx: Ctx, month: str, q: str = "", only: bool = False) -> dict:
    """Per employee: leave and hourly leave of ``month`` and what it takes from next month's salary."""
    from .payroll import _month_bounds, compute_employee
    _month_bounds(month)
    rules = get_rules(ctx)
    pay = next_month(month)
    out = []
    emps = ctx.db.q("SELECT * FROM employees WHERE deleted_at IS NULL AND status='active' AND (full_name LIKE ? OR emp_no LIKE ?) "
                    "ORDER BY full_name", (f"%{q}%", f"%{q}%"))
    for e in emps:
        u = usage(ctx, e["id"], month, rules)
        amount = 0.0
        if u["excess"] or u["hourlyCharged"]:
            for ln in compute_employee(ctx, e, pay, rules):
                amount += sum(d["amount"] for d in ln["detail"] if d.get("code") in ("leave_excess", "hourly_leave"))
        if only and not (u["excess"] or u["hourlyCharged"]):
            continue
        out.append({"id": e["id"], "full_name": e["full_name"], "emp_no": e["emp_no"], "department": e["department"], **u,
                    "deduction": amount})
    return {"month": month, "payMonth": pay, "rows": out, "rules": rules["leave"]}
