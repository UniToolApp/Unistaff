import base64
from datetime import date

from unistaff.services.career import add_months, service_length


def emp(c, **kw):
    rec = {"full_name": "علي حسين محمد", "degree": "bachelor", "job_title": "مبرمج", "grade": 7, "stage": 1,
           "hire_date": "2015-03-01", "start_date": "2015-03-10", "marital_status": "married", "children_count": 2}
    rec.update(kw)
    return c("records.save", kind="employees", record=rec, force=True)


def test_auth_and_roles(c):
    assert c("auth.status")["user"]["role"] == "admin"
    c("users.save", user={"username": "acc", "password": "1234", "role": "accounts"})
    c("auth.logout")
    assert c("auth.status")["user"]["role"] == "admin"  # single local user: signed straight back in
    assert c.err("auth.login", username="acc", password="nope")["code"] == "bad_login"
    c("auth.login", username="acc", password="1234")
    assert c("records.list", kind="employees")["total"] == 0  # read allowed
    assert c.err("records.save", kind="employees", record={"full_name": "x"})["code"] == "forbidden"
    assert c.err("users.list")["code"] == "forbidden"
    c("auth.logout")
    c("auth.login", username="admin", password="secret")
    assert c.err("users.delete", id=1)["code"] == "self_delete"
    log = c("audit.list")
    assert any(r["action"] == "login" for r in log["rows"])


def test_employee_validation_and_salary_from_scale(c):
    e = emp(c)
    assert e["nominal_salary"] == 296000  # grade 7 stage 1
    assert c.err("records.save", kind="employees", record={"full_name": "x", "degree": "bachelor", "job_title": "y",
                                                            "grade": 12, "stage": 1})["data"]["field"] == "grade"
    assert c.err("records.save", kind="employees", record={"full_name": "علي حسين محمد", "degree": "bachelor",
                                                            "job_title": "y", "grade": 7, "stage": 1})["code"] == "confirm_duplicate"
    # shift only for bachelor's
    m = emp(c, full_name="زينب", degree="master", shift="both", evening_salary=100)
    assert m["shift"] == "morning" and m["evening_salary"] is None


def test_soft_delete_and_undo(c):
    e = emp(c)
    c("records.delete", kind="employees", ids=[e["id"]])
    assert c("records.list", kind="employees")["total"] == 0
    c("records.restore", kind="employees", ids=[e["id"]])
    assert c("records.list", kind="employees")["total"] == 1
    assert [r["action"] for r in c("audit.list", entity="employees")["rows"]][:2] == ["restore", "delete"]


def test_payroll_shift_split_bachelor_only(c):
    both = emp(c, shift="both", evening_salary=300000)
    morning_only = emp(c, full_name="حيدر", degree="master", job_title="مدرس مساعد")
    evening_pct = emp(c, full_name="مريم", shift="evening")
    run = c("payroll.generate", month="2026-11")
    lines = {(l["employee_id"], l["shift"]): l for l in run["lines"]}
    assert (both["id"], "morning") in lines and (both["id"], "evening") in lines
    assert lines[(both["id"], "evening")]["nominal"] == 300000
    # evening line: no allowances / retirement by default
    assert lines[(both["id"], "evening")]["allowances"] == 0
    assert lines[(both["id"], "evening")]["deductions"] == 0
    assert [s for (i, s) in lines if i == morning_only["id"]] == ["morning"]
    assert [s for (i, s) in lines if i == evening_pct["id"]] == ["evening"]
    assert lines[(evening_pct["id"], "evening")]["nominal"] == 296000 * 0.5
    m = lines[(both["id"], "morning")]
    cert = round(296000 * 0.45)
    assert m["allowances"] == cert + 50000 + 20000
    assert m["deductions"] == round(296000 * 0.10)
    assert m["net"] == m["gross"] - m["deductions"]
    assert run["totals"]["byShift"]["evening"]["n"] == 2


