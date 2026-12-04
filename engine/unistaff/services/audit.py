"""Audit log: every create, change, delete, restore, sign-in, export and backup is recorded."""
from __future__ import annotations

import json
from typing import Any

from ..db import now
from ..rpc.server import Ctx, rpc


def audit(ctx: Ctx, action: str, entity: str | None = None, entity_id: int | None = None, summary: str = "",
          before: Any = None, after: Any = None) -> None:
    ctx.db.ex(
        "INSERT INTO audit(ts,username,action,entity,entity_id,summary,before,after) VALUES(?,?,?,?,?,?,?,?)",
        (now(), ctx.username, action, entity, entity_id, summary,
         json.dumps(before, ensure_ascii=False, default=str) if before is not None else None,
         json.dumps(after, ensure_ascii=False, default=str) if after is not None else None),
    )


@rpc("audit.list", perm=("admin", "read"), unlocked=True)
def audit_list(ctx: Ctx, q: str = "", action: str = "", entity: str = "", username: str = "",
               date_from: str = "", date_to: str = "", limit: int = 200, offset: int = 0) -> dict:
    where, args = ["1=1"], []
    if q:
        where.append("(summary LIKE ? OR entity LIKE ? OR username LIKE ?)")
        args += [f"%{q}%"] * 3
    for col, v in (("action", action), ("entity", entity), ("username", username)):
        if v:
            where.append(f"{col}=?")
            args.append(v)
    if date_from:
        where.append("ts>=?")
        args.append(date_from)
    if date_to:
        where.append("ts<=?")
        args.append(date_to + "T23:59:59")
    w = " AND ".join(where)
    total = ctx.db.val(f"SELECT COUNT(*) FROM audit WHERE {w}", args)
    rows = ctx.db.q(f"SELECT * FROM audit WHERE {w} ORDER BY id DESC LIMIT ? OFFSET ?", args + [limit, offset])
    for r in rows:
        for k in ("before", "after"):
            r[k] = json.loads(r[k]) if r[k] else None
    return {"total": total, "rows": rows}
