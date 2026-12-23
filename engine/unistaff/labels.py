"""Arabic and English labels used in exports (Excel, PDF) and for matching import headers."""
from __future__ import annotations

FIELDS: dict[str, tuple[str, str]] = {
    "id": ("#", "#"),
    "emp_no": ("الرقم الوظيفي", "Employee no."), "full_name": ("الاسم الكامل", "Full name"), "mother_name": ("اسم الأم", "Mother's name"),
    "gender": ("الجنس", "Gender"), "birth_date": ("تاريخ الميلاد", "Birth date"), "birth_place": ("محل الولادة", "Birth place"),
    "national_id": ("الرقم الوطني", "National ID"), "marital_status": ("الحالة الزوجية", "Marital status"),
    "children_count": ("عدد الأطفال", "Children"), "phone": ("الهاتف", "Phone"), "email": ("البريد", "Email"), "address": ("العنوان", "Address"),
    "degree": ("الشهادة", "Degree"), "specialization": ("التخصص", "Specialization"), "university": ("الجامعة", "University"),
    "graduation_year": ("سنة التخرج", "Graduation year"), "job_title": ("العنوان الوظيفي", "Job title"), "grade": ("الدرجة", "Grade"),
    "stage": ("المرحلة", "Stage"), "hire_date": ("تاريخ التعيين", "Hire date"), "start_date": ("تاريخ المباشرة", "Start date"),
    "department": ("القسم", "Department"), "division": ("الشعبة", "Division"), "unit": ("الوحدة", "Unit"),
    "employment_type": ("نوع التوظيف", "Employment type"), "status": ("الحالة", "Status"), "shift": ("الدوام", "Shift"),
    "nominal_salary": ("الراتب الاسمي", "Nominal salary"), "evening_salary": ("راتب الدوام المسائي", "Evening salary"),
    "last_bonus_date": ("تاريخ آخر علاوة", "Last bonus"), "last_promotion_date": ("تاريخ آخر ترفيع", "Last promotion"),
    "contract_end": ("انتهاء العقد", "Contract end"), "retirement_date": ("تاريخ التقاعد", "Retirement date"), "notes": ("ملاحظات", "Notes"),
    "doc_no": ("رقم الكتاب", "Doc no."), "doc_date": ("تاريخ الكتاب", "Doc date"), "direction": ("الاتجاه", "Direction"),
    "doc_type": ("نوع الكتاب", "Type"), "subject": ("الموضوع", "Subject"), "issuer": ("الجهة المصدرة", "Issuer"),
    "recipient": ("الجهة المرسل إليها", "Recipient"), "employee_id": ("الموظف", "Employee"), "related_doc_id": ("كتاب مرتبط", "Related doc"),
    "doc_id": ("الكتاب الإداري", "Document"), "role": ("التكليف", "Role"), "unit_name": ("الجهة / الوحدة", "Unit"),
    "end_date": ("تاريخ الانتهاء", "End date"), "leave_type": ("نوع الإجازة", "Leave type"), "days": ("الأيام", "Days"),
    "request_date": ("تاريخ الطلب", "Request date"), "approved_by": ("الموافق", "Approved by"), "resumed_date": ("تاريخ المباشرة بعد الإجازة", "Resumed"),
    "kind": ("النوع", "Kind"), "date": ("التاريخ", "Date"), "minutes": ("الدقائق", "Minutes"), "approved": ("معتمد", "Approved"),
    "reason": ("السبب", "Reason"), "seniority_months": ("أشهر القدم", "Seniority months"), "lifted": ("مرفوعة", "Lifted"),
    "lifted_date": ("تاريخ الرفع", "Lifted on"), "lifted_doc": ("كتاب الرفع", "Lifting doc"), "from_grade": ("من درجة", "From grade"),
    "from_stage": ("من مرحلة", "From stage"), "to_grade": ("إلى درجة", "To grade"), "to_stage": ("إلى مرحلة", "To stage"),
    "old_salary": ("الراتب السابق", "Old salary"), "new_salary": ("الراتب الجديد", "New salary"), "from_entity": ("الجهة السابقة", "From"),
    "to_entity": ("الجهة الجديدة", "To"), "order_date": ("تاريخ الأمر", "Order date"), "title": ("العنوان", "Title"), "host": ("الجهة المستضيفة", "Host"),
    "location": ("المكان", "Location"), "result": ("النتيجة", "Result"), "year": ("السنة", "Year"), "score": ("الدرجة الرقمية", "Score"),
    "evaluator": ("المقيّم", "Evaluator"), "contract_no": ("رقم العقد", "Contract no."), "salary": ("الأجر", "Salary"),
    "file_status": ("حالة الملف", "File status"), "item": ("المادة", "Item"), "serial_no": ("الرقم التسلسلي", "Serial no."),
    "delivered_date": ("تاريخ التسليم", "Delivered"), "returned_date": ("تاريخ الاسترجاع", "Returned"), "condition": ("الحالة الفنية", "Condition"),
    "owner": ("المسؤول", "Owner"), "due_date": ("تاريخ التسليم", "Due date"), "priority": ("الأولوية", "Priority"),
    "item_type": ("النوع", "Type"), "name": ("البند", "Item"), "amount": ("المبلغ", "Amount"), "percent": ("النسبة %", "Percent"),
    "recurring": ("شهري متكرر", "Recurring"), "month": ("الشهر", "Month"), "installment": ("القسط الشهري", "Installment"),
    "start_month": ("شهر البدء", "Start month"), "advance_id": ("السلفة", "Advance"), "paid": ("المسدد", "Paid"), "remaining": ("المتبقي", "Remaining"),
    "nominal": ("الاسمي", "Nominal"), "allowances": ("المخصصات", "Allowances"), "rewards": ("المكافآت", "Rewards"), "gross": ("الإجمالي", "Gross"),
    "deductions": ("الاستقطاعات", "Deductions"), "net": ("الصافي", "Net"), "employee_name": ("الموظف", "Employee"), "n": ("العدد", "Count"),
    "k": ("البند", "Item"), "state": ("الحالة", "State"), "entitled": ("المستحق", "Entitled"), "used": ("المستخدم", "Used"),
    "pending": ("المعلق", "Pending"),
    "paper_type": ("نوع المستمسك", "Paper"), "paper_no": ("الرقم", "Number"), "issue_date": ("تاريخ الإصدار", "Issue date"),
    "expiry_date": ("تاريخ النفاذ", "Expiry date"), "fingerprint_id": ("رقم البصمة", "Fingerprint ID"),
    "check_in": ("وقت الحضور", "Check-in"), "check_out": ("وقت الانصراف", "Check-out"),
    "hours": ("عدد الساعات", "Hours"), "from_time": ("من الساعة", "From"), "to_time": ("إلى الساعة", "To"),
    "months": ("عدد الأشهر (الأقساط)", "Months (installments)"), "fine_type": ("غرامة التأخير", "Late fine"),
    "fine_value": ("قيمة الغرامة", "Fine value"), "end_month": ("شهر آخر قسط", "Last installment"), "overdue": ("المتأخر", "Overdue"),
}