def test_unpaid_leave_absence_and_advance(c):
    e = emp(c)
    c("records.save", kind="leaves", record={"employee_id": e["id"], "leave_type": "unpaid", "start_date": "2026-11-03",
                                             "end_date": "2026-11-05", "status": "approved"})
    c("records.save", kind="attendance", record={"employee_id": e["id"], "kind": "absence", "date": "2026-11-10", "days": 1,
                                                 "approved": True})
    c("records.save", kind="attendance", record={"employee_id": e["id"], "kind": "absence", "date": "2026-11-11", "days": 1,
                                                 "approved": False})
    adv = c("records.save", kind="advances", record={"employee_id": e["id"], "amount": 1000000, "date": "2026-10-01",
                                                     "installment": 100000, "start_month": "2026-11"})
    run = c("payroll.generate", month="2026-11")
    det = {d["code"]: d for d in run["lines"][0]["detail"]}
    assert det["unpaid_leave"]["days"] == 3
    assert det["absence"]["days"] == 1
    assert det["advance"]["amount"] == 100000
    c("payroll.approve", month="2026-11")
    got = c("records.get", kind="advances", id=adv["id"])
    assert got["remaining"] == 900000
    assert c.err("payroll.generate", month="2026-11")["code"] == "approved"
    c("payroll.reopen", month="2026-11")
    assert c("records.get", kind="advances", id=adv["id"])["remaining"] == 1000000


def test_leave_balance_overlap_and_over(c):
    e = emp(c, hire_date="2020-01-01", start_date="2020-01-01")
    y = date.today().year
    b = c("leave.balance", employee_id=e["id"], year=y)
    assert b["ordinary"]["entitled"] == min(180, 36 * (y - 2020)) + 36 or b["ordinary"]["entitled"] > 36
    c("records.save", kind="leaves", record={"employee_id": e["id"], "leave_type": "sick", "start_date": f"{y}-02-01",
                                             "end_date": f"{y}-02-10", "status": "approved"})
    assert c.err("records.save", kind="leaves", record={"employee_id": e["id"], "leave_type": "ordinary",
                                                        "start_date": f"{y}-02-05", "end_date": f"{y}-02-06"})["code"] == "overlap"
    err = c.err("records.save", kind="leaves", record={"employee_id": e["id"], "leave_type": "sick", "start_date": f"{y}-03-01",
                                                      "end_date": f"{y}-04-15", "status": "approved"})
    assert err["code"] == "over_balance" and err["data"]["remaining"] == 20
    r = c("records.save", kind="leaves", force=True, record={"employee_id": e["id"], "leave_type": "sick",
                                                              "start_date": f"{y}-03-01", "end_date": f"{y}-04-15", "status": "approved"})
    assert r["warnings"][0]["code"] == "over_balance"


def test_promotion_applies_to_employee(c):
    e = emp(c, grade=7, stage=3)
    p = c("records.save", kind="promotions", record={"employee_id": e["id"], "kind": "bonus", "date": "2026-06-01"})
    assert (p["from_stage"], p["to_stage"]) == (3, 4)
    e2 = c("records.get", kind="employees", id=e["id"])
    assert e2["stage"] == 4 and e2["last_bonus_date"] == "2026-06-01" and e2["nominal_salary"] == 296000 + 3 * 6000
    p = c("records.save", kind="promotions", record={"employee_id": e["id"], "kind": "promotion", "date": "2026-07-01"})
    e3 = c("records.get", kind="employees", id=e["id"])
    assert (e3["grade"], e3["stage"]) == (6, 1)
    assert c("payroll.log", employee_id=e["id"])


