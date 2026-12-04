"""Dashboard, navigation badges, global search and system information."""
from __future__ import annotations

import json
import platform
import sys
from datetime import date, timedelta

from .. import __version__
from ..rpc.server import Ctx, rpc
from .career import career_for
from .rules import get_rules


@rpc("app.info", public=True, unlocked=True)
def info(ctx: Ctx) -> dict:
    db = ctx.data_dir / "unistaff.db"
    return {"version": __version__, "dataDir": str(ctx.data_dir), "dbSize": db.stat().st_size if db.exists() else 0,
            "python": sys.version.split()[0], "platform": platform.platform(), "frozen": bool(getattr(sys, "frozen", False))}


def _soon(days: int) -> tuple[str, str]:
    t = date.today()
    return t.isoformat(), (t + timedelta(days=days)).isoformat()


@rpc("app.dashboard", unlocked=True)
def dashboard(ctx: Ctx) -> dict:
    db = ctx.db
    rules = get_rules(ctx)
    al = rules["alerts"]
    today = date.today().isoformat()
    month_ago = (date.today() - timedelta(days=30)).isoformat()
    out: dict = {"empty": not db.val("SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL")}
    hr = ctx.can("hr")
    fin = ctx.can("finance")
    if hr:
        out["employees"] = {
            "active": db.val("SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL AND status='active'"),
            "total": db.val("SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL"),
            "byStatus": db.q("SELECT status k, COUNT(*) n FROM employees WHERE deleted_at IS NULL GROUP BY status ORDER BY n DESC"),
            "byDegree": db.q("SELECT degree k, COUNT(*) n FROM employees WHERE deleted_at IS NULL AND status='active' GROUP BY degree ORDER BY n DESC"),
            "byDepartment": db.q("SELECT COALESCE(NULLIF(department,''),'—') k, COUNT(*) n FROM employees WHERE deleted_at IS NULL "
                                 "AND status='active' GROUP BY k ORDER BY n DESC LIMIT 8"),
            "byType": db.q("SELECT employment_type k, COUNT(*) n FROM employees WHERE deleted_at IS NULL AND status='active' GROUP BY employment_type"),
            "eveningBachelor": db.val("SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL AND status='active' AND degree='bachelor' "
                                      "AND shift IN ('evening','both')"),
        }
        out["newDocuments"] = db.val("SELECT COUNT(*) FROM documents WHERE deleted_at IS NULL AND created_at>=?", (month_ago,))
        out["newRecords"] = sum(db.val(f"SELECT COUNT(*) FROM {k} WHERE deleted_at IS NULL AND created_at>=?", (month_ago,)) or 0
                                for k in ("documents", "leaves", "assignments", "recognition", "promotions", "transfers", "training"))
        out["incompleteDocuments"] = db.q("SELECT id, doc_no, doc_date, subject, doc_type FROM documents WHERE deleted_at IS NULL "
                                          "AND status='incomplete' ORDER BY doc_date DESC LIMIT 8")
        out["incompleteCount"] = db.val("SELECT COUNT(*) FROM documents WHERE deleted_at IS NULL AND status='incomplete'")
        a, b = _soon(int(al["assignmentDays"]))
        out["endingAssignments"] = db.q("SELECT a.id, a.role, a.unit_name, a.end_date, a.employee_id, e.full_name employee_name FROM assignments a "
                                        "JOIN employees e ON e.id=a.employee_id WHERE a.deleted_at IS NULL AND a.end_date BETWEEN ? AND ? "
                                        "ORDER BY a.end_date", (a, b))
        out["pendingLeaves"] = db.q("SELECT l.id, l.leave_type, l.start_date, l.end_date, l.days, l.employee_id, e.full_name employee_name "
                                    "FROM leaves l JOIN employees e ON e.id=l.employee_id WHERE l.deleted_at IS NULL AND l.status='pending' "
                                    "ORDER BY l.start_date LIMIT 10")
        a, b = _soon(int(al["contractDays"]))
        out["endingContracts"] = db.q("SELECT id employee_id, full_name employee_name, contract_end end_date, employment_type FROM employees "
                                      "WHERE deleted_at IS NULL AND status='active' AND contract_end IS NOT NULL AND contract_end<=? "
                                      "ORDER BY contract_end", (b,))
        out["overdueTasks"] = db.q("SELECT t.id, t.title, t.due_date, t.priority, t.employee_id, e.full_name employee_name FROM tasks t "
                                   "LEFT JOIN employees e ON e.id=t.employee_id WHERE t.deleted_at IS NULL AND t.status IN ('open','in_progress') "
                                   "AND t.due_date<? ORDER BY t.due_date LIMIT 10", (today,))
        upcoming, retiring = [], []
        lim = date.today() + timedelta(days=int(al["promotionDays"]))
        rlim = date.today() + timedelta(days=int(al["retirementDays"]))
        for e in db.q("SELECT * FROM employees WHERE deleted_at IS NULL AND status='active'"):
            c = career_for(ctx, e, rules)
            for kind in ("bonus", "promotion"):
                d = c["nextBonus" if kind == "bonus" else "nextPromotion"]
                if d and date.fromisoformat(d) <= lim:
                    upcoming.append({"employee_id": e["id"], "employee_name": e["full_name"], "kind": kind, "date": d})
            if c["retirement"] and date.fromisoformat(c["retirement"]) <= rlim:
                retiring.append({"employee_id": e["id"], "employee_name": e["full_name"], "date": c["retirement"]})
        out["upcoming"] = sorted(upcoming, key=lambda r: r["date"])[:12]
        out["upcomingCount"] = len(upcoming)
        out["retiring"] = sorted(retiring, key=lambda r: r["date"])[:8]
        out["onLeaveToday"] = db.val("SELECT COUNT(*) FROM leaves WHERE deleted_at IS NULL AND status='approved' AND start_date<=? "
                                     "AND end_date>=?", (today, today))
        out["activeAssignments"] = db.val("SELECT COUNT(*) FROM assignments WHERE deleted_at IS NULL AND (end_date IS NULL OR end_date>=?)",
                                          (today,))
    if fin:
        last = db.one("SELECT month, status, totals FROM payroll_runs ORDER BY month DESC LIMIT 1")
        if last:
            last["totals"] = json.loads(last["totals"] or "null")
        out["payroll"] = last
        out["advancesOutstanding"] = db.val(
            "SELECT COALESCE(SUM(a.amount),0) - COALESCE((SELECT SUM(p.amount) FROM advance_payments p WHERE p.deleted_at IS NULL "
            "AND p.advance_id IN (SELECT id FROM advances WHERE deleted_at IS NULL)),0) FROM advances a WHERE a.deleted_at IS NULL")
    if ctx.can("admin"):
        out["recent"] = db.q("SELECT id, ts, username, action, entity, entity_id, summary FROM audit ORDER BY id DESC LIMIT 8")
    return out


