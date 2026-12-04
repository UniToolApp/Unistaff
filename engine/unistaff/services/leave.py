"""Leave balances: entitlement per year, carry-over of ordinary leave, used, pending and remaining days."""
from __future__ import annotations

from datetime import date

from ..db import now
from ..rpc.server import Ctx, ServiceError, rpc
from .audit import audit
from .records import parse_date
from .rules import get_rules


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
    ctx.db.ex("UPDATE leaves SET status=?, approved_by=COALESCE(NULLIF(?,''),approved_by), updated_at=? WHERE id=?",
              (status, approved_by or ctx.user.get("full_name", ""), now(), id))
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
    ctx.db.ex("UPDATE leaves SET resumed_date=?, updated_at=? WHERE id=?", (d, now(), id))
    audit(ctx, "update", "leaves", id, "resume", {"resumed_date": r["resumed_date"]}, {"resumed_date": d})
    return ctx.db.one("SELECT * FROM leaves WHERE id=?", (id,))
