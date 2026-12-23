"""Behaviours that were wrong once: each test describes what the user would have seen."""
import base64
import json
import threading
import urllib.error
import urllib.request
import zipfile
from datetime import date

import pytest
from test_workflow import emp

from unistaff.services.career import service_length


def advance(c, e, **kw):
    return c("records.save", kind="advances", record={"employee_id": e["id"], "amount": 200000, "date": "2026-10-01", "installment": 100000,
                                                       "start_month": "2026-10", **kw})


def leave(c, e, a, b, status="approved", kind="ordinary", **kw):
    return c("records.save", kind="leaves", record={"employee_id": e["id"], "leave_type": kind, "start_date": a, "end_date": b, "status": status}, **kw)


# ------------------------------------------------------------------ payroll and advances
def test_advance_repays_only_what_the_salary_can_hold(c):
    e = emp(c, nominal_salary=100000, grade=None, stage=None, marital_status="single", children_count=0)
    a = advance(c, e, amount=1000000, installment=500000, fine_type="fixed", fine_value=10000)
    ln = c("payroll.generate", month="2026-10")["lines"][0]
    c("payroll.approve", month="2026-10")
    taken = next(d["amount"] for d in ln["detail"] if d["code"] == "advance")
    assert ln["net"] == 0 and sum(d["amount"] for d in ln["detail"] if d["type"] == "deduction") == ln["deductions"]
    assert c("records.get", kind="advances", id=a["id"])["paid"] == taken == 135000  # 145,000 less the retirement deduction
    # the rest is overdue the month after
    nov = c("payroll.generate", month="2026-11")["lines"][0]
    assert next(d["arrears"] for d in nov["detail"] if d["code"] == "advance") == 365000


def test_payment_by_hand_is_not_taken_again(c):
    e = emp(c)
    a = advance(c, e)
    pay = {"advance_id": a["id"], "employee_id": e["id"], "date": "2026-10-05", "month": "2026-10"}
    c("records.save", kind="advance_payments", record={**pay, "amount": 60000})
    ln = c("payroll.generate", month="2026-10")["lines"][0]
    assert next(d["amount"] for d in ln["detail"] if d["code"] == "advance") == 40000
    c("payroll.approve", month="2026-10")
    assert c("records.get", kind="advances", id=a["id"])["remaining"] == 100000
    # approved months still calculate to the same salary in the employee's file
    lines = c("payroll.preview", employee_id=e["id"], month="2026-10")
    assert lines[0]["net"] == ln["net"]


def test_payroll_installment_is_locked_until_reopened(c):
    e = emp(c)
    advance(c, e)
    c("payroll.generate", month="2026-10")
    c("payroll.approve", month="2026-10")
    p = c("records.list", kind="advance_payments")["rows"][0]
    assert c.err("records.delete", kind="advance_payments", ids=[p["id"]])["code"] == "approved"
    assert c.err("records.save", kind="advance_payments", record={**p, "amount": 1})["code"] == "approved"
    c("payroll.reopen", month="2026-10")
    assert c("records.list", kind="advance_payments")["total"] == 0


def test_a_changed_draft_cannot_be_approved(c):
    e = emp(c)
    c("payroll.generate", month="2026-10")
    assert c("payroll.get", month="2026-10")["changed"] == 0
    leave(c, e, "2026-10-05", "2026-10-06", kind="unpaid")
    assert c("payroll.get", month="2026-10")["changed"] == 1
    assert c.err("payroll.approve", month="2026-10")["code"] == "payroll_changed"
    c("payroll.generate", month="2026-10")
    assert c("payroll.approve", month="2026-10")["run"]["status"] == "approved"


def test_nobody_is_paid_before_starting_work(c):
    emp(c, hire_date="2026-06-01", start_date="2026-06-15")
    assert c("payroll.generate", month="2026-05")["lines"] == []
    assert len(c("payroll.generate", month="2026-06")["lines"]) == 1


def test_payroll_report_total_follows_the_shift(c):
    emp(c, shift="both", evening_salary=100000)
    c("payroll.generate", month="2026-10")
    r = c("reports.run", name="payroll", params={"month": "2026-10", "shift": "evening"})
    assert r["totals"]["net"] == sum(x["net"] for x in r["rows"]) == 100000


def test_unpaid_leave_is_deducted_once(c):
    e = emp(c)
    c("rules.save", rules={"leave": {"limitEnabled": True, "limitDays": 0, "limitTypes": ["unpaid", "ordinary"]}})
    leave(c, e, "2026-10-05", "2026-10-06", kind="unpaid")
    codes = lambda m: [d["code"] for d in c("payroll.generate", month=m)["lines"][0]["detail"]]  # noqa: E731
    assert "unpaid_leave" in codes("2026-10") and "leave_excess" not in codes("2026-11")


