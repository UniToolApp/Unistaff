"""Regenerate the FIELDS / OPTIONS / KINDS blocks of app/src/lib/i18n-more.ts from engine/unistaff/labels.py."""
import importlib.util
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("labels", root / "engine/unistaff/labels.py")
lab = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lab)
ts = root / "app/src/lib/i18n-more.ts"
src = ts.read_text(encoding="utf-8")


def block(name: str, d: dict) -> str:
    rows = "\n".join(f"  {json.dumps(k, ensure_ascii=False)}: [{json.dumps(v[0], ensure_ascii=False)}, {json.dumps(v[1], ensure_ascii=False)}]," for k, v in d.items())
    return f"export const {name}: Record<string, Pair> = {{\n{rows}\n}};"


import sys
sys.path.insert(0, str(root / "engine"))
from unistaff.services import reports as rep  # noqa: E402

for name, d in (("FIELDS", lab.FIELDS), ("OPTIONS", lab.OPTIONS), ("KINDS", lab.KIND_TITLES), ("EXTRA", rep.EXTRA_LABELS), ("REPORTS", rep.REPORT_TITLES)):
    src, n = re.subn(rf"export const {name}: Record<string, Pair> = \{{.*?\n\}};", lambda m: block(name, d), src, flags=re.S)
    assert n == 1, name
ts.write_text(src, encoding="utf-8")
print("ok")
