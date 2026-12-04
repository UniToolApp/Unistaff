"""Importing this package registers every RPC method."""
from . import (  # noqa: F401
    app, audit, auth, backup, career, demo, employees, files, fingerprint, lock, jobs, leave, lists, payroll, records, reports, rules, scan, templates, updates,
)
from ..rpc.server import Ctx, rpc
from ..schema import schema_json


@rpc("meta.schema", public=True, unlocked=True)
def meta_schema(ctx: Ctx) -> dict:
    out = schema_json()
    try:
        from .rules import get_rules
        any_degree = bool(get_rules(ctx)["payroll"].get("eveningAnyDegree"))
    except Exception:  # noqa: BLE001 - schema must load even without a database
        any_degree = False
    if any_degree:
        for f in out["employees"]["fields"]:
            if f["key"] == "shift":
                f.pop("showIf", None)
    return out