# ------------------------------------------------------------------ leave
def test_rejected_leave_cannot_come_back_over_another(c):
    e = emp(c)
    a = leave(c, e, "2026-02-01", "2026-02-05", "rejected")
    b = leave(c, e, "2026-02-03", "2026-02-04")
    assert c.err("leave.decide", id=a["id"], status="approved")["code"] == "overlap"
    c("records.delete", kind="leaves", ids=[b["id"]])
    assert c("leave.decide", id=a["id"], status="approved")["status"] == "approved"
    assert c.err("records.restore", kind="leaves", ids=[b["id"]])["code"] == "overlap"
    assert c.err("leave.resume", id=a["id"], on="2026-01-01")["code"] == "not_started"


def test_hourly_leave_and_full_days(c):
    e = emp(c)
    leave(c, e, "2026-02-01", "2026-02-05")
    hourly = {"employee_id": e["id"], "leave_type": "hourly", "status": "approved"}
    assert c.err("records.save", kind="leaves", record={**hourly, "start_date": "2026-02-02"})["code"] == "overlap"
    for _ in range(2):  # twice in one day is allowed
        c("records.save", kind="leaves", record={**hourly, "start_date": "2026-02-10"})


def test_leave_over_new_year_uses_both_balances(c):
    e = emp(c, hire_date="2026-12-01", start_date="2026-12-01")  # 3 days for 2026
    assert leave(c, e, "2026-12-30", "2027-01-10")["days"] == 12
    err = c.err("records.save", kind="leaves", record={"employee_id": e["id"], "leave_type": "ordinary", "start_date": "2026-12-20",
                                                       "end_date": "2026-12-25"})
    assert err["code"] == "over_balance" and err["data"]["year"] == 2026


def test_duplicate_leave_moves_after_the_original(c):
    e = emp(c)
    a = leave(c, e, "2026-02-01", "2026-02-05")
    b = c("records.duplicate", kind="leaves", id=a["id"])
    assert (b["start_date"], b["end_date"], b["status"]) == ("2026-02-06", "2026-02-10", "pending")


# ------------------------------------------------------------------ career
def test_old_promotion_entered_later_is_history_only(c):
    e = emp(c, last_promotion_date="2025-01-01", last_bonus_date="2025-06-01")
    p = c("records.save", kind="promotions", record={"employee_id": e["id"], "kind": "promotion", "date": "2018-01-01", "to_grade": 9, "to_stage": 1})
    x = c("records.get", kind="employees", id=e["id"])
    assert (x["grade"], x["last_promotion_date"]) == (7, "2025-01-01") and p["warnings"][0]["code"] == "older_promotion"


def test_promotion_does_not_invent_a_grade(c):
    e = emp(c, grade=None, stage=None)
    c("records.save", kind="promotions", record={"employee_id": e["id"], "kind": "promotion", "date": "2026-01-01"})
    assert c("records.get", kind="employees", id=e["id"])["grade"] is None
    assert c.err("records.save", kind="promotions", record={"employee_id": e["id"], "date": "2026-02-01", "to_grade": 40})["data"]["field"] == "to_grade"


def test_service_length_never_has_negative_days():
    s = service_length(date(2020, 1, 31), date(2026, 3, 1))
    assert (s["years"], s["months"], s["days"]) == (6, 1, 1)


def test_deleting_a_contract_moves_the_end_date_back(c):
    e = emp(c, employment_type="contract")
    k = lambda a, b: c("records.save", kind="contracts", record={"employee_id": e["id"], "start_date": a, "end_date": b})  # noqa: E731
    k("2025-01-01", "2025-12-31")
    b = k("2026-01-01", "2026-12-31")
    c("records.delete", kind="contracts", ids=[b["id"]])
    assert c("records.get", kind="employees", id=e["id"])["contract_end"] == "2025-12-31"


# ------------------------------------------------------------------ records
@pytest.mark.parametrize("kind,rec,field", [
    ("attendance", {"kind": "absence", "date": "2026-01-05", "days": -5}, "days"),
    ("advances", {"amount": 100, "date": "2026-10-01", "months": 2, "start_month": "2026-13"}, "start_month"),
    ("advances", {"amount": "nan", "date": "2026-10-01", "months": 2}, "amount"),
])
def test_impossible_values_are_refused(c, kind, rec, field):
    e = emp(c)
    err = c.err("records.save", kind=kind, record={"employee_id": e["id"], **rec})
    assert err["code"] == "invalid" and err["data"]["field"] == field


def test_identity_numbers_stay_unique(c):
    a = emp(c, emp_no="1", fingerprint_id="007", national_id="99")
    copy = c("records.duplicate", kind="employees", id=a["id"])
    assert copy["emp_no"] is copy["fingerprint_id"] is copy["national_id"] is None
    assert c.err("records.save", kind="employees", record={**copy, "fingerprint_id": "7"})["code"] == "duplicate"
    c("records.delete", kind="employees", ids=[a["id"]])
    emp(c, full_name="ب", emp_no="1")
    assert c.err("records.restore", kind="employees", ids=[a["id"]])["code"] == "duplicate"


def test_state_filter_and_empty_export(c):
    e = emp(c)
    for end in ("2020-01-01", None):
        c("records.save", kind="assignments", record={"employee_id": e["id"], "role": "committee", "start_date": "2019-01-01", "end_date": end})
    assert [c("records.list", kind="assignments", state=s)["total"] for s in ("", "active", "ended")] == [2, 1, 1]
    assert c("records.list", kind="assignments", ids=[])["total"] == 0


