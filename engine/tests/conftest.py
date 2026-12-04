import time

import pytest

from unistaff.rpc.server import Dispatcher


class Client:
    def __init__(self, d: Dispatcher):
        self.d = d

    def __call__(self, method, **params):
        r = self.d.handle({"id": 1, "method": method, "params": params})
        if "error" in r:
            raise RuntimeError(r["error"]["code"], r["error"])
        return r["result"]

    def err(self, method, **params):
        r = self.d.handle({"id": 1, "method": method, "params": params})
        assert "error" in r, r
        return r["error"]

    def wait(self, job):
        for _ in range(600):
            s = self("job.status", id=job["id"])
            if s["status"] != "running":
                return s
            time.sleep(0.05)
        raise TimeoutError


@pytest.fixture
def c(tmp_path):
    d = Dispatcher(tmp_path)
    cl = Client(d)
    cl("auth.setup", username="admin", password="secret", full_name="مدير النظام")
    yield cl
    d.ctx.db.close()


@pytest.fixture
def demo(c):
    s = c.wait(c("demo.create"))
    assert s["status"] == "done", s
    return c