def test_career_thanks_shortens(c):
    e = emp(c, last_bonus_date="2026-01-15", last_promotion_date="2024-01-15")
    before = c("career.of", employee_id=e["id"])["nextBonus"]
    c("records.save", kind="recognition", record={"employee_id": e["id"], "kind": "thanks", "date": "2026-03-01", "seniority_months": 1})
    after = c("career.of", employee_id=e["id"])["nextBonus"]
    assert before == "2027-01-15" and after == "2026-12-15"
    assert add_months(date(2024, 1, 31), 1) == date(2024, 2, 29)
    s = service_length(date(2020, 5, 20), date(2026, 12, 4))
    assert (s["years"], s["months"], s["days"]) == (6, 6, 14)


def test_documents_links_files_and_archive(c, tmp_path):
    e = emp(c)
    d1 = c("records.save", kind="documents", record={"doc_no": "123", "doc_date": "2026-05-01", "direction": "incoming",
                                                     "doc_type": "thanks", "subject": "شكر وتقدير", "employee_id": e["id"]})
    assert c.err("records.save", kind="documents", record={"doc_no": "123", "doc_date": "2026-09-01", "direction": "incoming",
                                                           "doc_type": "other", "subject": "x"})["code"] == "confirm_duplicate"
    d2 = c("records.save", kind="documents", record={"doc_no": "124", "doc_date": "2026-05-03", "direction": "outgoing",
                                                     "doc_type": "other", "subject": "رد", "related_doc_id": d1["id"]})
    c("records.save", kind="recognition", record={"employee_id": e["id"], "kind": "thanks", "date": "2026-05-01", "doc_id": d1["id"]})
    linked = c("records.get", kind="documents", id=d1["id"])["linked"]
    assert {x["kind"] for x in linked} == {"documents", "recognition"}
    f = c("files.addData", entity="documents", entity_id=d2["id"], name="كتاب.pdf", data=base64.b64encode(b"%PDF-1.4 x").decode())
    assert c("records.get", kind="documents", id=d2["id"])["attachments"] == 1
    assert c.err("files.addData", entity="documents", entity_id=d2["id"], name="x.exe", data="AA==")["code"] == "unsupported_file"
    res = c("archive.search", q="شكر")
    assert any(r["kind"] == "documents" for r in res) and any(r["kind"] == "recognition" for r in res)
    assert c("archive.search", q="123")[0]["doc_no"] == "123"
    c("files.remove", id=f["id"])
    prof = c("employees.profile", id=e["id"])
    assert prof["counts"]["recognition"] == 1 and prof["counts"]["documents"] == 1


def test_reports_and_exports(demo, tmp_path):
    c = demo
    names = [r["name"] for r in c("reports.list")]
    for n in names:
        out = c("reports.run", name=n, params={})
        assert "rows" in out and "columns" in out
    for fmt in ("xlsx", "pdf"):
        p = tmp_path / f"payroll.{fmt}"
        s = c.wait(c("reports.export", name="payroll", params={}, format=fmt, lang="ar", path=str(p)))
        assert s["status"] == "done", s
        assert p.stat().st_size > 1000
    emp_id = c("records.list", kind="employees", limit=1)["rows"][0]["id"]
    s = c.wait(c("reports.export", name="employee_file", params={"employee_id": emp_id}, format="pdf", lang="ar"))
    assert s["status"] == "done", s
    assert base64.b64decode(s["result"]["data"])[:4] == b"%PDF"
    s = c.wait(c("reports.exportKind", kind="documents", format="xlsx"))
    assert s["status"] == "done", s
    s = c.wait(c("templates.pdf", id=c("templates.list")["templates"][0]["id"], employee_id=emp_id))
    assert s["status"] == "done", s


def test_dashboard_and_search(demo):
    c = demo
    d = c("app.dashboard")
    assert d["employees"]["active"] == 26 and d["payroll"]["totals"]["net"] > 0
    assert d["upcoming"] is not None and "pendingLeaves" in d
    assert isinstance(c("app.navBadges"), dict)
    assert c("app.search", q="علي") or c("app.search", q="محمد")
    assert c("career.due", within_days=400)


