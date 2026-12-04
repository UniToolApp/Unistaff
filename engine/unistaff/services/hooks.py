"""Business rules that run around ``records.save`` for specific kinds."""
from __future__ import annotations

from ..db import now
from ..rpc.server import Ctx, ServiceError
from .records import leave_days, parse_date
from .rules import get_rules, rule_on, scale_salary


def before_save(ctx: Ctx, kind: str, data: dict, old: dict | None, force: bool, warnings: list[dict]) -> None:
    fn = globals().get(f"_before_{kind}")
    if fn:
        fn(ctx, data, old, force, warnings)


def after_save(ctx: Ctx, kind: str, new: dict, old: dict | None, apply: bool) -> None:
    if kind in ("employees", "personal_docs"):
        from .lists import remember
        remember(ctx, new)
    fn = globals().get(f"_after_{kind}")
    if fn:
        fn(ctx, new, old, apply)


# ------------------------------------------------------------------ employees
def _before_employees(ctx, data, old, force, warnings):
    rules = get_rules(ctx)
    if data.get("degree") != "bachelor" and not rules["payroll"].get("eveningAnyDegree"):
        data["shift"] = "morning"
    if data.get("shift") not in ("evening", "both"):
        data["evening_salary"] = None
    if data.get("grade") is not None and not 1 <= int(data["grade"]) <= 10:
        raise ServiceError("invalid", "Grade must be 1–10", {"field": "grade"})
    if data.get("stage") is not None and not 1 <= int(data["stage"]) <= 11:
        raise ServiceError("invalid", "Stage must be 1–11", {"field": "stage"})
    if data.get("nominal_salary") is None and rule_on(rules, "salaryScale"):
        data["nominal_salary"] = scale_salary(rules, data.get("grade"), data.get("stage"))
    if data.get("emp_no"):
        dup = ctx.db.one("SELECT id, full_name FROM employees WHERE emp_no=? AND id<>? AND deleted_at IS NULL",
                         (data["emp_no"], (old or {}).get("id") or 0))
        if dup:
            raise ServiceError("duplicate", "Employee number already used", {"field": "emp_no", "other": dup})
    if not force and not old:
        dup = ctx.db.one("SELECT id, full_name FROM employees WHERE full_name=? AND deleted_at IS NULL", (data["full_name"],))
        if dup:
            raise ServiceError("confirm_duplicate", "An employee with the same name exists", {"field": "full_name", "other": dup})


def _after_employees(ctx, new, old, apply):
    for f in ("nominal_salary", "evening_salary", "grade", "stage", "shift"):
        if (old or {}).get(f) != new.get(f) and (old or new.get(f) is not None):
            ctx.db.ex("INSERT INTO salary_log(ts,employee_id,field,old_value,new_value,reason,username) VALUES(?,?,?,?,?,?,?)",
                      (now(), new["id"], f, None if not old else old.get(f), new.get(f), "edit" if old else "create", ctx.username))


# ------------------------------------------------------------------ leaves
def _before_leaves(ctx, data, old, force, warnings):
    if data["leave_type"] == "hourly":
        # an hourly leave is part of one day: it never counts as days of leave
        data["end_date"] = data["start_date"]
        data["days"] = 0
    else:
        if not data.get("end_date"):
            raise ServiceError("required", "end_date is required", {"field": "end_date"})
        data["hours"] = data["from_time"] = data["to_time"] = None
        data["days"] = leave_days(data.get("start_date"), data.get("end_date"))
    emp = ctx.db.one("SELECT degree, shift FROM employees WHERE id=?", (data["employee_id"],))
    if emp and emp["shift"] != "both":
        data["shift"] = "both"
    if data.get("status") == "rejected" or data["leave_type"] == "hourly":
        return
    ov = ctx.db.one(
        "SELECT id, start_date, end_date FROM leaves WHERE employee_id=? AND id<>? AND deleted_at IS NULL AND status<>'rejected' "
        "AND start_date<=? AND end_date>=?",
        (data["employee_id"], (old or {}).get("id") or 0, data["end_date"], data["start_date"]))
    if ov:
        raise ServiceError("overlap", "Overlaps another leave", {"field": "start_date", "other": ov})
    if data["leave_type"] in ("ordinary", "sick", "special"):
        from .leave import balance_for
        year = parse_date(data["start_date"]).year
        b = balance_for(ctx, data["employee_id"], year, exclude_id=(old or {}).get("id"))
        left = b[data["leave_type"]]["remaining"]
        if data["days"] > left:
            info = {"field": "end_date", "remaining": left, "days": data["days"], "type": data["leave_type"]}
            if not force:
                raise ServiceError("over_balance", "Exceeds the leave balance", info)
            warnings.append({"code": "over_balance", **info})


# ------------------------------------------------------------------ documents
def _before_documents(ctx, data, old, force, warnings):
    year = (data.get("doc_date") or "")[:4]
    dup = ctx.db.one("SELECT id, subject FROM documents WHERE doc_no=? AND direction=? AND substr(doc_date,1,4)=? AND id<>? "
                     "AND deleted_at IS NULL", (data["doc_no"], data["direction"], year, (old or {}).get("id") or 0))
    if dup and not force:
        raise ServiceError("confirm_duplicate", "A document with this number exists this year", {"field": "doc_no", "other": dup})
    if data.get("related_doc_id") and old and data["related_doc_id"] == old["id"]:
        raise ServiceError("invalid", "A document cannot link to itself", {"field": "related_doc_id"})


