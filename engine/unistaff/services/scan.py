"""Scanning from a connected scanner, without the system's scan dialog.

On Windows the engine talks to the scanner through WIA (Windows Image Acquisition) by running a short
PowerShell script, so no extra package is needed.  Scanned pages are kept in a temporary folder inside
the data folder until the user saves them as one PDF (or image) attachment, or discards them.

Set ``UNISTAFF_FAKE_SCANNER=1`` to get a pretend scanner (development and tests).
"""
from __future__ import annotations

import base64
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import uuid
from pathlib import Path

from ..rpc.server import Ctx, Job, ServiceError, rpc

FAKE = "fake:scanner"

_PS_DEVICES = r"""
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$dm = New-Object -ComObject WIA.DeviceManager
$out = @()
foreach ($d in $dm.DeviceInfos) {
  if ($d.Type -eq 1) {
    $name = ''
    foreach ($p in $d.Properties) { if ($p.Name -eq 'Name') { $name = [string]$p.Value } }
    $out += [pscustomobject]@{ id = [string]$d.DeviceID; name = $name }
  }
}
ConvertTo-Json -InputObject @($out) -Compress
"""

_PS_ACQUIRE = r"""
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$id = '__ID__'; $dpi = __DPI__; $intent = __INTENT__; $source = '__SOURCE__'; $outdir = '__OUT__'
function SetProp($props, $propId, $val) { foreach ($p in $props) { if ($p.PropertyID -eq $propId) { try { $p.Value = $val } catch {} } } }
$dm = New-Object -ComObject WIA.DeviceManager
$info = $null
foreach ($d in $dm.DeviceInfos) { if ([string]$d.DeviceID -eq $id) { $info = $d } }
if (-not $info) { Write-Output 'ERR:no_scanner'; exit 2 }
$dev = $info.Connect()
if ($source -eq 'feeder') { SetProp $dev.Properties 3088 1 } else { SetProp $dev.Properties 3088 2 }
$item = $dev.Items.Item(1)
SetProp $item.Properties 6146 $intent
SetProp $item.Properties 6147 $dpi
SetProp $item.Properties 6148 $dpi
$n = 0
while ($true) {
  try { $img = $item.Transfer('{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}') }
  catch {
    $h = '{0:X8}' -f $_.Exception.HResult
    if ($n -gt 0) { break }
    Write-Output ('ERR:' + $h + ':' + $_.Exception.Message); exit 3
  }
  $n++
  $img.SaveFile((Join-Path $outdir ('page{0:D3}.png' -f $n)))
  if ($source -ne 'feeder' -or $n -ge 200) { break }
}
Write-Output ('OK:' + $n)
"""

# WIA error codes worth a clear message
_WIA_ERRORS = {"80210003": "scan_no_paper", "80210006": "scan_busy", "80210005": "scan_offline", "80210015": "scan_offline",
               "80210002": "scan_paper_jam", "80210001": "scan_failed", "8021000A": "scan_cover_open"}


def _fake() -> bool:
    return os.environ.get("UNISTAFF_FAKE_SCANNER") == "1"


def _powershell(script: str, timeout: int) -> str:
    if sys.platform != "win32":
        raise ServiceError("scan_unsupported", "Scanning works on Windows")
    enc = base64.b64encode(script.encode("utf-16-le")).decode()
    flags = 0x08000000  # CREATE_NO_WINDOW
    try:
        r = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", enc],
                           capture_output=True, timeout=timeout, creationflags=flags)
    except subprocess.TimeoutExpired:
        raise ServiceError("scan_timeout", "The scanner did not answer in time") from None
    except OSError as e:
        raise ServiceError("scan_failed", str(e)) from None
    out = r.stdout.decode("utf-8", "replace").strip()
    if r.returncode not in (0, 2, 3) or (not out and r.returncode):
        raise ServiceError("scan_failed", (r.stderr.decode("utf-8", "replace") or out or "WIA error").strip()[:400])
    return out


