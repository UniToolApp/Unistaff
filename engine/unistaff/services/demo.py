"""'Try an example': realistic sample data that walks every part of the system."""
from __future__ import annotations

import random
from datetime import date, timedelta

from ..rpc.server import Ctx, Job, ServiceError, rpc
from .audit import audit

FIRST_M = ["علي", "حسين", "محمد", "أحمد", "مصطفى", "حيدر", "عباس", "كرار", "زيد", "يوسف", "عمر", "مهدي", "سجاد", "أمير"]
FIRST_F = ["زينب", "فاطمة", "مريم", "نور", "سارة", "رقية", "هدى", "آيات", "دعاء", "شهد", "رسل", "ضحى"]
FATHER = ["جاسم", "كاظم", "عبد الله", "حسن", "صادق", "ناصر", "رحيم", "خليل", "عبد الأمير", "فاضل", "هادي", "ستار", "جبار", "قاسم"]
GRAND = ["محمد", "علي", "حسين", "عبود", "مهدي", "جواد", "سلمان", "عيسى", "جعفر", "كريم"]
MOTHERS = ["خديجة", "سعاد", "أمل", "سميرة", "ليلى", "بشرى", "وفاء", "نضال", "كوثر", "انتصار"]
TITLES = [("مدرس", "phd", 4), ("مدرس مساعد", "master", 6), ("أستاذ مساعد", "phd", 3), ("أستاذ", "phd", 2),
          ("مبرمج", "bachelor", 7), ("مهندس", "bachelor", 7), ("مساعد مبرمج", "diploma", 8), ("ملاحظ", "bachelor", 8),
          ("محاسب", "bachelor", 7), ("كاتب", "secondary", 9), ("مساعد مختبر", "diploma", 8), ("أمين مكتبة", "bachelor", 7)]
SPEC = {"phd": ["علوم الحاسوب", "الذكاء الاصطناعي", "شبكات الحاسوب", "أمنية المعلومات"],
        "master": ["علوم الحاسوب", "نظم المعلومات", "معالجة الصور"],
        "bachelor": ["علوم الحاسوب", "هندسة البرامجيات", "المحاسبة", "إدارة الأعمال"],
        "diploma": ["تقنيات الحاسوب", "تقنيات المختبرات"], "secondary": ["علمي"]}
DIVISIONS = [("شعبة الشؤون الإدارية", "وحدة الأفراد"), ("شعبة الشؤون العلمية", "وحدة الدراسات"), ("شعبة المختبرات", "مختبر الشبكات"),
             ("شعبة المختبرات", "مختبر البرمجيات"), ("شعبة الحسابات", "وحدة الرواتب"), ("شعبة الدراسات العليا", "وحدة التسجيل")]
UNIS = ["جامعة بغداد", "الجامعة التكنولوجية", "جامعة البصرة", "الجامعة المستنصرية", "جامعة الكوفة", "جامعة بابل"]
ISSUERS = ["عمادة الكلية", "رئاسة الجامعة", "رئاسة القسم", "وزارة التعليم العالي والبحث العلمي", "قسم الموارد البشرية"]


def _d(d: date) -> str:
    return d.isoformat()


