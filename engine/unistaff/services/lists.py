"""Saved choices typed once and offered again: job titles, specializations, universities, departments and paper names.

A list is every value already used in the records, plus values added by hand in Settings → Lists,
minus the ones removed there.  So a value typed in a form is offered for the next employee as soon
as the record is saved.
"""
from __future__ import annotations

from ..rpc.server import Ctx, ServiceError, rpc
from .audit import audit

# list key -> (table, column) the list was first seeded from
LISTS: dict[str, tuple[str, str]] = {
    "job_title": ("employees", "job_title"), "specialization": ("employees", "specialization"),
    "university": ("employees", "university"), "department": ("employees", "department"),
    "division": ("employees", "division"), "unit": ("employees", "unit"),
    "paper_type": ("personal_docs", "paper_type"),
}
META = "lists"


def _norm(v) -> str:
    return " ".join(str(v or "").split())


def _state(ctx: Ctx) -> dict:
    st = ctx.db.get_meta(META) or {}
    st.setdefault("added", {})
    st.setdefault("removed", {})
    return st


def _used(ctx: Ctx, key: str) -> list[str]:
    table, col = LISTS[key]
    rows = ctx.db.q(f"SELECT DISTINCT {col} v FROM {table} WHERE deleted_at IS NULL AND {col} IS NOT NULL AND {col}<>''")
    vals = [r["v"] for r in rows]
    if key == "paper_type":
        from ..schema import PAPER_TYPES
        vals = [v for v in vals if v not in PAPER_TYPES]
    return vals


def _values(ctx: Ctx, st: dict, key: str) -> list[str]:
    """Values in use plus values added by hand, without the ones removed from the list."""
    removed = set(st["removed"].get(key, []))
    vals = dict.fromkeys(_norm(v) for v in _used(ctx, key) + st["added"].get(key, []))
    return sorted((v for v in vals if v and v not in removed), key=lambda x: x.casefold())


def remember(ctx: Ctx, values: dict) -> None:
    """A value saved in a record is offered again, even if it was once removed from the list."""
    st, changed = None, False
    for key, v in values.items():
        v = _norm(v)
        if key not in LISTS or not v:
            continue
        st = st or _state(ctx)
        if v in st["removed"].get(key, []):
            st["removed"][key].remove(v)
            changed = True
    if changed:
        ctx.db.set_meta(META, st)


@rpc("lists.get", unlocked=True)
def lists_get(ctx: Ctx) -> dict[str, list[str]]:
    st = _state(ctx)
    return {k: _values(ctx, st, k) for k in LISTS}


@rpc("lists.add", perm=("hr", "write"))
def lists_add(ctx: Ctx, key: str, value: str) -> dict:
    if key not in LISTS:
        raise ServiceError("invalid", "Unknown list", {"field": "key"})
    v = _norm(value)
    if not v:
        raise ServiceError("required", "Value is required", {"field": "value"})
    st = _state(ctx)
    st["added"].setdefault(key, [])
    if v not in st["added"][key]:
        st["added"][key].append(v)
    if v in st["removed"].get(key, []):
        st["removed"][key].remove(v)
    ctx.db.set_meta(META, st)
    audit(ctx, "create", "lists", None, f"{key}: {v}")
    return lists_get(ctx)


@rpc("lists.remove", perm=("hr", "write"))
def lists_remove(ctx: Ctx, key: str, value: str) -> dict:
    if key not in LISTS:
        raise ServiceError("invalid", "Unknown list", {"field": "key"})
    st = _state(ctx)
    if value in st["added"].get(key, []):
        st["added"][key].remove(value)
    st["removed"].setdefault(key, [])
    if value not in st["removed"][key]:
        st["removed"][key].append(value)
    ctx.db.set_meta(META, st)
    audit(ctx, "delete", "lists", None, f"{key}: {value}")
    return lists_get(ctx)


@rpc("lists.rename", perm=("hr", "write"))
def lists_rename(ctx: Ctx, key: str, old: str, new: str, apply: bool = True) -> dict:
    """Rename a choice; with ``apply`` the records that use it are renamed too."""
    if key not in LISTS:
        raise ServiceError("invalid", "Unknown list", {"field": "key"})
    new = _norm(new)
    if not new:
        raise ServiceError("required", "Value is required", {"field": "value"})
    st = _state(ctx)
    st["added"][key] = list(dict.fromkeys([new if x == old else x for x in st["added"].get(key, [])] + [new]))
    st["removed"].setdefault(key, [])
    if old not in st["removed"][key]:
        st["removed"][key].append(old)
    if new in st["removed"][key]:
        st["removed"][key].remove(new)
    ctx.db.set_meta(META, st)
    if apply:
        table, col = LISTS[key]
        ctx.db.ex(f"UPDATE {table} SET {col}=? WHERE {col}=?", (new, old))
    audit(ctx, "update", "lists", None, f"{key}: {old} → {new}")
    return lists_get(ctx)