@rpc("app.navBadges", unlocked=True)
def nav_badges(ctx: Ctx) -> dict:
    db = ctx.db
    out: dict = {}
    if ctx.can("hr"):
        today = date.today().isoformat()
        out["documents"] = db.val("SELECT COUNT(*) FROM documents WHERE deleted_at IS NULL AND status='incomplete'")
        out["leaves"] = db.val("SELECT COUNT(*) FROM leaves WHERE deleted_at IS NULL AND status='pending'")
        out["tasks"] = db.val("SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status IN ('open','in_progress') AND due_date<?", (today,))
    if ctx.can("finance"):
        m = date.today().strftime("%Y-%m")
        out["payroll"] = 0 if db.val("SELECT 1 FROM payroll_runs WHERE month=? AND status='approved'", (m,)) else 0
    return {k: v for k, v in out.items() if v}


@rpc("app.search", unlocked=True)
def search(ctx: Ctx, q: str, limit: int = 8) -> list[dict]:
    q = (q or "").strip()
    if not q:
        return []
    like = f"%{q}%"
    out: list[dict] = []
    if ctx.can("hr"):
        for r in ctx.db.q("SELECT id, full_name, emp_no, job_title FROM employees WHERE deleted_at IS NULL AND "
                          "(full_name LIKE ? OR emp_no LIKE ? OR national_id LIKE ? OR phone LIKE ?) LIMIT ?", (like, like, like, like, limit)):
            out.append({"kind": "employees", "id": r["id"], "title": r["full_name"], "sub": r["job_title"], "hint": r["emp_no"]})
        for r in ctx.db.q("SELECT id, doc_no, doc_date, subject FROM documents WHERE deleted_at IS NULL AND "
                          "(doc_no LIKE ? OR subject LIKE ? OR issuer LIKE ?) ORDER BY doc_date DESC LIMIT ?", (like, like, like, limit)):
            out.append({"kind": "documents", "id": r["id"], "title": r["subject"], "sub": r["doc_date"], "hint": r["doc_no"]})
        for r in ctx.db.q("SELECT id, title, due_date FROM tasks WHERE deleted_at IS NULL AND title LIKE ? LIMIT ?", (like, limit)):
            out.append({"kind": "tasks", "id": r["id"], "title": r["title"], "sub": r["due_date"], "hint": ""})
    return out