@rpc("demo.create", perm=("admin", "write"))
def create(ctx: Ctx, employees: int = 26) -> dict:
    from .payroll import approve, generate
    from .records import save_record
    from .rules import get_rules, rules_save

    if ctx.db.val("SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL") > 0:
        raise ServiceError("not_empty", "Sample data can only be added to an empty system")

    def work(job: Job):
        rnd = random.Random(20261204)
        today = date.today()
        job.total = employees + 12
        if not get_rules(ctx)["org"].get("name"):
            rules_save(ctx, {"org": {"parent": "جامعة المثال", "name": "كلية العلوم", "department": "قسم علوم الحاسوب"}})

        def save(kind, rec, **kw):
            return save_record(ctx, kind, rec, force=True, **kw)

        emps = []
        for i in range(employees):
            female = rnd.random() < 0.42
            first = rnd.choice(FIRST_F if female else FIRST_M)
            name = f"{first} {rnd.choice(FATHER)} {rnd.choice(GRAND)}"
            title, degree, grade = TITLES[i % len(TITLES)]
            hire = date(rnd.randint(2004, 2022), rnd.randint(1, 12), rnd.randint(1, 28))
            div, unit = rnd.choice(DIVISIONS)
            shift = "morning"
            if degree == "bachelor":
                shift = rnd.choice(["morning", "both", "both", "evening"])
            etype = "contract" if i % 9 == 8 else "permanent"
            married = rnd.random() < 0.7
            rec = {
                "emp_no": f"{2400 + i}", "full_name": name, "mother_name": f"{rnd.choice(MOTHERS)} {rnd.choice(FATHER)}",
                "gender": "female" if female else "male", "birth_date": _d(date(hire.year - rnd.randint(23, 33), rnd.randint(1, 12), rnd.randint(1, 28))),
                "birth_place": rnd.choice(["بغداد", "البصرة", "النجف", "بابل", "كربلاء", "واسط"]),
                "national_id": f"1990{rnd.randint(10000000, 99999999)}", "marital_status": "married" if married else "single",
                "children_count": rnd.randint(0, 4) if married else 0, "phone": f"07{rnd.choice([7, 8, 5])}{rnd.randint(10000000, 99999999)}",
                "address": f"{rnd.choice(['بغداد', 'بغداد', 'بغداد'])} — {rnd.choice(['الكرادة', 'المنصور', 'زيونة', 'الأعظمية', 'الكاظمية', 'الدورة'])}",
                "degree": degree, "specialization": rnd.choice(SPEC.get(degree, ["عام"])), "university": rnd.choice(UNIS),
                "graduation_year": hire.year - rnd.randint(1, 4), "job_title": title, "grade": max(1, grade - (today.year - hire.year) // 6),
                "stage": rnd.randint(1, 6), "hire_date": _d(hire), "start_date": _d(hire + timedelta(days=rnd.randint(3, 20))),
                "department": "قسم علوم الحاسوب", "division": div, "unit": unit, "employment_type": etype, "status": "active", "shift": shift,
                "last_bonus_date": _d(today - timedelta(days=rnd.randint(20, 390))),
                "last_promotion_date": _d(today - timedelta(days=rnd.randint(300, 1500))),
            }
            if shift in ("evening", "both"):
                rec["evening_salary"] = rnd.choice([250000, 300000, 350000])
            if etype == "contract":
                rec["grade"], rec["stage"] = 10, 1
                rec["nominal_salary"] = 450000
            e = save("employees", rec)
            emps.append(e)
            job.step(1, "employees")
        ids = [e["id"] for e in emps]
        # documents
        docs = []
        dtypes = ["thanks", "assignment", "leave", "promotion", "bonus", "transfer", "confirmation", "mission", "notice", "appointment", "start"]
        for n in range(1, 41):
            dt = today - timedelta(days=rnd.randint(1, 300))
            t = rnd.choice(dtypes)
            emp = rnd.choice(ids)
            docs.append(save("documents", {
                "doc_no": f"{rnd.choice(['ق', 'ع', 'ش'])}/{rnd.randint(100, 9999)}", "doc_date": _d(dt),
                "direction": rnd.choice(["incoming", "incoming", "outgoing", "internal"]), "doc_type": t,
                "subject": {"thanks": "شكر وتقدير", "assignment": "تكليف إداري", "leave": "منح إجازة", "promotion": "ترفيع وظيفي",
                            "bonus": "منح علاوة سنوية", "transfer": "نقل خدمات", "confirmation": "تأييد استمرار بالخدمة",
                            "mission": "إيفاد للمشاركة في مؤتمر", "notice": "لفت نظر", "appointment": "أمر تعيين",
                            "start": "مباشرة بالعمل"}[t],
                "issuer": rnd.choice(ISSUERS), "recipient": "قسم علوم الحاسوب", "employee_id": emp,
                "status": "incomplete" if n % 7 == 0 else "complete"}))
        job.step(1, "documents")
        def doc_of(t):
            c = [d for d in docs if d["doc_type"] == t]
            return rnd.choice(c)["id"] if c else None
        # assignments
        roles = [("division_head", "شعبة الشؤون الإدارية"), ("unit_head", "وحدة الرواتب"), ("rapporteur", "قسم علوم الحاسوب"),
                 ("lab_head", "مختبر الشبكات"), ("lab_head", "مختبر البرمجيات"), ("committee", "لجنة الامتحانات"), ("committee", "لجنة الجرد")]
        for r, u in roles:
            st = today - timedelta(days=rnd.randint(200, 700))
            end = today + timedelta(days=rnd.choice([12, 25, 90, 200, -30]))
            save("assignments", {"employee_id": rnd.choice(ids), "role": r, "unit_name": u, "start_date": _d(st), "end_date": _d(end),
                                 "issuer": rnd.choice(ISSUERS[:3]), "doc_id": doc_of("assignment")})
        job.step(1, "assignments")
        # leaves
        for _ in range(30):
            emp = rnd.choice(ids)
            st = today - timedelta(days=rnd.randint(-20, 330))
            lt = rnd.choice(["ordinary", "ordinary", "ordinary", "sick", "special", "unpaid"])
            ln = rnd.randint(1, 5 if lt != "unpaid" else 3)
            status = "pending" if st > today else "approved"
            try:
                save("leaves", {"employee_id": emp, "leave_type": lt, "start_date": _d(st), "end_date": _d(st + timedelta(days=ln - 1)),
                                "request_date": _d(st - timedelta(days=3)), "status": status, "approved_by": "رئيس القسم" if status == "approved" else None,
                                "resumed_date": _d(st + timedelta(days=ln)) if status == "approved" and st + timedelta(days=ln) <= today else None,
                                "doc_id": doc_of("leave")})
            except ServiceError:
                pass
        job.step(1, "leaves")
        # attendance this and last month
        for _ in range(26):
            dd = today - timedelta(days=rnd.randint(0, 50))
            k = rnd.choice(["absence", "late", "late", "late", "interruption"])
            save("attendance", {"employee_id": rnd.choice(ids), "kind": k, "date": _d(dd), "days": 1 if k != "late" else None,
                                "minutes": rnd.choice([15, 30, 45, 60]) if k == "late" else None, "approved": rnd.random() < 0.5})
        job.step(1, "attendance")
        # recognition
        for _ in range(22):
            k = rnd.choice(["thanks", "thanks", "thanks", "appreciation", "praise", "notice", "warning"])
            save("recognition", {"employee_id": rnd.choice(ids), "kind": k, "date": _d(today - timedelta(days=rnd.randint(5, 700))),
                                 "issuer": rnd.choice(ISSUERS), "reason": "جهود متميزة في إنجاز العمل" if k in ("thanks", "appreciation", "praise")
                                 else "التأخر عن الدوام الرسمي", "seniority_months": 1 if k == "thanks" else 0,
                                 "doc_id": doc_of("thanks" if k in ("thanks", "appreciation", "praise") else "notice")})
        job.step(1, "recognition")
        # promotions history (not applied: the employees already carry the result)
        for _ in range(14):
            emp = rnd.choice(emps)
            save("promotions", {"employee_id": emp["id"], "kind": rnd.choice(["bonus", "bonus", "promotion"]),
                                "date": _d(today - timedelta(days=rnd.randint(400, 1600)))}, apply=False)
        save("transfers", {"employee_id": rnd.choice(ids), "kind": "transfer", "from_entity": "كلية التربية", "to_entity": "كلية العلوم",
                           "order_date": _d(today - timedelta(days=500)), "start_date": _d(today - timedelta(days=490)), "doc_id": doc_of("transfer")},
             apply=False)
        save("transfers", {"employee_id": rnd.choice(ids), "kind": "secondment", "from_entity": "قسم الكيمياء", "to_entity": "قسم علوم الحاسوب",
                           "order_date": _d(today - timedelta(days=120)), "start_date": _d(today - timedelta(days=110))}, apply=False)
        job.step(1, "career")
        for _ in range(12):
            st = today - timedelta(days=rnd.randint(10, 600))
            k = rnd.choice(["course", "workshop", "conference", "mission"])
            save("training", {"employee_id": rnd.choice(ids), "kind": k,
                              "title": rnd.choice(["تطوير التطبيقات الحديثة", "أمن الشبكات", "الحوكمة الإلكترونية", "المؤتمر العلمي الدولي للحوسبة",
                                                   "طرائق التدريس الحديثة"]),
                              "host": rnd.choice(["مركز الحاسبة الإلكترونية", "رئاسة الجامعة", "جامعة القاهرة", "مركز التعليم المستمر"]),
                              "location": rnd.choice(["بغداد", "أربيل", "القاهرة", "عمّان"]), "start_date": _d(st),
                              "end_date": _d(st + timedelta(days=rnd.randint(0, 6))), "result": "اجتاز بنجاح", "doc_id": doc_of("mission")})
        year = today.year - 1
        for e in emps:
            sc = rnd.randint(68, 99)
            save("evaluations", {"employee_id": e["id"], "year": year, "score": sc,
                                 "grade": "excellent" if sc >= 90 else "very_good" if sc >= 80 else "good" if sc >= 70 else "fair",
                                 "evaluator": "رئيس القسم"})
        job.step(1, "evaluations")
        for e in emps:
            if e["employment_type"] == "contract":
                save("contracts", {"employee_id": e["id"], "contract_no": f"ع/{rnd.randint(10, 99)}",
                                   "start_date": _d(today - timedelta(days=340)), "end_date": _d(today + timedelta(days=rnd.choice([18, 25, 140]))),
                                   "salary": e["nominal_salary"]})
        for _ in range(8):
            save("assets", {"employee_id": rnd.choice(ids), "item": rnd.choice(["حاسوب محمول Dell", "طابعة HP", "جهاز عرض", "مفاتيح المختبر"]),
                            "serial_no": f"SN-{rnd.randint(10000, 99999)}", "delivered_date": _d(today - timedelta(days=rnd.randint(30, 800))),
                            "condition": "جيدة"})
        tasks = ["إعداد جدول الامتحانات", "جرد موجودات المختبر", "تحديث قاعدة بيانات الطلبة", "إعداد التقرير السنوي", "متابعة كتب الترقيات",
                 "تنظيم ورشة عمل", "مراجعة ملفات التقاعد"]
        for i, t in enumerate(tasks):
            save("tasks", {"title": t, "employee_id": rnd.choice(ids), "owner": "رئيس القسم", "due_date": _d(today + timedelta(days=rnd.randint(-10, 20))),
                           "priority": rnd.choice(["low", "medium", "high", "urgent"]), "status": rnd.choice(["open", "in_progress", "done"]) if i else "open"})
        job.step(1, "tasks")
        # finance
        for e in rnd.sample(emps, 6):
            save("payroll_items", {"employee_id": e["id"], "item_type": "allowance", "name": "مخصصات منصب", "amount": 100000, "recurring": True,
                                   "shift": "morning"})
        for e in rnd.sample(emps, 3):
            save("payroll_items", {"employee_id": e["id"], "item_type": "reward", "name": "مكافأة لجنة", "amount": 75000, "recurring": False,
                                   "month": today.strftime("%Y-%m"), "shift": "morning"})
        e = rnd.choice(emps)
        save("payroll_items", {"employee_id": e["id"], "item_type": "salary_cut", "name": "قطع راتب بقرار لجنة", "percent": 10,
                               "recurring": False, "month": today.strftime("%Y-%m"), "shift": "morning"})
        for e in rnd.sample(emps, 4):
            amt = rnd.choice([1000000, 1500000, 2000000])
            save("advances", {"employee_id": e["id"], "amount": amt, "date": _d(today - timedelta(days=rnd.randint(40, 200))),
                              "installment": amt / 10})
        job.step(1, "finance")
        prev = (today.replace(day=1) - timedelta(days=1)).strftime("%Y-%m")
        generate(ctx, prev)
        approve(ctx, prev)
        generate(ctx, today.strftime("%Y-%m"))
        job.step(1, "payroll")
        audit(ctx, "demo", None, None, f"{employees} employees")
        return {"employees": len(emps), "documents": len(docs)}

    return ctx.start_job("demo", work)
