"""Editable rules: salary scale, allowances, deductions, leave, promotion and alert settings.

The defaults follow the common Iraqi civil-service practice and are only a starting point:
the administrator reviews and edits them in Settings → Rules.
"""
from __future__ import annotations

import copy
import math
import re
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
        "workHoursPerDay": 7,
        "eveningAnyDegree": False,   # allow the evening shift for every degree, not only bachelor's
        # built-in rules that can be switched off
        "enabled": {"salaryScale": True, "certificate": True, "marital": True, "children": True,
                    "retirement": True, "tax": True, "absence": True, "late": True, "unpaidLeave": True},
        # extra rules the administrator adds: {id, name, type: allowance|deduction, mode: fixed|pct,
        #   value, degrees: [] (all), shift: morning|evening|both, enabled}
        "customRules": [],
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
        # leave limit: days beyond it are deducted from the NEXT month's salary
        "limitEnabled": False,
        "limitPeriod": "month",       # month | year
        "limitDays": 3,               # allowed days in the period
        "limitTypes": ["ordinary"],   # leave types counted against the limit
        "excessMode": "daily",        # daily: one day's salary per extra day | fixed: excessAmount per extra day
        "excessAmount": 0,
        # hourly leave (زمنية), also deducted from the next month's salary
        "hourlyEnabled": True,        # deduct hourly leave at all
        "hourlyMode": "days",         # days: every hourlyPerDay hourly leaves = one day's absence | amount: hourlyAmount each
        "hourlyPerDay": 3,
        "hourlyAmount": 0,
        "hourlyFree": 0,              # hourly leaves a month that are not deducted
    },
    "career": {
        "bonusYears": 1,
        "promotionYears": {"10": 4, "9": 4, "8": 4, "7": 4, "6": 4, "5": 4, "4": 5, "3": 5, "2": 5, "1": 5},
        "thanksMonths": 1,
        "maxStage": 11,
        "retirementAge": 63,
    },
    "attendance": {
        "morningStart": "08:00",     # official start of the morning shift
        "eveningStart": "14:30",     # official start of the evening shift
        "graceMinutes": 10,          # arriving within this many minutes is on time
        "absentAfterMinutes": 120,   # arriving later than this counts as a day's absence
        "weekend": [4, 5],           # Python weekday numbers: 4 = Friday, 5 = Saturday
        "noPunchIsAbsent": True,     # a work day with no punch is an absence
    },
    "alerts": {"promotionDays": 30, "contractDays": 30, "assignmentDays": 30, "retirementDays": 180, "payrollDay": 25, "paperDays": 30},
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
    stored = ctx.db.get_meta("rules", {})
    pr = (stored or {}).get("payroll") or {}
    if "workMinutesPerDay" in pr and "workHoursPerDay" not in pr:  # older data stored minutes
        pr["workHoursPerDay"] = round(float(pr.get("workMinutesPerDay") or 420) / 60, 2)
    out = _merge(DEFAULTS, stored)
    out["payroll"].pop("workMinutesPerDay", None)
    return out


def rule_on(rules: dict, key: str) -> bool:
    return bool((rules.get("payroll", {}).get("enabled") or {}).get(key, True))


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


def _check_types(base: dict, new: dict, path: str = "") -> None:
    """Every stored value keeps the type of its default: one empty number would stop the dashboard and the payroll."""
    for k, v in new.items():
        if k not in base:
            continue
        d, where = base[k], f"{path}{k}"
        if isinstance(d, dict):
            ok = isinstance(v, dict)
        elif isinstance(d, bool):
            ok = isinstance(v, bool) or v in (0, 1)
        elif isinstance(d, (int, float)):
            ok = isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and v >= 0
        elif isinstance(d, list):
            ok = isinstance(v, list)
        else:
            ok = isinstance(v, str)
        if ok and k in ("morningStart", "eveningStart"):
            ok = bool(re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", v))
        if not ok:
            raise ServiceError("invalid", f"{where} is invalid", {"field": where})
        if isinstance(d, dict):
            _check_types(d, v, where + ".")


@rpc("rules.save", perm=("admin", "write"))
def rules_save(ctx: Ctx, rules: dict) -> dict:
    if not isinstance(rules, dict):
        raise ServiceError("invalid", "Rules must be an object")
    for g, row in (rules.get("salaryScale") or {}).items():
        if not isinstance(row, list) or not all(isinstance(x, (int, float)) and x >= 0 for x in row):
            raise ServiceError("invalid", f"Salary scale for grade {g} is invalid", {"field": f"salaryScale.{g}"})
    for i, r in enumerate((rules.get("payroll") or {}).get("customRules") or []):
        if not isinstance(r, dict) or not str(r.get("name") or "").strip():
            raise ServiceError("invalid", "Each custom rule needs a name", {"field": f"customRules.{i}.name"})
        if r.get("type") not in ("allowance", "deduction") or r.get("mode") not in ("fixed", "pct"):
            raise ServiceError("invalid", "Custom rule type is invalid", {"field": f"customRules.{i}"})
        try:
            if float(r.get("value") or 0) < 0:
                raise ValueError
        except (TypeError, ValueError):
            raise ServiceError("invalid", "Custom rule value is invalid", {"field": f"customRules.{i}.value"}) from None
    _check_types(DEFAULTS, {k: v for k, v in rules.items() if k != "salaryScale"})
    lv = rules.get("leave") or {}
    if "limitPeriod" in lv and lv["limitPeriod"] not in ("month", "year"):
        raise ServiceError("invalid", "Unknown period", {"field": "leave.limitPeriod"})
    if "excessMode" in lv and lv["excessMode"] not in ("daily", "fixed"):
        raise ServiceError("invalid", "Unknown mode", {"field": "leave.excessMode"})
    if "hourlyMode" in lv and lv["hourlyMode"] not in ("days", "amount"):
        raise ServiceError("invalid", "Unknown mode", {"field": "leave.hourlyMode"})
    if "hourlyPerDay" in lv and not (isinstance(lv["hourlyPerDay"], (int, float)) and lv["hourlyPerDay"] >= 1):
        raise ServiceError("invalid", "At least one hourly leave per day", {"field": "leave.hourlyPerDay"})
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
