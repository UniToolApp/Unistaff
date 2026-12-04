"""Official letter templates with placeholders such as {{full_name}} and {{job_title}}."""
from __future__ import annotations

import re
from datetime import date
from pathlib import Path

from .. import pdf
from ..db import now
from ..labels import option_label
from ..rpc.server import Ctx, Job, ServiceError, rpc
from .audit import audit
from .rules import get_rules

PLACEHOLDERS = ["full_name", "emp_no", "job_title", "degree", "specialization", "grade", "stage", "department", "division", "unit",
                "hire_date", "start_date", "nominal_salary", "today", "org", "doc_no", "doc_date"]

DEFAULT_TEMPLATES = [
    ("تأييد استمرار بالخدمة", "confirmation",
     "إلى / من يهمه الأمر\nم / تأييد\n\nنؤيد لكم أن السيد/ة {{full_name}} (الرقم الوظيفي {{emp_no}}) أحد منتسبي {{department}} "
     "بعنوان {{job_title}} ولا يزال مستمراً بالخدمة لغاية تاريخ {{today}}.\n\nوقد زُوّد بهذا التأييد بناءً على طلبه.\n\nمع التقدير."),
    ("شكر وتقدير", "thanks",
     "إلى / السيد/ة {{full_name}} المحترم/ة\nم / شكر وتقدير\n\nتقديراً للجهود المتميزة التي بذلتموها في {{department}}، "
     "نتقدم إليكم بالشكر والتقدير متمنين لكم دوام التوفيق.\n\nمع التقدير."),
    ("أمر تكليف إداري", "assignment",
     "أمر إداري\n\nاستناداً إلى الصلاحيات المخولة لنا، تقرر تكليف السيد/ة {{full_name}} ({{job_title}}) بمهام ……… "
     "اعتباراً من تاريخ {{today}}.\n\nللتفضل بالاطلاع وإجراء ما يلزم."),
]


def ensure_defaults(ctx: Ctx) -> None:
    if not ctx.db.val("SELECT COUNT(*) FROM doc_templates"):
        for name, t, body in DEFAULT_TEMPLATES:
            ctx.db.ex("INSERT INTO doc_templates(name,doc_type,body,updated_at) VALUES(?,?,?,?)", (name, t, body, now()))


@rpc("templates.list", perm=("hr", "read"), unlocked=True)
def list_templates(ctx: Ctx) -> dict:
    ensure_defaults(ctx)
    return {"templates": ctx.db.q("SELECT * FROM doc_templates ORDER BY id"), "placeholders": PLACEHOLDERS}


@rpc("templates.save", perm=("admin", "write"))
def save(ctx: Ctx, template: dict) -> dict:
    name = (template.get("name") or "").strip()
    if not name:
        raise ServiceError("required", "Name is required", {"field": "name"})
    body = template.get("body") or ""
    if template.get("id"):
        ctx.db.ex("UPDATE doc_templates SET name=?, doc_type=?, body=?, updated_at=? WHERE id=?",
                  (name, template.get("doc_type"), body, now(), template["id"]))
        tid = template["id"]
    else:
        tid = ctx.db.ex("INSERT INTO doc_templates(name,doc_type,body,updated_at) VALUES(?,?,?,?)", (name, template.get("doc_type"), body, now()))
    audit(ctx, "update" if template.get("id") else "create", "doc_templates", tid, name)
    return ctx.db.one("SELECT * FROM doc_templates WHERE id=?", (tid,))


@rpc("templates.delete", perm=("admin", "write"))
def delete(ctx: Ctx, id: int) -> bool:
    t = ctx.db.one("SELECT * FROM doc_templates WHERE id=?", (id,))
    if not t:
        return False
    ctx.db.ex("DELETE FROM doc_templates WHERE id=?", (id,))
    audit(ctx, "delete", "doc_templates", id, t["name"], t)
    return True


def fill(ctx: Ctx, body: str, employee_id: int | None, extra: dict | None = None) -> str:
    vals: dict = {"today": date.today().isoformat()}
    o = get_rules(ctx)["org"]
    vals["org"] = " — ".join(x for x in (o.get("name"), o.get("department")) if x)
    if employee_id:
        e = ctx.db.one("SELECT * FROM employees WHERE id=?", (employee_id,))
        if not e:
            raise ServiceError("not_found", "Employee not found")
        for k in PLACEHOLDERS:
            if k in e and e[k] is not None:
                vals[k] = option_label(e[k]) if k == "degree" else (f"{e[k]:,.0f}" if k == "nominal_salary" else e[k])
    vals.update(extra or {})
    return re.sub(r"\{\{\s*(\w+)\s*\}\}", lambda m: str(vals.get(m.group(1), "……")), body)


@rpc("templates.render", perm=("hr", "read"), unlocked=True)
def render(ctx: Ctx, id: int, employee_id: int | None = None, extra: dict | None = None) -> str:
    t = ctx.db.one("SELECT * FROM doc_templates WHERE id=?", (id,))
    if not t:
        raise ServiceError("not_found", "Template not found")
    return fill(ctx, t["body"], employee_id, extra)


@rpc("templates.pdf", perm=("hr", "read"), unlocked=True)
def to_pdf(ctx: Ctx, id: int, employee_id: int | None = None, extra: dict | None = None, path: str | None = None) -> dict:
    from .reports import _deliver, _org, _out_path
    t = ctx.db.one("SELECT * FROM doc_templates WHERE id=?", (id,))
    if not t:
        raise ServiceError("not_found", "Template not found")
    text = fill(ctx, t["body"], employee_id, extra)

    def work(job: Job):
        out, temp = _out_path(path, ".pdf")
        blocks = [("p", line or " ") for line in text.split("\n")]
        pdf.build(Path(out), t["name"], date.today().isoformat(), blocks, "ar", False, _org(ctx))
        audit(ctx, "export", "doc_templates", id, t["name"])
        return _deliver(out, temp)

    return ctx.start_job("export", work)