def test_import_excel(c, tmp_path):
    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.append(["الاسم الكامل", "الشهادة", "العنوان الوظيفي", "الدرجة", "المرحلة", "تاريخ التعيين", "الدوام"])
    ws.append(["سارة كاظم علي", "بكالوريوس", "محاسب", 7, 2, date(2019, 1, 5), "صباحي ومسائي"])
    ws.append(["", "", "", "", "", "", ""])
    ws.append(["حسن", "ماجستير", "مدرس مساعد", 99, 1, "2020-01-01", ""])
    p = tmp_path / "e.xlsx"
    wb.save(p)
    prev = c("employees.importPreview", path=str(p), name="e.xlsx")
    assert prev["total"] == 2 and prev["ok"] == 1
    assert prev["rows"][0]["record"]["degree"] == "bachelor" and prev["rows"][0]["record"]["shift"] == "both"
    res = c("employees.importCommit", rows=[r for r in prev["rows"] if not r["error"]])
    assert res["added"] == 1


def test_backup_restore(demo, tmp_path):
    c = demo
    p = tmp_path / "b.zip"
    s = c.wait(c("backup.create", path=str(p)))
    assert s["status"] == "done", s
    n = c("records.list", kind="employees")["total"]
    ids = [r["id"] for r in c("records.list", kind="employees")["rows"]]
    c("records.purge", kind="employees", ids=ids)  # only deleted ones -> nothing
    c("records.delete", kind="employees", ids=ids)
    assert c("records.list", kind="employees")["total"] == 0
    r = c("backup.restore", path=str(p))
    assert not r["signedOut"]
    assert c("records.list", kind="employees")["total"] == n
    assert c.err("backup.restore", data=base64.b64encode(b"nope").decode())["code"] == "bad_backup"


def test_rules_edit(c):
    r = c("rules.save", rules={"payroll": {"eveningPct": 60}})
    assert r["payroll"]["eveningPct"] == 60 and r["payroll"]["retirementPct"] == 10
    e = emp(c, shift="evening")
    run = c("payroll.generate", month="2026-10")
    assert run["lines"][0]["nominal"] == round(296000 * 0.6)
    c("rules.reset", section="payroll")
    assert c("rules.get")["payroll"]["eveningPct"] == 50


def test_single_local_user_needs_no_sign_in(tmp_path):
    from unistaff.rpc.server import Dispatcher
    d = Dispatcher(tmp_path)
    st = d.handle({"id": 1, "method": "auth.status", "params": {}})["result"]
    assert st["needsSetup"] is False and st["user"]["role"] == "admin"
    # any call works straight away, and is audited under the local owner
    r = d.handle({"id": 2, "method": "records.save", "params": {"kind": "employees", "record": {"full_name": "موظف تجريبي", "degree": "bachelor", "job_title": "مهندس"}}})
    assert "result" in r, r
    log = d.handle({"id": 3, "method": "audit.list", "params": {}})["result"]
    assert log["rows"][0]["username"] == "owner"
    # the owner account has no usable password
    assert "error" in d.handle({"id": 4, "method": "auth.login", "params": {"username": "owner", "password": ""}})


