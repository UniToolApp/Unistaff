"""JSON-RPC dispatcher: method table, permissions, errors, background jobs and the transports."""
from __future__ import annotations

import inspect
import json
import sys
import threading
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

from .. import __version__
from ..db import Database


class ServiceError(Exception):
    """A clean, user-facing error: ``code`` is stable and translated by the UI."""

    def __init__(self, code: str, message: str = "", data: Any = None):
        super().__init__(message or code)
        self.code = code
        self.message = message or code
        self.data = data


# role -> {permission group: "write" | "read"}
ROLES: dict[str, dict[str, str]] = {
    "admin": {"hr": "write", "finance": "write", "admin": "write"},
    "hr": {"hr": "write", "finance": "read"},
    "accounts": {"hr": "read", "finance": "write"},
    "viewer": {"hr": "read", "finance": "read"},
}


@dataclass
class Method:
    fn: Callable[..., Any]
    perm: tuple[str, str] | None = None  # (group, "read"|"write"); None = any signed-in user
    public: bool = False  # callable before sign-in
    unlocked: bool = False  # may run while a job holds the lock


METHODS: dict[str, Method] = {}


def rpc(name: str, perm: tuple[str, str] | None = None, public: bool = False, unlocked: bool = False):
    def deco(fn):
        METHODS[name] = Method(fn, perm, public, unlocked)
        return fn
    return deco


@dataclass
class Job:
    id: str
    kind: str
    total: int = 0
    done: int = 0
    status: str = "running"  # running | done | error | cancelled
    result: Any = None
    error: dict | None = None
    cancel: bool = False
    message: str = ""
    started: float = 0.0

    def to_json(self) -> dict:
        return {"id": self.id, "kind": self.kind, "total": self.total, "done": self.done, "status": self.status,
                "result": self.result, "error": self.error, "message": self.message, "started": self.started}

    def step(self, n: int = 1, message: str | None = None) -> None:
        self.done += n
        if message is not None:
            self.message = message
        if self.cancel:
            raise ServiceError("cancelled", "Cancelled")


@dataclass
class Ctx:
    db: Database
    data_dir: Path
    user: dict | None = None
    jobs: dict[str, Job] = field(default_factory=dict)
    job_lock: threading.Lock = field(default_factory=threading.Lock)
    pin_locked: bool = False  # optional PIN lock: only public and lock.* methods run while locked

    @property
    def username(self) -> str:
        return (self.user or {}).get("username", "system")

    def can(self, group: str, level: str = "read") -> bool:
        if not self.user:
            return False
        lvl = ROLES.get(self.user["role"], {}).get(group)
        return lvl == "write" or (lvl == "read" and level == "read")

    def require(self, group: str, level: str = "read") -> None:
        if not self.can(group, level):
            raise ServiceError("forbidden", "Not allowed", {"group": group, "level": level})

    def start_job(self, kind: str, fn: Callable[[Job], Any]) -> dict:
        import time
        if not self.job_lock.acquire(blocking=False):
            raise ServiceError("busy", "Another job is running")
        # finished jobs keep their result (a whole exported file in the browser): only the latest few are needed
        for old in [j.id for j in self.jobs.values() if j.status != "running"][:-5]:
            self.jobs.pop(old, None)
        job = Job(id=uuid.uuid4().hex[:12], kind=kind, started=time.time())
        self.jobs[job.id] = job

        def run():
            try:
                job.result = fn(job)
                job.status = "done"
            except ServiceError as e:
                job.status = "cancelled" if e.code == "cancelled" else "error"
                job.error = {"code": e.code, "message": e.message, "data": e.data}
            except Exception as e:  # pragma: no cover - logged for the user
                job.status = "error"
                job.error = {"code": "internal", "message": str(e), "data": traceback.format_exc()}
            finally:
                self.job_lock.release()

        threading.Thread(target=run, daemon=True).start()
        return job.to_json()


