from test_workflow import emp


def ded(run, emp_id, code):
    return [d for ln in run["lines"] if ln["employee_id"] == emp_id for d in ln["detail"] if d.get("code") == code]


def test_grade_is_optional_and_lists_remember(c):
    e = c("records.save", kind="employees", record={"full_name": "سارة  علي   حسن", "degree": "master", "job_title": "باحث علمي",
                                                    "specialization": "الكيمياء", "university": "جامعة بغداد", "department": "قسم الكيمياء"})
    assert e["grade"] is None and e["nominal_salary"] is None
    assert e["full_name"] == "سارة علي حسن"  # one space between words
    lists = c("lists.get")
    assert "باحث علمي" in lists["job_title"] and "جامعة بغداد" in lists["university"] and "قسم الكيمياء" in lists["department"]
    c("lists.add", key="university", value="جامعة البصرة")
    assert "جامعة البصرة" in c("employees.departments")["university"]
    c("lists.remove", key="university", value="جامعة البصرة")
    assert "جامعة البصرة" not in c("lists.get")["university"]
    # a paper with a name typed by the user is kept for the next employee
    c("records.save", kind="personal_docs", record={"employee_id": e["id"], "paper_type": "أمر جامعي"})
    c("records.save", kind="personal_docs", record={"employee_id": e["id"], "paper_type": "residence_card"})
    assert c("lists.get")["paper_type"] == ["أمر جامعي"]
    assert c("career.of", employee_id=e["id"])["nextPromotion"] is None


def test_leave_limit_deducted_next_month(c):
    e = emp(c)
    c("rules.save", rules={"leave": {"limitEnabled": True, "limitDays": 2, "limitPeriod": "month", "limitTypes": ["ordinary"]}})
    c("records.save", kind="leaves", record={"employee_id": e["id"], "leave_type": "ordinary", "start_date": "2026-10-05",
                                             "end_date": "2026-10-09", "status": "approved"}, force=True)
    assert c("leave.usage", month="2026-10")["rows"][0]["excess"] == 3
    oct_run = c("payroll.generate", month="2026-10")
    assert not ded(oct_run, e["id"], "leave_excess")  # not in the same month
    nov = c("payroll.generate", month="2026-11")
    (d,) = ded(nov, e["id"], "leave_excess")
    assert d["days"] == 3 and d["month"] == "2026-10" and d["amount"] > 0
    c("rules.save", rules={"leave": {"excessMode": "fixed", "excessAmount": 10000}})
    (d,) = ded(c("payroll.generate", month="2026-11"), e["id"], "leave_excess")
    assert d["amount"] == 30000


def test_hourly_leave_three_make_a_day(c):
    e = emp(c)
    for day in ("2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04"):
        r = c("records.save", kind="leaves", record={"employee_id": e["id"], "leave_type": "hourly", "start_date": day, "hours": 2,
                                                     "status": "approved"})
        assert r["days"] == 0 and r["end_date"] == day
    u = c("leave.usage", month="2026-10")["rows"][0]
    assert u["hourly"] == 4 and u["hourlyDays"] == 1 and u["hourlyLeft"] == 1
    (d,) = ded(c("payroll.generate", month="2026-11"), e["id"], "hourly_leave")
    assert d["days"] == 1 and d["count"] == 4
    # two more in November: with the one left from October that is another day
    for day in ("2026-11-02", "2026-11-03"):
        c("records.save", kind="leaves", record={"employee_id": e["id"], "leave_type": "hourly", "start_date": day, "status": "approved"})
    assert c("leave.usage", month="2026-11")["rows"][0]["hourlyDays"] == 1
    c("rules.save", rules={"leave": {"hourlyMode": "amount", "hourlyAmount": 5000}})
    (d,) = ded(c("payroll.generate", month="2026-12"), e["id"], "hourly_leave")
    assert d["amount"] == 10000
    # ordinary leave still needs an end date
    assert c.err("records.save", kind="leaves", record={"employee_id": e["id"], "leave_type": "ordinary",
                                                         "start_date": "2026-12-01"})["data"]["field"] == "end_date"


def test_advance_over_months_with_late_fine(c):
    e = emp(c, nominal_salary=900000)  # enough salary to hold two installments and the fine
    a = c("records.save", kind="advances", record={"employee_id": e["id"], "amount": 1000000, "date": "2026-09-15", "months": 4,
                                                   "start_month": "2026-09", "fine_type": "fixed", "fine_value": 15000})
    assert a["installment"] == 250000 and a["months"] == 4
    sep = c("payroll.generate", month="2026-09")
    assert ded(sep, e["id"], "advance")[0]["amount"] == 250000 and not ded(sep, e["id"], "advance_fine")
    c("payroll.approve", month="2026-09")
    # October's payroll is never approved: in November the missed installment is taken with a fine
    nov = c("payroll.generate", month="2026-11")
    (inst,) = ded(nov, e["id"], "advance")
    (fine,) = ded(nov, e["id"], "advance_fine")
    assert inst["amount"] == 500000 and inst["arrears"] == 250000 and fine["amount"] == 15000
    row = c("records.list", kind="advances")["rows"][0]
    assert row["end_month"] == "2026-12"
    # by installment instead of months
    b = c("records.save", kind="advances", record={"employee_id": e["id"], "amount": 100000, "date": "2026-11-01", "installment": 30000})
    assert b["months"] == 4
    assert c.err("records.save", kind="advances", record={"employee_id": e["id"], "amount": 100000, "date": "2026-11-01"})["data"]["field"] == "months"


def test_report_exports_styled(c, tmp_path):
    from openpyxl import load_workbook
    emp(c)
    emp(c, full_name="زينب كاظم   حسين")
    out = tmp_path / "r.xlsx"
    assert c.wait(c("reports.export", name="employees_list", format="xlsx", lang="ar", path=str(out)))["status"] == "done"
    ws = load_workbook(out).active
    assert ws.sheet_view.rightToLeft
    assert ws["A1"].fill.fgColor.rgb.endswith("29559C")
    names = [ws.cell(row=r, column=c_).value for r in range(1, ws.max_row + 1) for c_ in range(1, ws.max_column + 1)]
    assert "زينب كاظم حسين" in names
    pdf = tmp_path / "r.pdf"
    assert c.wait(c("reports.export", name="employees_list", format="pdf", lang="ar", path=str(pdf)))["status"] == "done"
    assert pdf.read_bytes()[:4] == b"%PDF"
