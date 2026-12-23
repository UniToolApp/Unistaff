"""Optional PIN lock (off by default).  When a PIN is set the engine starts locked and refuses every
call except the public ones and ``lock.*`` until the right PIN is entered."""
from __future__ import annotations

import time

from ..rpc.server import Ctx, ServiceError, rpc
from .audit import audit
from .auth import check_password, hash_password

_fails = {"n": 0, "until": 0.0}


def pin_enabled(ctx: Ctx) -> bool:
    return bool((ctx.db.get_meta("lock", {}) or {}).get("pin"))


def idle_minutes(ctx: Ctx) -> int:
    return int((ctx.db.get_meta("lock", {}) or {}).get("idleMinutes", 10))


def _check_pin(pin) -> str:
    pin = str(pin or "").strip()
    if not pin.isdigit() or not 4 <= len(pin) <= 8:
        raise ServiceError("invalid_pin", "The PIN must be 4 to 8 digits", {"field": "pin"})
    return pin


def _verify(ctx: Ctx, pin) -> bool:
    now = time.time()
    if now < _fails["until"]:
        raise ServiceError("pin_wait", "Too many wrong attempts; wait a moment", {"seconds": int(_fails["until"] - now) + 1})
    ok = check_password(str(pin or ""), (ctx.db.get_meta("lock", {}) or {}).get("pin", ""))
    if ok:
        _fails.update(n=0, until=0.0)
    else:
        _fails["n"] += 1
        if _fails["n"] >= 5:
            _fails["until"] = now + 30 * (2 ** min(_fails["n"] - 5, 4))
    return ok


@rpc("lock.status", public=True, unlocked=True)
def status(ctx: Ctx) -> dict:
    return {"enabled": pin_enabled(ctx), "locked": ctx.pin_locked, "idleMinutes": idle_minutes(ctx),
            "wait": max(0, int(_fails["until"] - time.time()))}


@rpc("lock.unlock", public=True, unlocked=True)
def unlock(ctx: Ctx, pin: str) -> dict:
    if not pin_enabled(ctx):
        ctx.pin_locked = False
        return status(ctx)
    if not _verify(ctx, pin):
        left = max(0, 5 - _fails["n"])
        raise ServiceError("wrong_pin", "Wrong PIN", {"left": left, "wait": max(0, int(_fails["until"] - time.time()))})
    ctx.pin_locked = False
    return status(ctx)


@rpc("lock.lock", public=True, unlocked=True)
def lock(ctx: Ctx) -> dict:
    if pin_enabled(ctx):
        ctx.pin_locked = True
    return status(ctx)


@rpc("lock.set", perm=("admin", "write"), unlocked=True)
def set_pin(ctx: Ctx, pin: str, current: str | None = None, idleMinutes: int | None = None) -> dict:
    if pin_enabled(ctx) and not _verify(ctx, current):
        raise ServiceError("wrong_pin", "The current PIN is wrong", {"field": "current"})
    meta = ctx.db.get_meta("lock", {}) or {}
    meta["pin"] = hash_password(_check_pin(pin))
    if idleMinutes is not None:
        meta["idleMinutes"] = max(0, int(idleMinutes))
    ctx.db.set_meta("lock", meta)
    audit(ctx, "pin_set", None, None, "lock")
    return status(ctx)


@rpc("lock.settings", perm=("admin", "write"), unlocked=True)
def settings(ctx: Ctx, idleMinutes: int) -> dict:
    meta = ctx.db.get_meta("lock", {}) or {}
    meta["idleMinutes"] = max(0, int(idleMinutes))
    ctx.db.set_meta("lock", meta)
    return status(ctx)


@rpc("lock.clear", perm=("admin", "write"), unlocked=True)
def clear(ctx: Ctx, current: str) -> dict:
    if pin_enabled(ctx) and not _verify(ctx, current):
        raise ServiceError("wrong_pin", "The current PIN is wrong", {"field": "current"})
    meta = ctx.db.get_meta("lock", {}) or {}
    meta.pop("pin", None)
    ctx.db.set_meta("lock", meta)
    ctx.pin_locked = False
    audit(ctx, "pin_clear", None, None, "lock")
    return status(ctx)