def test_rule_toggles_custom_rules_and_hours(c):
    e = emp(c)
    c("rules.save", rules={"payroll": {"workMinutesPerDay": 480}})
    assert c("rules.get")["payroll"]["workHoursPerDay"] == 8  # older minutes setting carried over as hours
    c("rules.save", rules={"payroll": {
        "enabled": {"marital": False, "retirement": False},
        "customRules": [{"id": "r1", "name": "خطورة", "type": "allowance", "mode": "pct", "value": 10, "degrees": ["bachelor"],
                         "shift": "both", "enabled": True},
                        {"id": "r2", "name": "نقابة", "type": "deduction", "mode": "fixed", "value": 5000, "degrees": [],
                         "shift": "morning", "enabled": True},
                        {"id": "r3", "name": "معطلة", "type": "allowance", "mode": "fixed", "value": 999, "degrees": [],
                         "shift": "both", "enabled": False}]}})
    c("payroll.generate", month="2026-01")
    ln = c("payroll.get", month="2026-01")["lines"][0]
    codes = {(d["code"], d.get("name")) for d in ln["detail"]}
    assert ("marital", None) not in codes and ("retirement", None) not in codes
    assert ("rule", "خطورة") in codes and ("rule", "نقابة") in codes and ("rule", "معطلة") not in codes
    assert next(d for d in ln["detail"] if d.get("name") == "خطورة")["amount"] == round(e["nominal_salary"] * 0.1)
    assert c.err("rules.save", rules={"payroll": {"customRules": [{"name": "", "type": "allowance", "mode": "fixed"}]}})["code"] == "invalid"
    # evening shift for any degree when allowed
    c("rules.save", rules={"payroll": {"eveningAnyDegree": True}})
    m = emp(c, full_name="سارة", degree="master", shift="both", evening_salary=150000)
    assert m["shift"] == "both"
    # salary scale off: nominal salary is not filled from the scale
    c("rules.save", rules={"payroll": {"enabled": {"salaryScale": False}}})
    assert emp(c, full_name="حسن")["nominal_salary"] is None


def test_scan_papers_and_photo(c, monkeypatch):
    import base64, io
    from PIL import Image
    monkeypatch.setenv("UNISTAFF_FAKE_SCANNER", "1")
    e = emp(c)
    dev = c("scan.devices")[0]
    job = c("scan.acquire", device=dev["id"], source="feeder", dpi=100)
    import time
    for _ in range(100):
        st = c("job.status", id=job["id"])
        if st["status"] != "running":
            break
        time.sleep(0.05)
    pages = st["result"]["pages"]
    assert len(pages) == 3 and pages[0]["thumb"].startswith("data:image/jpeg")
    doc = c("records.save", kind="personal_docs", record={"employee_id": e["id"], "paper_type": "national_card", "paper_no": "123"})
    pdf = c("scan.build", pages=[{"id": p["id"], "rotate": 90 if i == 1 else 0} for i, p in enumerate(pages)], name="البطاقة")
    assert pdf["name"] == "البطاقة.pdf" and base64.b64decode(pdf["data"])[:4] == b"%PDF"
    c("files.addData", entity="personal_docs", entity_id=doc["id"], name=pdf["name"], data=pdf["data"])
    assert c("files.list", entity="personal_docs", entity_id=doc["id"])[0]["file_name"] == "البطاقة.pdf"
    assert c.err("scan.build", pages=[{"id": pages[0]["id"]}])["code"] == "not_found"  # pages are discarded after use
    buf = io.BytesIO()
    Image.new("RGB", (800, 600), "red").save(buf, "PNG")
    url = c("employees.setPhoto", id=e["id"], data=base64.b64encode(buf.getvalue()).decode())
    assert url.startswith("data:image/jpeg") and c("employees.profile", id=e["id"])["photo"] == url
    assert c.wait(c("reports.export", name="employee_file", params={"employee_id": e["id"]}, format="pdf", lang="ar"))["status"] == "done"
    c("employees.removePhoto", id=e["id"])
    assert c("employees.profile", id=e["id"])["photo"] is None


