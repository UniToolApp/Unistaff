"""CI smoke test: start the engine over stdio, sign up, add the example data, export a PDF report."""
import json
import subprocess
import sys
import tempfile
import time

cmd = sys.argv[1:] or [sys.executable, "-m", "unistaff"]
with tempfile.TemporaryDirectory() as d:
    p = subprocess.Popen(cmd + ["--stdio", "--data-dir", d], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8")
    ready = json.loads(p.stdout.readline())
    assert ready.get("event") == "ready", ready
    n = 0

    def call(method, **params):
        global n
        n += 1
        p.stdin.write(json.dumps({"id": n, "method": method, "params": params}) + "\n")
        p.stdin.flush()
        r = json.loads(p.stdout.readline())
        assert "error" not in r or r["error"] is None, r
        return r["result"]

    def wait(job):
        for _ in range(240):
            s = call("job.status", id=job["id"])
            if s["status"] != "running":
                assert s["status"] == "done", s
                return s["result"]
            time.sleep(0.25)
        raise SystemExit("job timed out")

    wait(call("demo.create"))
    out = wait(call("reports.export", name="payroll", format="pdf", lang="ar", path=f"{d}/payroll.pdf"))
    print("engine", ready["version"], "ok:", out)
    p.stdin.close()
    p.wait(10)