OPTIONS: dict[str, tuple[str, str]] = {
    "male": ("ذكر", "Male"), "female": ("أنثى", "Female"), "single": ("أعزب", "Single"), "married": ("متزوج", "Married"),
    "divorced": ("مطلق", "Divorced"), "widowed": ("أرمل", "Widowed"),
    "primary": ("ابتدائية", "Primary"), "intermediate": ("متوسطة", "Intermediate"), "secondary": ("إعدادية", "Secondary"),
    "diploma": ("دبلوم", "Diploma"), "bachelor": ("بكالوريوس", "Bachelor's"), "higher_diploma": ("دبلوم عالي", "Higher diploma"),
    "master": ("ماجستير", "Master's"), "phd": ("دكتوراه", "PhD"),
    "active": ("مستمر", "Active"), "retired": ("متقاعد", "Retired"), "transferred": ("منقول", "Transferred"), "seconded": ("منسّب", "Seconded"),
    "suspended": ("موقوف", "Suspended"), "resigned": ("مستقيل", "Resigned"), "deceased": ("متوفى", "Deceased"),
    "permanent": ("ملاك دائم", "Permanent"), "contract": ("عقد", "Contract"), "daily": ("أجر يومي", "Daily wage"),
    "morning": ("صباحي", "Morning"), "evening": ("مسائي", "Evening"), "both": ("صباحي ومسائي", "Morning & evening"),
    "incoming": ("وارد", "Incoming"), "outgoing": ("صادر", "Outgoing"), "internal": ("داخلي", "Internal"),
    "appointment": ("أمر تعيين", "Appointment"), "start": ("مباشرة", "Start of work"), "release": ("انفكاك", "Release"),
    "assignment": ("تكليف إداري", "Assignment"), "thanks": ("شكر", "Thanks"), "appreciation": ("تقدير", "Appreciation"),
    "deterrence": ("ردع", "Deterrence"), "notice": ("تنبيه", "Notice"), "warning": ("إنذار", "Warning"), "transfer": ("نقل", "Transfer"),
    "secondment": ("تنسيب", "Secondment"), "promotion": ("ترفيع", "Promotion"), "bonus": ("علاوة", "Yearly bonus"),
    "confirmation": ("تأييد", "Confirmation"), "continuation": ("استمرار بالخدمة", "Continuation"), "salary_cut": ("قطع راتب", "Salary cut"),
    "leave": ("إجازة", "Leave"), "mission": ("إيفاد", "Mission"), "investigation": ("لجنة تحقيقية", "Investigation"), "other": ("أخرى", "Other"),
    "complete": ("مكتمل", "Complete"), "incomplete": ("غير مكتمل", "Incomplete"),
    "division_head": ("مسؤول شعبة", "Division head"), "unit_head": ("مسؤول وحدة", "Unit head"), "rapporteur": ("مقرر قسم", "Rapporteur"),
    "lab_head": ("مسؤول مختبر", "Lab head"), "committee": ("عضو لجنة", "Committee member"), "other_role": ("أخرى", "Other"),
    "ordinary": ("اعتيادية", "Ordinary"), "hourly": ("زمنية", "Hourly"), "sick": ("مرضية", "Sick"), "unpaid": ("بدون راتب", "Unpaid"), "special": ("خاصة", "Special"),
    "study": ("دراسية", "Study"), "maternity": ("أمومة", "Maternity"), "pending": ("بانتظار الموافقة", "Pending"),
    "approved": ("موافق عليها", "Approved"), "rejected": ("مرفوضة", "Rejected"),
    "absence": ("غياب", "Absence"), "late": ("تأخير", "Late"), "interruption": ("انقطاع", "Interruption"), "start_work": ("مباشرة", "Start"),
    "release_work": ("انفكاك", "Release"), "praise": ("تثمين", "Praise"), "penalty": ("عقوبة", "Penalty"),
    "course": ("دورة", "Course"), "workshop": ("ورشة", "Workshop"), "conference": ("مؤتمر", "Conference"),
    "excellent": ("امتياز", "Excellent"), "very_good": ("جيد جداً", "Very good"), "good": ("جيد", "Good"), "fair": ("متوسط", "Fair"),
    "weak": ("ضعيف", "Weak"), "preparing": ("قيد الإعداد", "Preparing"), "sent": ("مرسل", "Sent"), "completed": ("منجز", "Completed"),
    "low": ("منخفضة", "Low"), "medium": ("متوسطة", "Medium"), "high": ("عالية", "High"), "urgent": ("عاجلة", "Urgent"),
    "open": ("مفتوحة", "Open"), "in_progress": ("قيد التنفيذ", "In progress"), "done": ("منجزة", "Done"), "cancelled": ("ملغاة", "Cancelled"),
    "allowance": ("مخصصات", "Allowance"), "reward": ("مكافأة", "Reward"), "deduction": ("استقطاع", "Deduction"),
    "ended": ("منتهي", "Ended"),
    "none": ("بدون غرامة", "No fine"), "fixed": ("مبلغ ثابت عن كل شهر تأخير", "Fixed amount per late month"),
    "percent": ("نسبة من المبلغ المتأخر", "Percentage of the overdue amount"),
    "appointment_order": ("أمر التعيين", "Appointment order"), "start_order": ("أمر المباشرة", "Start-of-work order"),
    "national_card": ("البطاقة الوطنية الموحدة", "National ID card"), "civil_id": ("هوية الأحوال المدنية", "Civil ID"),
    "nationality_cert": ("شهادة الجنسية", "Nationality certificate"), "residence_card": ("بطاقة السكن", "Residence card"),
    "ration_card": ("البطاقة التموينية", "Ration card"), "passport": ("جواز السفر", "Passport"),
    "degree_cert": ("وثيقة التخرج", "Degree certificate"), "marriage_contract": ("عقد الزواج", "Marriage contract"),
    "birth_cert": ("شهادة الميلاد", "Birth certificate"), "medical_report": ("تقرير طبي", "Medical report"),
    "cv": ("السيرة الذاتية", "CV"), "other_paper": ("مستمسك آخر", "Other paper"),
}