def test_fingerprint_excel_import(c, tmp_path):
    from openpyxl import Workbook
    a = emp(c, full_name="أحمد", fingerprint_id="7")
    b = emp(c, full_name="بسمة", emp_no="1002")
    z = emp(c, full_name="زيد", fingerprint_id="9")  # never punched: absent every day
    c("rules.save", rules={"attendance": {"morningStart": "08:00", "graceMinutes": 10, "absentAfterMinutes": 120, "weekend": [4, 5]}})
    wb = Workbook()
    ws = wb.active
    ws.append(["تقرير الحضور"])  # a title row above the header
    ws.append(["AC-No.", "Name", "Date", "Time"])
    for row in [("007", "Ahmed", "2026-11-01", "07:55"), ("007", "Ahmed", "2026-11-01", "14:02"),  # Sunday: on time
                ("007", "Ahmed", "2026-11-02", "08:40"),                                          # Monday: 40 min late
                ("1002", "Basma", "2026-11-01", "11:30"),                                         # 210 min: counts as absence
                ("1002", "Basma", "2026-11-02", "08:05"),
                ("55", "Unknown", "2026-11-02", "08:00")]:
        ws.append(row)
    p = tmp_path / "fp.xlsx"
    wb.save(p)
    r = c("attendance.fpPreview", path=str(p), name="fp.xlsx")
    assert r["days"] == ["2026-11-01", "2026-11-02"] and r["unmatched"][0]["fp_id"] == "55"
    st = {(x["employee_id"], x["date"]): x for x in r["rows"]}
    assert st[(a["id"], "2026-11-01")]["status"] == "present" and st[(a["id"], "2026-11-01")]["check_out"] == "14:02"
    assert st[(a["id"], "2026-11-02")]["status"] == "late" and st[(a["id"], "2026-11-02")]["late_minutes"] == 40
    assert st[(b["id"], "2026-11-01")]["status"] == "absent"
    assert st[(z["id"], "2026-11-02")]["status"] == "absent"
    assert r["summary"]["2026-11-02"] == {"present": 1, "late": 1, "absent": 1, "leave": 0}
    out = c("attendance.fpImport", rows=r["rows"], approved=True)
    assert out == {"added": 4, "skipped": 0}
    assert c("attendance.fpImport", rows=r["rows"])["skipped"] == 4
    late = c("records.list", kind="attendance", filters={"kind": "late"})["rows"][0]
    assert late["minutes"] == 40 and late["check_in"] == "08:40"
    c("attendance.fpLink", employee_id=b["id"], fingerprint_id="55")
    assert c.err("attendance.fpLink", employee_id=a["id"], fingerprint_id="55")["code"] == "duplicate"


def test_optional_pin_lock(tmp_path):
    from unistaff.rpc.server import Dispatcher
    d = Dispatcher(tmp_path)
    call = lambda m, **p: d.handle({"id": 1, "method": m, "params": p})  # noqa: E731
    assert call("lock.status")["result"]["enabled"] is False  # off by default
    assert "error" in call("lock.set", pin="12")  # too short
    call("lock.set", pin="2468", idleMinutes=5)
    assert call("lock.lock")["result"]["locked"] is True
    assert call("records.list", kind="employees")["error"]["code"] == "locked"
    assert call("lock.unlock", pin="1111")["error"]["code"] == "wrong_pin"
    assert call("lock.unlock", pin="2468")["result"]["locked"] is False
    assert "result" in call("records.list", kind="employees")
    # a fresh start with a PIN set starts locked
    d2 = Dispatcher(tmp_path)
    assert d2.handle({"id": 1, "method": "auth.status", "params": {}})["result"]["locked"] is True
    assert call("lock.clear", current="0000")["error"]["code"] == "wrong_pin"
    assert call("lock.clear", current="2468")["result"]["enabled"] is False


def test_monthly_summary_and_analytics(demo, tmp_path):
    c = demo
    from datetime import date
    m = date.today().strftime("%Y-%m")
    r = c("reports.run", name="monthly_summary", params={"month": m})
    items = {x["item"]: x["value"] for x in r["rows"]}
    assert items["ms_active"] > 0 and "net" in items and "absence_days" in items
    assert c.wait(c("reports.export", name="monthly_summary", params={"month": m}, format="pdf", lang="ar", path=str(tmp_path / "s.pdf")))["status"] == "done"
    a = c("reports.analytics")
    assert len(a["months"]) == 12 and len(a["payroll"]) == 12 and sum(x["n"] for x in a["age"]) > 0
