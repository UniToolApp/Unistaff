"""In-app updates from GitHub Releases: list, download with progress, SHA-256 check.

The only network access of the app.  Reads ``/releases`` and ``/releases/latest`` (the list can
lag), falls back to the Atom feed, caches for 10 minutes and verifies the installer against
``SHA256SUMS.txt`` before it may be installed.
"""
from __future__ import annotations

import hashlib
import json
import re
import socket
import ssl
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

from .. import __version__
from ..rpc.server import Ctx, Job, ServiceError, rpc

OWNER, REPO = "iraqi-man1", "unistaff"
APP = "UniStaff"
API = f"https://api.github.com/repos/{OWNER}/{REPO}"
WEB = f"https://github.com/{OWNER}/{REPO}"
UA = f"{APP}/{__version__} (update check)"
_cache: dict = {"t": 0.0, "data": None}


def ssl_context() -> ssl.SSLContext:
    ctx = ssl.create_default_context()
    try:
        import certifi
        ctx.load_verify_locations(certifi.where())
    except Exception:
        pass
    try:
        ctx.load_default_certs()  # Windows certificate store too (corporate proxies)
    except Exception:
        pass
    return ctx


def parse_version(v: str) -> tuple[int, ...]:
    nums = re.findall(r"\d+", v or "")
    return tuple(int(x) for x in nums[:3]) + (0,) * (3 - len(nums[:3]))


def _friendly(e: Exception) -> ServiceError:
    if isinstance(e, urllib.error.HTTPError):
        if e.code == 403:
            return ServiceError("rate_limited", "GitHub rate limit reached, try later", {"detail": str(e)})
        if e.code == 404:
            return ServiceError("not_found", "Releases not found (is the repository public?)", {"detail": str(e)})
        return ServiceError("http", f"HTTP {e.code}", {"detail": str(e)})
    reason = getattr(e, "reason", e)
    if isinstance(reason, ssl.SSLError) or isinstance(e, ssl.SSLError):
        return ServiceError("certificate", "Secure connection failed (certificate)", {"detail": str(e)})
    if isinstance(reason, socket.gaierror):
        return ServiceError("dns", "Cannot resolve github.com (offline?)", {"detail": str(e)})
    if isinstance(reason, (socket.timeout, TimeoutError)) or isinstance(e, (socket.timeout, TimeoutError)):
        return ServiceError("timeout", "The connection timed out", {"detail": str(e)})
    if isinstance(reason, ConnectionRefusedError):
        return ServiceError("blocked", "The connection was blocked", {"detail": str(e)})
    return ServiceError("offline", "No internet connection", {"detail": str(e)})


def _get(url: str, accept: str = "application/vnd.github+json", timeout: float = 15) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
    with urllib.request.urlopen(req, timeout=timeout, context=ssl_context()) as r:
        return r.read()


def _notes(body: str) -> str:
    return (body or "").split("<!-- install -->")[0].strip()


def _from_api(r: dict) -> dict:
    assets = {a["name"]: a["browser_download_url"] for a in r.get("assets", [])}
    exe = next((n for n in assets if n.endswith("-setup.exe")), None) or next((n for n in assets if n.endswith(".exe")), None)
    return {"tag": r["tag_name"], "version": r["tag_name"].lstrip("v"), "name": r.get("name") or r["tag_name"], "date": r.get("published_at"),
            "notes": _notes(r.get("body") or ""), "url": r.get("html_url"), "installer": exe,
            "installerUrl": assets.get(exe) if exe else None, "sumsUrl": assets.get("SHA256SUMS.txt"), "prerelease": r.get("prerelease", False)}