KIND_TITLES: dict[str, tuple[str, str]] = {
    "employees": ("الموظفون", "Employees"), "documents": ("الكتب والأوامر", "Documents"), "assignments": ("التكليفات", "Assignments"),
    "leaves": ("الإجازات", "Leave"), "attendance": ("الدوام والغياب", "Attendance"), "recognition": ("الشكر والعقوبات", "Recognition"),
    "promotions": ("الترقيات والعلاوات", "Promotions"), "transfers": ("النقل والتنسيب", "Transfers"), "training": ("الدورات والإيفادات", "Training"),
    "evaluations": ("تقييم الأداء", "Evaluations"), "contracts": ("العقود", "Contracts"), "retirements": ("التقاعد", "Retirement"),
    "assets": ("العهد", "Assets"), "tasks": ("المهام", "Tasks"), "payroll_items": ("المخصصات والاستقطاعات", "Payroll items"),
    "advances": ("السلف", "Advances"), "advance_payments": ("أقساط السلف", "Advance payments"),
    "personal_docs": ("المستمسكات الرسمية", "Official papers"),
    # not record kinds: what the activity log also names
    "payroll": ("كشف الرواتب", "Payroll sheet"), "rules": ("القواعد", "Rules"), "lists": ("القوائم المحفوظة", "Saved lists"),
    "reports": ("التقارير", "Reports"), "doc_templates": ("قوالب الكتب", "Letter templates"), "users": ("المستخدمون", "Users"),
}


def field_label(key: str, lang: str = "ar") -> str:
    v = FIELDS.get(key)
    return (v[0] if lang == "ar" else v[1]) if v else key


def option_label(value, lang: str = "ar") -> str:
    v = OPTIONS.get(str(value)) if value is not None else None
    return (v[0] if lang == "ar" else v[1]) if v else ("" if value is None else str(value))


def kind_title(kind: str, lang: str = "ar") -> str:
    v = KIND_TITLES.get(kind)
    return (v[0] if lang == "ar" else v[1]) if v else kind
