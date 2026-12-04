"""Career tracking: service length, next yearly bonus (علاوة), next promotion (ترفيع), retirement age."""
from __future__ import annotations

from datetime import date

from ..rpc.server import Ctx, rpc
from .records import parse_date
from .rules import get_rules


def add_months(d: date, months: int) -> date:
    m = d.month - 1 + months
    y = d.year + m // 12
    m = m % 12 + 1
    import calendar
    return date(y, m, min(d.day, calendar.monthrange(y, m)[1]))


def service_length(start: date | None, until: date | None = None) -> dict | None:
    if not start:
        return None
    until = until or date.today()
    if until < start:
        return {"years": 0, "months": 0, "days": 0, "total_days": 0}
    y = until.year - start.year
    m = until.month - start.month
    d = until.day - start.day
    if d < 0:
        m -= 1
        prev = add_months(until.replace(day=1), -1)
        import calendar
        d += calendar.monthrange(prev.year, prev.month)[1]
    if m < 0:
        y -= 1
        m += 12
    return {"years": y, "months": m, "days": d, "total_days": (until - start).days}


def _thanks_months(ctx: Ctx, emp_id: int, since: date | None, per: int) -> int:
    rows = ctx.db.q("SELECT kind, date, seniority_months FROM recognition WHERE employee_id=? AND deleted_at IS NULL "
                    "AND kind IN ('thanks','appreciation','praise') AND date>=?", (emp_id, (since or date(1900, 1, 1)).isoformat()))
    return sum(int(r["seniority_months"] or per) for r in rows)


def status_of(d: date | None, alert_days: int, today: date) -> str:
    if not d:
        return "none"
    if d <= today:
        return "due"
    if (d - today).days <= alert_days:
        return "soon"
    return "later"


def career_for(ctx: Ctx, emp: dict, rules: dict | None = None, today: date | None = None) -> dict:
    rules = rules or get_rules(ctx)
    c = rules["career"]
    today = today or date.today()
    start = parse_date(emp.get("start_date")) or parse_date(emp.get("hire_date"))
    out: dict = {"service": service_length(start, today)}
    alert = int(rules["alerts"]["promotionDays"])
    # bonuses and promotions only follow employees with a grade (the grade is optional)
    perm = emp.get("employment_type") in (None, "permanent") and emp.get("grade") is not None
    # bonus
    last_bonus = parse_date(emp.get("last_bonus_date")) or start
    if perm and last_bonus and (emp.get("stage") or 1) < c["maxStage"]:
        tm = _thanks_months(ctx, emp["id"], last_bonus, c["thanksMonths"])
        nb = add_months(last_bonus, int(c["bonusYears"] * 12) - tm)
        out["nextBonus"] = nb.isoformat()
        out["bonusStatus"] = status_of(nb, alert, today)
        out["bonusThanks"] = tm
    else:
        out["nextBonus"], out["bonusStatus"] = None, "none"
    # promotion
    last_promo = parse_date(emp.get("last_promotion_date")) or start
    grade = emp.get("grade") or 10
    if perm and last_promo and grade > 1:
        yrs = c["promotionYears"].get(str(grade), 4)
        tm = _thanks_months(ctx, emp["id"], last_promo, c["thanksMonths"])
        np = add_months(last_promo, int(yrs * 12) - tm)
        out["nextPromotion"] = np.isoformat()
        out["promotionStatus"] = status_of(np, alert, today)
        out["promotionThanks"] = tm
    else:
        out["nextPromotion"], out["promotionStatus"] = None, "none"
    birth = parse_date(emp.get("birth_date"))
    ret = parse_date(emp.get("retirement_date")) or (add_months(birth, int(c["retirementAge"]) * 12) if birth else None)
    out["retirement"] = ret.isoformat() if ret else None
    out["retirementStatus"] = status_of(ret, int(rules["alerts"]["retirementDays"]), today) if ret else "none"
    out["age"] = service_length(birth, today)["years"] if birth else None
    return out


@rpc("career.due", perm=("hr", "read"), unlocked=True)
def due(ctx: Ctx, within_days: int | None = None, q: str = "") -> list[dict]:
    rules = get_rules(ctx)
    within = within_days if within_days is not None else int(rules["alerts"]["promotionDays"])
    today = date.today()
    out = []
    for e in ctx.db.q("SELECT * FROM employees WHERE deleted_at IS NULL AND status='active' AND (full_name LIKE ? OR emp_no LIKE ?)",
                      (f"%{q}%", f"%{q}%")):
        c = career_for(ctx, e, rules, today)
        for kind, d, st in (("bonus", c["nextBonus"], c["bonusStatus"]), ("promotion", c["nextPromotion"], c["promotionStatus"])):
            if d and (parse_date(d) - today).days <= within:
                out.append({"employee_id": e["id"], "employee_name": e["full_name"], "employee_no": e["emp_no"], "kind": kind,
                            "date": d, "status": st, "grade": e["grade"], "stage": e["stage"], "job_title": e["job_title"]})
    out.sort(key=lambda r: r["date"])
    return out


@rpc("career.of", perm=("hr", "read"), unlocked=True)
def career_of(ctx: Ctx, employee_id: int) -> dict:
    e = ctx.db.one("SELECT * FROM employees WHERE id=?", (employee_id,))
    return career_for(ctx, e) if e else {}
