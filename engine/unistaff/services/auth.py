"""Accounts and roles: system administrator, administrative affairs, accounts and read-only."""
from __future__ import annotations

import hashlib
import hmac
import os

from ..db import now
from ..rpc.server import ROLES, Ctx, ServiceError, rpc
from .audit import audit

ITER = 200_000


def hash_password(pw: str, salt: bytes | None = None) -> str:
    salt = salt or os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), salt, ITER)
    return f"pbkdf2${ITER}${salt.hex()}${dk.hex()}"


def check_password(pw: str, stored: str) -> bool:
    try:
        _, it, salt, dk = stored.split("$")
        got = hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), bytes.fromhex(salt), int(it))
        return hmac.compare_digest(got.hex(), dk)
    except ValueError:
        return False


def _public(u: dict) -> dict:
    return {k: u[k] for k in ("id", "username", "full_name", "role", "active", "created_at", "last_login")}


def ensure_bootstrap(ctx: Ctx) -> None:
    """Nothing to create up front; the local owner is made on first use (see ``local_owner``)."""
    return None


def local_owner(ctx: Ctx) -> dict:
    """UniStaff is used by one person on one computer: no sign-in, no password.

    The first call creates a single administrator account (with an unusable password) and every
    call runs as it. Changes are still written to the audit log under this account.
    """
    u = ctx.db.one("SELECT * FROM users WHERE role='admin' AND active=1 ORDER BY id LIMIT 1")
    if not u:
        uid = ctx.db.ex("INSERT INTO users(username,full_name,role,password_hash,active,created_at) VALUES(?,?,?,?,1,?)",
                        ("owner", "مدير القسم", "admin", "!" + os.urandom(16).hex(), now()))
        u = ctx.db.one("SELECT * FROM users WHERE id=?", (uid,))
    ctx.user = u
    return u


def _validate_pw(pw: str) -> None:
    if len(pw or "") < 4:
        raise ServiceError("weak_password", "Password must be at least 4 characters")


@rpc("auth.status", public=True, unlocked=True)
def status(ctx: Ctx) -> dict:
    if not ctx.user:
        local_owner(ctx)
    from .lock import idle_minutes, pin_enabled
    return {"needsSetup": False, "user": _public(ctx.user) if ctx.user else None, "locked": ctx.pin_locked, "pin": pin_enabled(ctx),
            "idleMinutes": idle_minutes(ctx),
            "permissions": {g: ROLES.get(ctx.user["role"], {}).get(g) for g in ("hr", "finance", "admin")} if ctx.user else {}}


@rpc("auth.setup", public=True)
def setup(ctx: Ctx, username: str, password: str, full_name: str = "") -> dict:
    if ctx.db.val("SELECT COUNT(*) FROM users"):
        raise ServiceError("already_setup", "An administrator already exists")
    username = (username or "").strip()
    if not username:
        raise ServiceError("required", "Username is required", {"field": "username"})
    _validate_pw(password)
    ctx.db.ex("INSERT INTO users(username,full_name,role,password_hash,active,created_at) VALUES(?,?,?,?,1,?)",
              (username, full_name or username, "admin", hash_password(password), now()))
    return login(ctx, username, password)


@rpc("auth.login", public=True)
def login(ctx: Ctx, username: str, password: str) -> dict:
    u = ctx.db.one("SELECT * FROM users WHERE username=?", ((username or "").strip(),))
    if not u or not u["active"] or not check_password(password or "", u["password_hash"]):
        raise ServiceError("bad_login", "Wrong username or password")
    ctx.db.ex("UPDATE users SET last_login=? WHERE id=?", (now(), u["id"]))
    ctx.user = u
    audit(ctx, "login", "users", u["id"], u["username"])
    return status(ctx)


@rpc("auth.logout", unlocked=True)
def logout(ctx: Ctx) -> dict:
    audit(ctx, "logout", "users", ctx.user["id"] if ctx.user else None, ctx.username)
    ctx.user = None
    return status(ctx)


@rpc("auth.changePassword")
def change_password(ctx: Ctx, old: str, new: str) -> bool:
    u = ctx.db.one("SELECT * FROM users WHERE id=?", (ctx.user["id"],))
    if not check_password(old, u["password_hash"]):
        raise ServiceError("bad_login", "Current password is wrong", {"field": "old"})
    _validate_pw(new)
    ctx.db.ex("UPDATE users SET password_hash=? WHERE id=?", (hash_password(new), u["id"]))
    audit(ctx, "password", "users", u["id"], u["username"])
    return True


@rpc("users.list", perm=("admin", "read"))
def users_list(ctx: Ctx) -> list[dict]:
    return [_public(u) for u in ctx.db.q("SELECT * FROM users ORDER BY id")]


@rpc("users.save", perm=("admin", "write"))
def users_save(ctx: Ctx, user: dict) -> dict:
    role = user.get("role", "viewer")
    if role not in ROLES:
        raise ServiceError("invalid", "Unknown role", {"field": "role"})
    username = (user.get("username") or "").strip()
    if not username:
        raise ServiceError("required", "Username is required", {"field": "username"})
    dup = ctx.db.one("SELECT id FROM users WHERE username=? AND id<>?", (username, user.get("id") or 0))
    if dup:
        raise ServiceError("duplicate", "Username already used", {"field": "username"})
    if user.get("id"):
        old = ctx.db.one("SELECT * FROM users WHERE id=?", (user["id"],))
        if not old:
            raise ServiceError("not_found", "User not found")
        active = 1 if user.get("active", True) else 0
        if old["role"] == "admin" and (role != "admin" or not active):
            admins = ctx.db.val("SELECT COUNT(*) FROM users WHERE role='admin' AND active=1 AND id<>?", (old["id"],))
            if not admins:
                raise ServiceError("last_admin", "Keep at least one active administrator")
        ctx.db.ex("UPDATE users SET username=?, full_name=?, role=?, active=? WHERE id=?",
                  (username, user.get("full_name") or username, role, active, old["id"]))
        if user.get("password"):
            _validate_pw(user["password"])
            ctx.db.ex("UPDATE users SET password_hash=? WHERE id=?", (hash_password(user["password"]), old["id"]))
        audit(ctx, "update", "users", old["id"], username, _public(old), {"role": role, "active": active})
        uid = old["id"]
    else:
        _validate_pw(user.get("password", ""))
        uid = ctx.db.ex("INSERT INTO users(username,full_name,role,password_hash,active,created_at) VALUES(?,?,?,?,1,?)",
                        (username, user.get("full_name") or username, role, hash_password(user["password"]), now()))
        audit(ctx, "create", "users", uid, username, None, {"role": role})
    return _public(ctx.db.one("SELECT * FROM users WHERE id=?", (uid,)))


@rpc("users.delete", perm=("admin", "write"))
def users_delete(ctx: Ctx, id: int) -> bool:
    u = ctx.db.one("SELECT * FROM users WHERE id=?", (id,))
    if not u:
        return False
    if u["id"] == ctx.user["id"]:
        raise ServiceError("self_delete", "You cannot delete your own account")
    if u["role"] == "admin" and not ctx.db.val("SELECT COUNT(*) FROM users WHERE role='admin' AND active=1 AND id<>?", (id,)):
        raise ServiceError("last_admin", "Keep at least one active administrator")
    ctx.db.ex("DELETE FROM users WHERE id=?", (id,))
    audit(ctx, "delete", "users", id, u["username"], _public(u))
    return True
