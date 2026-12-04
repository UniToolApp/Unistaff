"""Editable rules: salary scale, allowances, deductions, leave, promotion and alert settings.

The defaults follow the common Iraqi civil-service practice and are only a starting point:
the administrator reviews and edits them in Settings → Rules.
"""
from __future__ import annotations

import copy
from datetime import date

from ..rpc.server import Ctx, ServiceError, rpc
from .audit import audit

# grade -> (stage-1 salary, yearly increment) — salary scale (editable)
_SCALE = {1: (910000, 20000), 2: (723000, 17000), 3: (600000, 10000), 4: (509000, 8000), 5: (429000, 6000),
          6: (362000, 6000), 7: (296000, 6000), 8: (260000, 3000), 9: (210000, 3000), 10: (170000, 3000)}

DEFAULTS: dict = {
    "salaryScale": {str(g): [base + inc * s for s in range(11)] for g, (base, inc) in _SCALE.items()},
    "payroll": {
        "certificatePct": {"primary": 0, "intermediate": 0, "secondary": 25, "diploma": 35, "bachelor": 45,
                           "higher_diploma": 55, "master": 75, "phd": 100},
        "maritalAllowance": 50000,
        "childAllowance": 10000,
        "maxChildren": 4,
        "retirementPct": 10,
        "taxPct": 0,
        "eveningPct": 50,           # evening salary as % of nominal when no amount is set (bachelor only)
        "eveningAllowances": False,  # do allowances also apply to the evening line?
        "eveningRetirement": False,  # retirement deduction on the evening line?
        "workMinutesPerDay": 420,
        "deductApprovedAbsence": True,
        "deductLate": True,
        "dayBase": 30,
    },
    "leave": {
        "ordinaryPerYear": 36,
        "ordinaryMaxBalance": 180,
        "sickPerYear": 30,
        "specialPerYear": 10,
        "unpaidDeducts": True,
        "countFridays": True,
    },
    "career": {
        "bonusYears": 1,
        "promotionYears": {"10": 4, "9": 4, "8": 4, "7": 4, "6": 4, "5": 4, "4": 5, "3": 5, "2": 5, "1": 5},
        "thanksMonths": 1,
        "maxStage": 11,
        "retirementAge": 63,
    },
    "alerts": {"promotionDays": 30, "contractDays": 30, "assignmentDays": 30, "retirementDays": 180},
    "adminYear": {"startMonth": 1, "year": date.today().year},
    "org": {"name": "", "department": "", "parent": ""},
}


def _merge(base: dict, over: dict) -> dict:
    out = copy.deepcopy(base)
    for k, v in (over or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out


def get_rules(ctx: Ctx) -> dict:
    return _merge(DEFAULTS, ctx.db.get_meta("rules", {}))


def scale_salary(rules: dict, grade: int | None, stage: int | None) -> float | None:
    try:
        row = rules["salaryScale"][str(int(grade))]
        return float(row[max(0, min(len(row) - 1, int(stage) - 1))])
    except (KeyError, TypeError, ValueError):
        return None


@rpc("rules.get", unlocked=True)
def rules_get(ctx: Ctx) -> dict:
    return get_rules(ctx)


@rpc("rules.defaults", unlocked=True)
def rules_defaults(ctx: Ctx) -> dict:
    return copy.deepcopy(DEFAULTS)


@rpc("rules.save", perm=("admin", "write"))
def rules_save(ctx: Ctx, rules: dict) -> dict:
    if not isinstance(rules, dict):
        raise ServiceError("invalid", "Rules must be an object")
    for g, row in (rules.get("salaryScale") or {}).items():
        if not isinstance(row, list) or not all(isinstance(x, (int, float)) and x >= 0 for x in row):
            raise ServiceError("invalid", f"Salary scale for grade {g} is invalid", {"field": f"salaryScale.{g}"})
    before = get_rules(ctx)
    ctx.db.set_meta("rules", _merge(ctx.db.get_meta("rules", {}), rules))
    after = get_rules(ctx)
    audit(ctx, "update", "rules", None, "rules", before, after)
    return after


@rpc("rules.reset", perm=("admin", "write"))
def rules_reset(ctx: Ctx, section: str | None = None) -> dict:
    cur = ctx.db.get_meta("rules", {})
    before = get_rules(ctx)
    if section:
        cur.pop(section, None)
    else:
        cur = {}
    ctx.db.set_meta("rules", cur)
    audit(ctx, "reset", "rules", None, section or "all", before, None)
    return get_rules(ctx)