def _tmp(ctx: Ctx) -> Path:
    d = ctx.data_dir / "tmp" / "scan"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _thumb(path: Path) -> dict:
    from PIL import Image
    with Image.open(path) as im:
        w, h = im.size
        im = im.convert("RGB")
        im.thumbnail((520, 720))
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=78)
    return {"thumb": "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode(), "width": w, "height": h}


@rpc("scan.devices")
def devices(ctx: Ctx) -> list[dict]:
    if _fake():
        return [{"id": FAKE, "name": "UniStaff Test Scanner"}]
    if sys.platform != "win32":
        return []
    out = _powershell(_PS_DEVICES, 40)
    try:
        rows = json.loads(out or "[]")
    except json.JSONDecodeError:
        raise ServiceError("scan_failed", out[:400]) from None
    if isinstance(rows, dict):
        rows = [rows]
    return [{"id": r.get("id"), "name": r.get("name") or "Scanner"} for r in rows if r and r.get("id")]


def _fake_pages(dest: Path, n: int, dpi: int, mode: str) -> None:
    from PIL import Image, ImageDraw
    for i in range(n):
        w, h = int(8.27 * dpi / 2), int(11.69 * dpi / 2)
        im = Image.new("RGB" if mode == "color" else "L", (w, h), "white")
        d = ImageDraw.Draw(im)
        d.rectangle([w * .08, h * .06, w * .92, h * .14], outline="black", width=3)
        for k in range(14):
            y = h * (.2 + k * .05)
            d.line([w * .1, y, w * (.9 - (k % 3) * .12), y], fill="gray", width=4)
        d.text((w * .1, h * .08), f"UniStaff test page {i + 1}", fill="black")
        im.save(dest / f"page{i + 1:03d}.png")


@rpc("scan.acquire", perm=("hr", "write"))
def acquire(ctx: Ctx, device: str, dpi: int = 200, mode: str = "color", source: str = "flatbed") -> dict:
    """Scan one page (flatbed) or every page in the feeder.  Returns a job; its result lists the pages."""
    dpi = int(dpi) if int(dpi) in (100, 150, 200, 300, 400, 600) else 200
    intent = {"color": 1, "gray": 2, "bw": 4}.get(mode, 1)
    source = "feeder" if source == "feeder" else "flatbed"

    def work(job: Job):
        out = Path(tempfile.mkdtemp(prefix="scan-", dir=_tmp(ctx)))
        try:
            if device == FAKE and _fake():
                _fake_pages(out, 3 if source == "feeder" else 1, dpi, mode)
            else:
                script = (_PS_ACQUIRE.replace("__ID__", str(device).replace("'", "''")).replace("__DPI__", str(dpi))
                          .replace("__INTENT__", str(intent)).replace("__SOURCE__", source).replace("__OUT__", str(out).replace("'", "''")))
                res = _powershell(script, 600)
                last = res.splitlines()[-1] if res else ""
                if last.startswith("ERR:"):
                    parts = last.split(":", 2)
                    code = parts[1] if len(parts) > 1 else ""
                    if code == "no_scanner":
                        raise ServiceError("no_scanner", "The scanner is not connected")
                    raise ServiceError(_WIA_ERRORS.get(code.upper(), "scan_failed"), parts[2] if len(parts) > 2 else last)
            pages = []
            for f in sorted(out.glob("page*.png")):
                pid = uuid.uuid4().hex[:16]
                dest = _tmp(ctx) / f"{pid}.png"
                shutil.move(str(f), dest)
                pages.append({"id": pid, **_thumb(dest)})
            if not pages:
                raise ServiceError("scan_no_paper", "No page was scanned")
            return {"pages": pages}
        finally:
            shutil.rmtree(out, ignore_errors=True)
    return ctx.start_job("scan", work)


def _page(ctx: Ctx, pid: str) -> Path:
    if not pid or not all(c in "0123456789abcdef" for c in pid):
        raise ServiceError("invalid", "Bad page id")
    p = _tmp(ctx) / f"{pid}.png"
    if not p.exists():
        raise ServiceError("not_found", "Scanned page is gone; scan again")
    return p


@rpc("scan.build", perm=("hr", "write"))
def build(ctx: Ctx, pages: list[dict], name: str = "", format: str = "pdf") -> dict:
    """Join the pages (each ``{id, rotate}``) into one PDF (or one JPEG) and return it; the pages are then discarded."""
    from PIL import Image
    if not pages:
        raise ServiceError("invalid", "No pages")
    imgs = []
    for p in pages:
        with Image.open(_page(ctx, str(p.get("id")))) as im:
            im = im.convert("RGB")
            rot = int(p.get("rotate") or 0) % 360
            if rot:
                im = im.rotate(-rot, expand=True)
            imgs.append(im.copy())
    base = (name or "scan").strip().replace("/", "-").replace("\\", "-")[:80] or "scan"
    dpi = 200
    if format == "jpg" and len(imgs) == 1:
        buf = io.BytesIO()
        imgs[0].save(buf, "JPEG", quality=88)
        fname = base + ".jpg"
    else:
        buf = io.BytesIO()
        imgs[0].save(buf, "PDF", save_all=True, append_images=imgs[1:], resolution=dpi)
        fname = base + ".pdf"
    discard(ctx, [str(p.get("id")) for p in pages])
    return {"name": fname, "data": base64.b64encode(buf.getvalue()).decode()}


@rpc("scan.discard", perm=("hr", "write"))
def discard(ctx: Ctx, ids: list[str]) -> bool:
    for pid in ids or []:
        try:
            _page(ctx, pid).unlink(missing_ok=True)
        except ServiceError:
            pass
    return True
