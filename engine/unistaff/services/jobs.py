"""Background job status and cancel (read-only status methods are unlocked)."""
from __future__ import annotations

from ..rpc.server import Ctx, ServiceError, rpc


@rpc("job.status", unlocked=True)
def job_status(ctx: Ctx, id: str) -> dict:
    j = ctx.jobs.get(id)
    if not j:
        raise ServiceError("not_found", "Unknown job")
    return j.to_json()


@rpc("job.cancel", unlocked=True)
def job_cancel(ctx: Ctx, id: str) -> bool:
    j = ctx.jobs.get(id)
    if not j:
        return False
    j.cancel = True
    return True


@rpc("job.current", unlocked=True)
def job_current(ctx: Ctx) -> dict | None:
    running = [j for j in ctx.jobs.values() if j.status == "running"]
    return running[-1].to_json() if running else None