def test_search_takes_percent_and_underscore_literally(c):
    emp(c)
    assert c("records.list", kind="employees", q="%")["total"] == 0 and c("records.lookup", kind="employees", q="_") == []
    assert c("records.list", kind="employees", q="حسين")["total"] == 1


def test_purging_an_employee_removes_everything_of_theirs(c, tmp_path):
    e = emp(c)
    c("payroll.generate", month="2026-10")
    p = c("records.save", kind="personal_docs", record={"employee_id": e["id"], "paper_type": "cv"})
    d = c("records.save", kind="documents", record={"doc_no": "1", "doc_date": "2026-01-01", "subject": "x", "employee_id": e["id"]})
    c("files.addData", entity="personal_docs", entity_id=p["id"], name="cv.pdf", data=base64.b64encode(b"x").decode())
    c("records.delete", kind="employees", ids=[e["id"]])
    c("records.purge", kind="employees", ids=[e["id"]])
    assert not [f for f in (tmp_path / "files").rglob("*") if f.is_file()]
    assert c("records.list", kind="personal_docs")["total"] == 0 and c("records.get", kind="documents", id=d["id"])["employee_id"] is None
    assert len(c("payroll.get", month="2026-10")["lines"]) == 1  # past payroll is kept


def test_rules_keep_their_types(c):
    for bad in ({"alerts": {"promotionDays": None}}, {"payroll": {"retirementPct": "x"}}, {"attendance": {"morningStart": ""}}):
        assert c.err("rules.save", rules=bad)["code"] == "invalid"
    assert c("app.dashboard")["empty"]
    c("rules.save", rules=c("rules.get"))  # what the settings page sends back


# ------------------------------------------------------------------ files, import, backup, web bridge
def test_arabic_windows_csv_and_date_styles(c):
    text = "كشف الموظفين;;\r\nالاسم الكامل;الشهادة;تاريخ التعيين\r\nحسن كامل;بكالوريوس;5/3/1990\r\nحسن كامل;ماجستير;1991-02-01\r\n"
    prev = c("employees.importPreview", name="e.csv", data=base64.b64encode(text.encode("cp1256")).decode())
    assert [r["record"]["hire_date"] for r in prev["rows"]] == ["1990-03-05", "1991-02-01"]
    assert [r["duplicate"] for r in prev["rows"]] == [False, True] and prev["ok"] == 2


def test_fingerprint_prefers_the_device_id_and_skips_days_before_hiring(c):
    a = emp(c, full_name="أحمد", fingerprint_id="7", emp_no="2")
    b = emp(c, full_name="بسمة", emp_no="7001", hire_date="2026-11-02", start_date="2026-11-02", shift="both", evening_salary=1)
    text = "No.,AC-No.,Date,Time\r\n1,7,2026-11-01,08:00\r\n2,7,2026-11-02,08:00\r\n3,7001,2026-11-02,08:45\r\n4,2,2026-11-02,08:00\r\n"
    r = c("attendance.fpPreview", name="f.csv", data=base64.b64encode(text.encode()).decode())
    assert r["mapping"]["id"] == 1
    assert [u["fp_id"] for u in r["unmatched"]] == ["2"]  # someone else's device number, not أحمد's employee number
    assert [(x["employee_id"], x["date"]) for x in r["rows"]] == [(a["id"], "2026-11-01"), (a["id"], "2026-11-02"), (b["id"], "2026-11-02")]
    c("attendance.fpImport", rows=r["rows"], approved=True)
    late = c("records.list", kind="attendance")["rows"][0]
    assert late["minutes"] == 45 and late["shift"] == "morning"


def test_a_damaged_backup_leaves_the_data_alone(c, tmp_path):
    e = emp(c)
    p = tmp_path / "bad.zip"
    with zipfile.ZipFile(p, "w") as z:
        z.writestr("manifest.json", json.dumps({"magic": "unistaff-backup"}))
        z.writestr("unistaff.db", b"garbage" * 500)
    assert c.err("backup.restore", path=str(p))["code"] == "damaged_backup"
    assert c("records.get", kind="employees", id=e["id"])["full_name"] == e["full_name"]


def test_web_bridge_answers_this_computer_only(c):
    import socket

    from unistaff.rpc.server import serve_web
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    threading.Thread(target=serve_web, args=(c.d, "127.0.0.1", port, None), daemon=True).start()

    def post(**headers):
        req = urllib.request.Request(f"http://127.0.0.1:{port}/rpc", json.dumps({"id": 1, "method": "app.info"}).encode(), headers)
        for _ in range(50):
            try:
                return urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req, timeout=5).status
            except urllib.error.HTTPError as e:
                return e.code
            except urllib.error.URLError:
                threading.Event().wait(0.05)
    assert post() == 200 and post(Origin="http://localhost:1420") == 200
    assert post(Origin="https://example.com") == 403 and post(Host="evil.example") == 403