def _from_atom() -> list[dict]:
    xml = _get(f"{WEB}/releases.atom", accept="application/atom+xml")
    ns = {"a": "http://www.w3.org/2005/Atom"}
    out = []
    for e in ET.fromstring(xml).findall("a:entry", ns):
        link = e.find("a:link", ns).get("href")
        tag = link.rstrip("/").split("/")[-1]
        v = tag.lstrip("v")
        exe = f"{APP}_{v}_x64-setup.exe"
        notes = ""
        try:
            ch = _get(f"https://raw.githubusercontent.com/{OWNER}/{REPO}/{tag}/CHANGELOG.md", accept="text/plain").decode("utf-8")
            m = re.search(rf"^## v?{re.escape(v)}\s*$(.*?)(?=^## |\Z)", ch, re.S | re.M)
            notes = m.group(1).strip() if m else ""
        except Exception:
            pass
        out.append({"tag": tag, "version": v, "name": (e.findtext("a:title", "", ns) or tag), "date": e.findtext("a:updated", "", ns),
                     "notes": notes, "url": link, "installer": exe, "installerUrl": f"{WEB}/releases/download/{tag}/{exe}",
                     "sumsUrl": f"{WEB}/releases/download/{tag}/SHA256SUMS.txt", "prerelease": False})
    return out


@rpc("updates.check", public=True, unlocked=True)
def check(ctx: Ctx, force: bool = False) -> dict:
    if not force and _cache["data"] and time.time() - _cache["t"] < 600:
        return _cache["data"]
    source = "api"
    try:
        rel = [_from_api(r) for r in json.loads(_get(f"{API}/releases?per_page=30")) if not r.get("draft")]
        try:
            latest = _from_api(json.loads(_get(f"{API}/releases/latest")))
            if not any(r["tag"] == latest["tag"] for r in rel):
                rel.insert(0, latest)
        except Exception:
            pass
    except Exception as api_err:
        try:
            rel = _from_atom()
            source = "atom"
        except Exception:
            raise _friendly(api_err)
    rel = [r for r in rel if not r["prerelease"]]
    rel.sort(key=lambda r: parse_version(r["version"]), reverse=True)
    newest = rel[0] if rel else None
    data = {"current": __version__, "releases": rel, "latest": newest, "source": source, "page": f"{WEB}/releases",
            "available": bool(newest and parse_version(newest["version"]) > parse_version(__version__)), "checkedAt": time.time()}
    _cache.update(t=time.time(), data=data)
    return data


@rpc("updates.download", unlocked=True)
def download(ctx: Ctx, version: str | None = None) -> dict:
    info = check(ctx)
    rel = next((r for r in info["releases"] if r["version"] == version), None) if version else info["latest"]
    if not rel or not rel.get("installerUrl"):
        raise ServiceError("no_installer", "This release has no Windows installer")
    folder = ctx.data_dir / "updates"
    folder.mkdir(exist_ok=True)

    def work(job: Job):
        dest = folder / rel["installer"]
        part = dest.with_suffix(".part")
        try:
            req = urllib.request.Request(rel["installerUrl"], headers={"User-Agent": UA})
            h = hashlib.sha256()
            with urllib.request.urlopen(req, timeout=30, context=ssl_context()) as r, open(part, "wb") as fh:
                job.total = int(r.headers.get("Content-Length") or 0)
                while True:
                    chunk = r.read(256 * 1024)
                    if not chunk:
                        break
                    fh.write(chunk)
                    h.update(chunk)
                    job.step(len(chunk), "download")
            job.message = "verify"
            sums = _get(rel["sumsUrl"], accept="text/plain").decode("utf-8") if rel.get("sumsUrl") else ""
            want = next((ln.split()[0].lower() for ln in sums.splitlines() if ln.strip().endswith(rel["installer"])), None)
            if not want:
                raise ServiceError("no_checksum", "No checksum published for this installer")
            if want != h.hexdigest():
                raise ServiceError("checksum_mismatch", "The download is damaged (SHA-256 mismatch)")
            part.replace(dest)
            return {"file": dest.name, "version": rel["version"], "sha256": want}
        except ServiceError:
            part.unlink(missing_ok=True)
            raise
        except Exception as e:
            part.unlink(missing_ok=True)
            raise _friendly(e)

    return ctx.start_job("update", work)


def _check_name(name: str) -> None:
    if not re.fullmatch(r"[A-Za-z0-9._-]+\.exe", name or ""):
        raise ServiceError("invalid", "Bad installer name")


@rpc("updates.verify", unlocked=True)
def verify_local(ctx: Ctx, file: str) -> bool:
    _check_name(file)
    return (ctx.data_dir / "updates" / file).exists()
