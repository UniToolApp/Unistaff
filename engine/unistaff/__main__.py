"""Entry point: ``python -m unistaff --stdio`` (desktop sidecar) or ``--web HOST:PORT`` (browser)."""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path


def default_data_dir() -> Path:
    base = os.environ.get("APPDATA") or os.environ.get("XDG_DATA_HOME") or str(Path.home() / ".local" / "share")
    return Path(base) / "com.uni.unistaff"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="unistaff")
    ap.add_argument("--stdio", action="store_true", help="JSON-RPC over stdin/stdout")
    ap.add_argument("--web", metavar="HOST:PORT", help="serve the UI and /rpc on localhost")
    ap.add_argument("--ui", metavar="DIR", help="built UI folder for --web (default: app/dist)")
    ap.add_argument("--data-dir", metavar="DIR", help="data folder (database, files, backups)")
    ap.add_argument("--version", action="store_true")
    a = ap.parse_args(argv)

    from . import __version__
    if a.version:
        print(__version__)
        return 0

    # stdio must be UTF-8 whatever the Windows code page is
    for s in (sys.stdin, sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
        except Exception:
            pass

    from .rpc.server import Dispatcher, serve_stdio, serve_web
    data_dir = Path(a.data_dir) if a.data_dir else default_data_dir()
    d = Dispatcher(data_dir)
    if a.web:
        host, _, port = a.web.rpartition(":")
        ui = Path(a.ui) if a.ui else Path(__file__).resolve().parents[2] / "app" / "dist"
        serve_web(d, host or "127.0.0.1", int(port), ui if ui.exists() else None)
        return 0
    serve_stdio(d)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