class Dispatcher:
    def __init__(self, data_dir: Path | str):
        self.data_dir = Path(data_dir)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        (self.data_dir / "logs").mkdir(exist_ok=True)
        self.ctx = Ctx(db=Database(self.data_dir / "unistaff.db"), data_dir=self.data_dir)
        # importing registers the methods
        from .. import services  # noqa: F401
        from ..services import auth
        auth.ensure_bootstrap(self.ctx)
        from ..services.lock import pin_enabled
        self.ctx.pin_locked = pin_enabled(self.ctx)

    def call(self, method: str, params: dict | None) -> Any:
        m = METHODS.get(method)
        if not m:
            raise ServiceError("unknown_method", f"Unknown method {method}")
        if self.ctx.pin_locked and not m.public and not method.startswith("lock."):
            raise ServiceError("locked", "UniStaff is locked")
        if not m.public and not self.ctx.user:
            from ..services.auth import local_owner
            local_owner(self.ctx)  # single local user: no sign-in
        if m.perm:
            self.ctx.require(*m.perm)
        if not m.unlocked and self.ctx.job_lock.locked() and m.perm and m.perm[1] == "write":
            raise ServiceError("busy", "A background job is running")
        params = params or {}
        try:
            inspect.signature(m.fn).bind(self.ctx, **params)
        except TypeError as e:
            raise ServiceError("bad_params", str(e)) from None
        return m.fn(self.ctx, **params)

    def handle(self, req: dict) -> dict:
        rid = req.get("id")
        try:
            result = self.call(req.get("method", ""), req.get("params") or {})
            return {"id": rid, "result": result}
        except ServiceError as e:
            return {"id": rid, "error": {"code": e.code, "message": e.message, "data": e.data}}
        except Exception as e:
            tb = traceback.format_exc()
            self.log(tb)
            return {"id": rid, "error": {"code": "internal", "message": str(e), "data": tb}}

    def log(self, text: str) -> None:
        try:
            with open(self.data_dir / "logs" / "engine.log", "a", encoding="utf-8") as fh:
                from ..db import now
                fh.write(f"[{now()}] {text}\n")
        except OSError:
            pass


def serve_stdio(dispatcher: Dispatcher) -> None:
    out_lock = threading.Lock()
    pool = ThreadPoolExecutor(max_workers=4)
    stdin = sys.stdin.buffer
    stdout = sys.stdout.buffer

    def reply(obj: dict) -> None:
        data = (json.dumps(obj, ensure_ascii=False, default=str) + "\n").encode("utf-8")
        with out_lock:
            stdout.write(data)
            stdout.flush()

    reply({"event": "ready", "version": __version__})
    for raw in stdin:
        line = raw.decode("utf-8", "replace").strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError:
            reply({"id": None, "error": {"code": "bad_json", "message": "Invalid JSON", "data": None}})
            continue
        pool.submit(lambda r=req: reply(dispatcher.handle(r)))
    pool.shutdown(wait=True)


def serve_web(dispatcher: Dispatcher, host: str, port: int, ui_dir: Path | None) -> None:
    """Localhost bridge: POST /rpc plus the built UI (development and no-install use)."""
    from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
    import mimetypes

    if host not in ("127.0.0.1", "localhost", "::1"):
        raise SystemExit("The web bridge listens on localhost only")

    class H(SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=str(ui_dir) if ui_dir else None, **kw)

        def log_message(self, *a):  # quiet
            pass

        def _local(self) -> bool:
            """Only pages served from this computer may call the engine: any website open in the browser can
            send requests to localhost, and a rebound domain name would arrive with its own Host."""
            from urllib.parse import urlsplit
            names = {"127.0.0.1", "localhost", "::1"}
            origin = self.headers.get("Origin")
            if urlsplit("//" + self.headers.get("Host", "")).hostname in names and (origin is None or urlsplit(origin).hostname in names):
                return True
            self.send_error(403)
            return False

        def do_POST(self):
            if not self._local():
                return
            if self.path != "/rpc":
                self.send_error(404)
                return
            n = int(self.headers.get("Content-Length", "0"))
            try:
                req = json.loads(self.rfile.read(n).decode("utf-8"))
            except json.JSONDecodeError:
                self.send_error(400)
                return
            body = json.dumps(dispatcher.handle(req), ensure_ascii=False, default=str).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path.startswith("/file/"):
                return self._file() if self._local() else None
            if ui_dir is None:
                self.send_error(404)
                return
            return super().do_GET()

        def _file(self):
            from ..services import files
            if dispatcher.ctx.pin_locked:
                self.send_error(403)
                return
            try:
                att_id = int(self.path.split("/")[2].split("?")[0])
                p = files.path_of(dispatcher.ctx, att_id)
            except Exception:
                self.send_error(404)
                return
            data = p.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", mimetypes.guess_type(p.name)[0] or "application/octet-stream")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(data)

    srv = ThreadingHTTPServer((host, port), H)
    print(f"UniStaff engine on http://{host}:{port}", flush=True)
    srv.serve_forever()