# ------------------------------------------------------------------ promotions
def _before_promotions(ctx, data, old, force, warnings):
    emp = ctx.db.one("SELECT grade, stage, nominal_salary FROM employees WHERE id=?", (data["employee_id"],))
    rules = get_rules(ctx)
    if emp and not old:
        data["from_grade"] = data.get("from_grade") or emp["grade"]
        data["from_stage"] = data.get("from_stage") or emp["stage"]
        data["old_salary"] = data.get("old_salary") or emp["nominal_salary"]
        if data["kind"] == "bonus":
            data["to_grade"] = data.get("to_grade") or emp["grade"]
            data["to_stage"] = data.get("to_stage") or min((emp["stage"] or 1) + 1, rules["career"]["maxStage"])
        else:
            data["to_grade"] = data.get("to_grade") or max((emp["grade"] or 10) - 1, 1)
            data["to_stage"] = data.get("to_stage") or 1
    if data.get("new_salary") is None and rule_on(rules, "salaryScale"):
        data["new_salary"] = scale_salary(rules, data.get("to_grade"), data.get("to_stage"))


def _after_promotions(ctx, new, old, apply):
    if old or not apply:
        return
    emp = ctx.db.one("SELECT * FROM employees WHERE id=?", (new["employee_id"],))
    if not emp:
        return
    datecol = "last_bonus_date" if new["kind"] == "bonus" else "last_promotion_date"
    sets = {datecol: new["date"]}
    if new.get("to_grade"):
        sets["grade"] = new["to_grade"]
    if new.get("to_stage"):
        sets["stage"] = new["to_stage"]
    if new.get("new_salary"):
        sets["nominal_salary"] = new["new_salary"]
    if new["kind"] == "promotion":
        sets["last_bonus_date"] = new["date"]
    ctx.db.ex(f"UPDATE employees SET {', '.join(k + '=?' for k in sets)}, updated_at=? WHERE id=?",
              list(sets.values()) + [now(), emp["id"]])
    for f in ("grade", "stage", "nominal_salary"):
        if f in sets and sets[f] != emp[f]:
            ctx.db.ex("INSERT INTO salary_log(ts,employee_id,field,old_value,new_value,reason,username) VALUES(?,?,?,?,?,?,?)",
                      (now(), emp["id"], f, emp[f], sets[f], new["kind"], ctx.username))


# ------------------------------------------------------------------ transfers / retirements / contracts
def _after_transfers(ctx, new, old, apply):
    if old or not apply:
        return
    status = "transferred" if new["kind"] == "transfer" else "seconded"
    ctx.db.ex("UPDATE employees SET status=?, updated_at=? WHERE id=?", (status, now(), new["employee_id"]))


def _after_retirements(ctx, new, old, apply):
    ctx.db.ex("UPDATE employees SET retirement_date=?, updated_at=? WHERE id=?", (new["retirement_date"], now(), new["employee_id"]))
    if new["file_status"] == "completed" and apply:
        ctx.db.ex("UPDATE employees SET status='retired' WHERE id=?", (new["employee_id"],))


def _after_contracts(ctx, new, old, apply):
    last = ctx.db.val("SELECT MAX(end_date) FROM contracts WHERE employee_id=? AND deleted_at IS NULL", (new["employee_id"],))
    ctx.db.ex("UPDATE employees SET contract_end=? WHERE id=?", (last, new["employee_id"]))


# ------------------------------------------------------------------ advances
def _before_advances(ctx, data, old, force, warnings):
    """Repaid from the salary over ``months`` months, or by a fixed ``installment``; one gives the other."""
    import math
    amount = data["amount"]
    if amount <= 0:
        raise ServiceError("invalid", "The amount must be more than zero", {"field": "amount"})
    months, inst = data.get("months"), data.get("installment")
    if months is not None and months < 1:
        raise ServiceError("invalid", "Months must be at least 1", {"field": "months"})
    if old and inst and months and old.get("months") != months and old.get("installment") == inst:
        inst = None  # the months were changed: work the installment out again
    if months and not inst:
        inst = math.ceil(amount / months)
    if not inst:
        raise ServiceError("required", "Give the months or the installment", {"field": "months"})
    if inst <= 0 or inst > amount:
        raise ServiceError("invalid", "Installment must be between 0 and the amount", {"field": "installment"})
    data["installment"] = inst
    data["months"] = math.ceil(amount / inst - 1e-9)
    if not data.get("start_month"):
        data["start_month"] = data["date"][:7]
    if (data.get("fine_type") or "none") == "none":
        data["fine_type"], data["fine_value"] = "none", None
    elif not data.get("fine_value"):
        raise ServiceError("required", "Fine value is required", {"field": "fine_value"})
    elif data["fine_type"] == "percent" and data["fine_value"] > 100:
        raise ServiceError("invalid", "A percentage is at most 100", {"field": "fine_value"})


def _before_advance_payments(ctx, data, old, force, warnings):
    adv = ctx.db.one("SELECT * FROM advances WHERE id=? AND deleted_at IS NULL", (data["advance_id"],))
    if not adv:
        raise ServiceError("invalid", "Advance not found", {"field": "advance_id"})
    data["employee_id"] = adv["employee_id"]
    paid = ctx.db.val("SELECT COALESCE(SUM(amount),0) FROM advance_payments WHERE advance_id=? AND id<>? AND deleted_at IS NULL",
                      (adv["id"], (old or {}).get("id") or 0))
    if data["amount"] > adv["amount"] - paid + 0.001:
        raise ServiceError("over_balance", "More than the remaining amount", {"field": "amount", "remaining": adv["amount"] - paid})
