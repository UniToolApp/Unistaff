"""Importing this package registers every RPC method."""
from . import (  # noqa: F401
    app, audit, auth, backup, career, demo, employees, files, jobs, leave, payroll, records, reports, rules, templates, updates,
)
from ..rpc.server import Ctx, rpc
from ..schema import schema_json


@rpc("meta.schema", public=True, unlocked=True)
def meta_schema(ctx: Ctx) -> dict:
    return schema_json()
