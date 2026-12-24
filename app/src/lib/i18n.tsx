import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { EXTRA, FIELDS, KINDS, OPTIONS, REPORTS } from "./i18n-more";

/** Every key has Arabic and English; a missing translation fails the type check. */
const D = {
  "app.name": ["UniStaff", "UniStaff"],
  "app.short": ["الموظفون والشؤون الإدارية", "Staff administration"],
  "app.tagline": ["نظام إدارة الموظفين والشؤون الإدارية", "Department administration system"],

  "group.main": ["الرئيسية", "Main"],
  "group.affairs": ["الشؤون الإدارية", "Administration"],
  "group.career": ["المسار الوظيفي", "Career"],
  "group.finance": ["المالية", "Finance"],
  "group.work": ["المتابعة والأرشيف", "Follow-up & archive"],
  "group.system": ["النظام", "System"],
  "group.pinned": ["مثبّت", "Pinned"],

  "nav.dashboard": ["لوحة التحكم", "Dashboard"],
  "nav.employees": ["الموظفون", "Employees"],
  "nav.documents": ["الكتب والأوامر", "Documents"],
  "nav.assignments": ["التكليفات", "Assignments"],
  "nav.leaves": ["الإجازات", "Leave"],
  "nav.attendance": ["الدوام والغياب", "Attendance"],
  "nav.recognition": ["الشكر والعقوبات", "Recognition"],
  "nav.career": ["الترقيات والنقل", "Promotions"],
  "nav.training": ["الدورات والإيفادات", "Training"],
  "nav.files": ["التقييم والعقود", "Evaluations"],
  "nav.payroll": ["الرواتب", "Payroll"],
  "nav.advances": ["السلف والعهد", "Advances"],
  "nav.tasks": ["المهام", "Tasks"],
  "nav.archive": ["الأرشيف", "Archive"],
  "nav.reports": ["التقارير", "Reports"],
  "nav.users": ["سجل العمليات", "Activity log"],
  "nav.settings": ["الإعدادات", "Settings"],
  "nav.updates": ["التحديثات", "Updates"],

  "a.save": ["حفظ", "Save"], "a.cancel": ["إلغاء", "Cancel"], "a.delete": ["حذف", "Delete"], "a.edit": ["تعديل", "Edit"],
  "a.new": ["جديد", "New"], "a.add": ["إضافة", "Add"], "a.search": ["بحث…", "Search…"], "a.export": ["تصدير", "Export"],
  "a.import": ["استيراد", "Import"], "a.print": ["طباعة", "Print"], "a.close": ["إغلاق", "Close"], "a.done": ["تم", "Done"],
  "a.undo": ["تراجع", "Undo"], "a.open": ["فتح", "Open"], "a.duplicate": ["تكرار", "Duplicate"], "a.restore": ["استعادة", "Restore"],
  "a.attach": ["إرفاق ملفات", "Attach files"], "a.more": ["المزيد", "More"], "a.disable": ["تعطيل", "Disable"], "a.enable": ["تفعيل", "Enable"], "c.you": ["أنت", "you"], "a.filters": ["تصفية", "Filters"], "a.clear": ["مسح", "Clear"],
  "a.refresh": ["تحديث القائمة", "Refresh"], "a.columns": ["الأعمدة", "Columns"], "a.colResize": ["اسحب لتغيير العرض، وانقر مرتين لملاءمة المحتوى", "Drag to resize, double-click to fit"], "a.reset": ["إعادة الضبط", "Reset"],
  "a.continue": ["متابعة", "Continue"], "a.back": ["رجوع", "Back"], "a.next": ["التالي", "Next"], "a.apply": ["تطبيق", "Apply"],
  "a.saveAnyway": ["حفظ رغم ذلك", "Save anyway"], "a.copy": ["نسخ", "Copy"], "a.copied": ["تم النسخ", "Copied"],
  "a.exportExcel": ["تصدير Excel", "Export Excel"], "a.exportPdf": ["تصدير PDF", "Export PDF"], "a.select": ["تحديد", "Select"],
  "a.approve": ["موافقة", "Approve"], "a.reject": ["رفض", "Reject"], "a.signOut": ["تسجيل الخروج", "Sign out"],
  "a.openFile": ["فتح الملف", "Open file"], "a.remove": ["إزالة", "Remove"], "a.rename": ["إعادة تسمية", "Rename"], "a.retry": ["إعادة المحاولة", "Try again"],
  "a.selectAll": ["تحديد الكل", "Select all"], "a.deselect": ["إلغاء التحديد", "Deselect"], "a.viewFile": ["الملف الوظيفي", "Employee file"],

  "c.yes": ["نعم", "Yes"], "c.no": ["لا", "No"], "c.all": ["الكل", "All"], "c.none": ["لا شيء", "None"], "c.loading": ["جارٍ التحميل…", "Loading…"],
  "c.records": ["[[n:سجل واحد|سجلان|# سجلات|# سجلاً|# سجل]]", "[[n:# record|# records]]"], "c.selectedWord": ["محدد", "selected"], "c.optional": ["اختياري", "optional"],
  "c.required": ["مطلوب", "Required"], "c.other": ["قيمة أخرى…", "Other value…"], "c.today": ["اليوم", "Today"], "c.days": ["[[n:يوم واحد|يومان|# أيام|# يوماً|# يوم]]", "[[n:# day|# days]]"],
  "c.from": ["من", "From"], "c.to": ["إلى", "To"], "c.total": ["المجموع", "Total"], "c.noResults": ["لا توجد نتائج", "No results"],
  "c.saved": ["تم الحفظ", "Saved"], "c.deleted": ["تم حذف [[n:سجل واحد|سجلان|# سجلات|# سجلاً|# سجل]]", "[[n:# record|# records]] deleted"], "c.redone": ["أُعيد الحذف", "Deleted again"], "c.restored": ["تمت الاستعادة", "Restored"],
  "c.employee": ["الموظف", "Employee"], "c.document": ["الكتاب", "Document"], "c.files": ["المرفقات", "Attachments"],
  "c.noFiles": ["لا توجد مرفقات", "No attachments"], "c.dropFiles": ["أفلت الملفات هنا لإرفاقها", "Drop files here to attach them"],
  "c.month": ["الشهر", "Month"], "c.year": ["السنة", "Year"], "c.status": ["الحالة", "Status"], "c.type": ["النوع", "Type"],
  "c.language": ["لغة الملف", "File language"], "c.arabic": ["العربية", "Arabic"], "c.english": ["الإنجليزية", "English"],
  "c.exporting": ["جارٍ التصدير…", "Exporting…"], "c.exported": ["تم التصدير", "Exported"], "c.showIn": ["عرض", "Show"],
  "c.trash": ["المحذوفات", "Deleted"], "c.trashBack": ["العودة إلى القائمة", "Back to the list"], "c.trashEmpty": ["لا توجد محذوفات", "Nothing deleted"],
  "c.trashNote": ["أنت تشاهد السجلات المحذوفة؛ استعدها أو احذفها نهائياً من قائمة الزر الأيمن", "These records are deleted; right-click one to restore it or delete it for good"],
  "c.purgeText": ["يُحذف نهائياً مع مرفقاته ولا يمكن التراجع", "Deleted for good with its attachments; this cannot be undone"],
  "c.purgeEmployee": ["يُحذف نهائياً مع كل معاملاته ومستمسكاته ومرفقاته، ولا يمكن التراجع. كشوف الرواتب السابقة تبقى.", "Deleted for good with all their transactions, papers and attachments; this cannot be undone. Past payroll stays."],
  "c.emptyList": ["لا توجد سجلات في «{k}» بعد", "Nothing in {k} yet"], "c.emptyListText": ["أضف أول سجل من الزر أدناه أو بـ Ctrl+N", "Add the first record with the button below or Ctrl+N"],
  "c.discardTitle": ["إغلاق دون حفظ؟", "Close without saving?"], "c.discardText": ["لم تُحفظ التغييرات التي كتبتها وستفقدها عند الإغلاق.", "What you typed has not been saved and will be lost."], "c.discard": ["إغلاق دون حفظ", "Close without saving"], "c.keepEditing": ["متابعة التحرير", "Keep editing"],
  "c.removeFile": ["حذف المرفق نهائياً؟", "Delete this attachment for good?"], "c.readOnly": ["عرض فقط", "Read only"],   "c.linked": ["معاملات مرتبطة", "Linked transactions"], "c.timeline": ["كل المعاملات", "All transactions"],
  "c.details": ["التفاصيل", "Details"], "c.techDetails": ["التفاصيل التقنية", "Technical details"], "c.nothing": ["لا يوجد شيء هنا بعد", "Nothing here yet"],
  "c.page": ["الصفحة", "Page"], "c.sortAsc": ["تصاعدي", "Ascending"], "c.sortDesc": ["تنازلي", "Descending"],
  "c.leftTime": ["متبقٍ {t}", "{t} left"], "c.minutes": ["[[n:دقيقة واحدة|دقيقتان|# دقائق|# دقيقة|# دقيقة]]", "{n} min"], "c.seconds": ["[[n:ثانية|ثانيتان|# ثوانٍ|# ثانية|# ثانية]]", "{n} s"],
  "c.pinRecord": ["تثبيت آخر سجل", "Pin last record"], "c.unknownError": ["حدث خطأ غير متوقع", "Something went wrong"],

  "dash.title": ["لوحة التحكم", "Dashboard"],
  "dash.sub": ["نظرة سريعة على الموظفين والمعاملات والتنبيهات", "Employees, transactions and alerts at a glance"],
  "dash.welcome": ["أهلاً {name}", "Welcome, {name}"],
  "dash.activeEmployees": ["الموظفون المستمرون", "Active employees"],
  "dash.newRecords": ["معاملات جديدة (30 يوماً)", "New transactions (30 days)"],
  "dash.incomplete": ["كتب غير مكتملة", "Incomplete documents"],
  "dash.pendingLeaves": ["إجازات معلّقة", "Pending leave"],
  "dash.onLeave": ["في إجازة اليوم", "On leave today"],
  "dash.activeAssign": ["تكليفات فعّالة", "Active assignments"],
  "dash.upcoming": ["العلاوات والترفيعات القادمة", "Upcoming bonuses and promotions"],
  "dash.endingAssign": ["تكليفات شارفت على الانتهاء", "Assignments ending soon"],
  "dash.endingContracts": ["عقود يقترب انتهاؤها", "Contracts ending soon"],
  "dash.overdueTasks": ["مهام متأخرة", "Overdue tasks"],
  "dash.retiring": ["إحالة على التقاعد قريباً", "Retiring soon"],
  "dash.finance": ["الملخص المالي", "Financial summary"],
  "dash.lastPayroll": ["آخر كشف رواتب", "Last payroll"],
  "dash.advances": ["أرصدة السلف المتبقية", "Advances outstanding"],
  "dash.byDegree": ["حسب الشهادة", "By degree"],
  "dash.byDepartment": ["حسب القسم", "By department"],
  "dash.recent": ["آخر العمليات", "Recent activity"],
  "dash.evening": ["بكالوريوس بدوام مسائي", "Bachelor's on evening shift"],
  "dash.empty.title": ["ابدأ ببناء ملفات القسم", "Start building your department's files"],
  "dash.empty.text": ["أضف أول موظف، أو جرّب النظام بمثال جاهز يملأ كل الأقسام ببيانات واقعية.",
    "Add your first employee, or try the system with a ready example that fills every section with realistic data."],
  "dash.try": ["تجربة بمثال", "Try an example"],
  "dash.tryDone": ["تم إنشاء المثال", "Example created"],
  "dash.addFirst": ["إضافة موظف", "Add an employee"],
  "dash.allClear": ["لا شيء هنا الآن", "Nothing here right now"],
  "dash.netTotal": ["صافي الرواتب", "Net payroll"],

  "emp.title": ["الموظفون", "Employees"],
  "emp.sub": ["ملفات الموظفين: البيانات الشخصية والوظيفية والشهادات", "Employee files: personal, job and degree details"],
  "emp.new": ["موظف جديد", "New employee"],
  "emp.edit": ["تعديل بيانات الموظف", "Edit employee"],
  "emp.sec.personal": ["البيانات الشخصية", "Personal details"],
  "emp.sec.degree": ["الشهادة والتحصيل الدراسي", "Degree and education"],
  "emp.sec.job": ["البيانات الوظيفية", "Job details"],
  "emp.sec.salary": ["الراتب والدوام", "Salary and shift"],
  "emp.sec.dates": ["المواعيد", "Key dates"],
  "emp.shiftHint": ["يُقسّم راتب حملة البكالوريوس إلى دوام صباحي ومسائي", "Bachelor's holders can be paid for a morning and an evening shift"],
  "emp.salaryHint": ["يُحسب من سلم الرواتب إذا ترك فارغاً", "Taken from the salary scale when left empty"],
  "emp.eveningHint": ["إذا ترك فارغاً: نسبة من الاسمي حسب القواعد", "When empty: a share of the nominal salary (see Rules)"],
  "emp.import.title": ["استيراد الموظفين من Excel", "Import employees from Excel"],
  "emp.import.text": ["اختر ملف .xlsx أو .csv. الصف الأول عناوين الأعمدة (مثل: الاسم الكامل، الشهادة، العنوان الوظيفي، الدرجة).",
    "Choose an .xlsx or .csv file. The first row holds column titles (e.g. Full name, Degree, Job title, Grade)."],
  "emp.import.ready": ["{ok} من {total} جاهزة للاستيراد", "{ok} of {total} ready to import"],
  "emp.import.dup": ["موجود مسبقاً", "Already exists"],
  "emp.import.skipDup": ["تخطي الموجودين مسبقاً", "Skip existing employees"],
  "emp.import.done": ["تم استيراد [[n:موظف واحد|موظفين|# موظفين|# موظفاً|# موظف]]", "[[n:# employee|# employees]] imported"],
  "emp.import.skipped": ["تُرك {n} موجود مسبقاً", "{n} already there"], "emp.import.failed": ["تعذّر استيراد {n}؛ الأسطر: {l}", "{n} could not be imported; lines: {l}"],
  "emp.import.choose": ["اختيار ملف", "Choose a file"],
  "emp.import.line": ["سطر {n}", "Line {n}"],
  "emp.file.service": ["مدة الخدمة", "Service"],
  "emp.file.serviceVal": ["[[y:سنة|سنتان|# سنوات|# سنة|# سنة]] و[[m:شهر|شهران|# أشهر|# شهراً|# شهر]] و[[d:يوم|يومان|# أيام|# يوماً|# يوم]]", "{y} y {m} m {d} d"],
  "emp.file.deleted": ["هذا الموظف محذوف ولا يظهر في القوائم والرواتب", "This employee is deleted and left out of lists and payroll"],
  "emp.file.nextBonus": ["العلاوة القادمة", "Next bonus"],
  "emp.file.nextPromotion": ["الترفيع القادم", "Next promotion"],
  "emp.file.retirement": ["التقاعد", "Retirement"],
  "emp.file.age": ["العمر", "Age"],
  "emp.file.leave": ["رصيد الإجازات {y}", "Leave balance {y}"],
  "emp.file.salary": ["راتب الشهر الحالي (تقديري)", "This month's salary (estimate)"],
  "emp.file.print": ["طباعة الملف الوظيفي", "Print the employee file"],
  "emp.file.tabs.overview": ["نظرة عامة", "Overview"],
  "emp.file.tabs.info": ["البيانات", "Details"],
  "emp.file.tabs.all": ["كل المعاملات", "All transactions"],
  "emp.file.tabs.finance": ["المالية", "Finance"],
  "emp.file.thanksShort": ["(أقرب بـ [[n:شهر|شهرين|# أشهر|# شهراً|# شهر]] بكتب الشكر)", "([[n:# month|# months]] earlier with thanks letters)"],
  "emp.file.history": ["سجل التغييرات المالية", "Salary change log"],
  "emp.file.payHistory": ["الرواتب السابقة", "Past payroll"],
  "emp.file.addTo": ["إضافة معاملة", "Add a transaction"],

  "doc.title": ["الكتب والأوامر الإدارية", "Official documents"],
  "doc.sub": ["الكتب الواردة والصادرة وأوامر التعيين والتكليف والشكر والنقل والترقية…", "Incoming and outgoing letters and orders"],
  "doc.new": ["كتاب جديد", "New document"],
  "doc.templates": ["قوالب الكتب", "Letter templates"],
  "doc.fromTemplate": ["إنشاء من قالب", "From a template"],

  "asg.title": ["التكليفات والمسؤوليات", "Assignments"], "asg.sub": ["مسؤول شعبة أو وحدة، مقرر قسم، مسؤول مختبر، ومدد التكليف", "Division and unit heads, rapporteur, lab heads"],
  "asg.new": ["تكليف جديد", "New assignment"], "asg.active": ["الفعّالة", "Active"], "asg.ended": ["المنتهية", "Ended"],

  "lv.title": ["الإجازات", "Leave"], "lv.sub": ["طلبات الإجازة والموافقة والمباشرة والأرصدة", "Requests, approval, return to work and balances"],
  "lv.new": ["إجازة جديدة", "New leave"], "lv.requests": ["الطلبات والسجل", "Requests & history"], "lv.balances": ["الأرصدة", "Balances"],
  "lv.resume": ["تسجيل المباشرة", "Record return"], "lv.resumed": ["تم تسجيل المباشرة", "Return recorded"],
  "lv.overBalance": ["تتجاوز الرصيد المتبقي ([[r:يوم واحد|يومان|# أيام|# يوماً|# يوم]]) بـ [[d:يوم واحد|يومين|# أيام|# يوماً|# يوم]]", "Exceeds the remaining balance ([[r:# day|# days]]) by [[d:# day|# days]]"],
  "lv.length": ["مدة الإجازة: [[n:يوم واحد|يومان|# أيام|# يوماً|# يوم]]", "Length: [[n:# day|# days]]"],
  "lv.overlap": ["تتداخل مع إجازة أخرى لنفس الموظف", "Overlaps another leave of this employee"],
  "lv.entitled": ["المستحق", "Entitled"], "lv.used": ["المستخدم", "Used"], "lv.pending": ["المعلّق", "Pending"], "lv.remaining": ["المتبقي", "Remaining"],
  "lv.carried": ["المدوّر", "Carried"], "lv.over": ["متجاوز", "Over"], "lv.days": ["[[n:يوم واحد|يومان|# أيام|# يوماً|# يوم]]", "[[n:# day|# days]]"],

  "att.title": ["الغيابات والدوام", "Attendance"], "att.sub": ["الغياب والتأخير والانقطاع والمباشرة والانفكاك", "Absence, lateness, interruptions, start and release"],
  "att.new": ["تسجيل جديد", "New entry"], "att.approvedHint": ["المعتمد يُستقطع من الراتب", "Approved entries are deducted from salary"],

  "rec.title": ["الشكر والتقدير والعقوبات", "Recognition and penalties"], "rec.sub": ["كتب الشكر والتثمين والتنبيه والإنذار والعقوبات واللجان التحقيقية", "Thanks, praise, notices, warnings, penalties"],
  "rec.new": ["تسجيل جديد", "New entry"], "rec.good": ["الشكر والتقدير", "Thanks"], "rec.bad": ["العقوبات", "Penalties"],

  "car.title": ["الترقيات والعلاوات والنقل", "Promotions, bonuses and transfers"], "car.sub": ["متابعة الدرجة والمرحلة والاستحقاق القادم وسجل النقل والتنسيب", "Grade, stage, upcoming dues, transfers"],
  "car.due": ["الاستحقاقات القادمة", "Upcoming dues"], "car.history": ["سجل الترقيات والعلاوات", "Promotion history"], "car.transfers": ["النقل والتنسيب", "Transfers"],
  "car.newPromo": ["ترقية / علاوة", "Promotion / bonus"], "car.newTransfer": ["نقل / تنسيب", "Transfer / secondment"],
  "car.status.due": ["مستحق", "Due"], "car.status.soon": ["قريباً", "Soon"], "car.status.later": ["لاحقاً", "Later"],
  "car.within": ["خلال [[n:يوم واحد|يومان|# أيام|# يوماً|# يوم]]", "Within [[n:# day|# days]]"],
  "car.olderNote": ["حُفظت في السجل فقط: لدى الموظف ترقية أو علاوة أحدث ({d})، فلم تتغير درجته وراتبه", "Kept as history only: the employee has a newer promotion or bonus ({d}), so grade and salary stay as they are"], "car.record": ["تسجيل", "Record"],
  "car.apply": ["تحديث درجة الموظف ومرحلته وراتبه", "Update the employee's grade, stage and salary"],
  "car.applyTransfer": ["تحديث حالة الموظف (منقول / منسّب)", "Update the employee's status (transferred / seconded)"],

  "trn.title": ["الدورات والإيفادات", "Training and missions"], "trn.sub": ["الدورات والمؤتمرات والورش وأوامر الإيفاد ونتائجها", "Courses, conferences, workshops and missions"],
  "trn.new": ["تسجيل جديد", "New entry"],

  "fil.title": ["التقييم والعقود والتقاعد", "Evaluations, contracts and retirement"], "fil.sub": ["تقييم الأداء السنوي والعقود وملفات التقاعد", "Yearly evaluations, contracts and retirement files"],
  "fil.evaluations": ["تقييم الأداء", "Evaluations"], "fil.contracts": ["العقود", "Contracts"], "fil.retirements": ["التقاعد", "Retirement"],

  "pay.title": ["الرواتب والاستقطاعات", "Payroll"], "pay.sub": ["كشف الرواتب الشهري: صباحي ومسائي لحملة البكالوريوس", "Monthly payroll with morning and evening lines for bachelor's holders"],
  "pay.sheet": ["كشف الشهر", "Monthly sheet"], "pay.items": ["المخصصات والاستقطاعات", "Allowances & deductions"], "pay.compare": ["مقارنة الأشهر", "Compare months"],
  "pay.log": ["سجل التغييرات المالية", "Salary change log"], "pay.generate": ["إعداد الكشف", "Prepare payroll"], "pay.regenerate": ["إعادة الحساب", "Recalculate"],
  "pay.approve": ["اعتماد الكشف", "Approve payroll"], "pay.reopen": ["إعادة فتح", "Reopen"], "pay.approved": ["معتمد", "Approved"], "pay.draft": ["مسودة", "Draft"],
  "pay.changed": ["تغيّرت بيانات [[n:موظف واحد|موظفين|# موظفين|# موظفاً|# موظف]] بعد إعداد هذا الكشف (إجازة أو بند أو سلفة…). أعد الحساب قبل الاعتماد.", "Data of [[n:# employee|# employees]] changed after this payroll was prepared (leave, item, advance…). Recalculate before approving."],
  "pay.noRun": ["لم يُعدّ كشف هذا الشهر بعد", "This month's payroll isn't prepared yet"],
  "pay.noRunText": ["يحسب النظام الراتب الاسمي والمخصصات والاستقطاعات لكل موظف مستمر، مع سطر مسائي منفصل لحملة البكالوريوس.",
    "UniStaff calculates nominal salary, allowances and deductions for every active employee, with a separate evening line for bachelor's holders."],
  "pay.approveConfirm": ["بعد الاعتماد تُسجَّل أقساط السلف ولا يمكن تعديل الكشف إلا بإعادة فتحه.", "Approving records advance installments; the sheet is locked until reopened."],
  "pay.employees": ["الموظفون", "Employees"], "pay.lines": ["الأسطر", "Lines"], "pay.morning": ["الدوام الصباحي", "Morning shift"], "pay.evening": ["الدوام المسائي", "Evening shift"],
  "pay.breakdown": ["تفاصيل الراتب", "Salary breakdown"], "pay.diff": ["الفرق", "Difference"], "pay.monthA": ["الشهر الأول", "First month"], "pay.monthB": ["الشهر الثاني", "Second month"],
  "pay.code.certificate": ["مخصصات الشهادة", "Certificate allowance"], "pay.code.marital": ["مخصصات الزوجية", "Marital allowance"],
  "pay.code.children": ["مخصصات الأطفال", "Children allowance"], "pay.code.item": ["مخصصات", "Allowance"], "pay.code.rule": ["قاعدة", "Rule"], "pay.code.reward": ["مكافأة", "Reward"],
  "pay.code.retirement": ["التوقيفات التقاعدية", "Retirement"], "pay.code.tax": ["ضريبة الدخل", "Income tax"], "pay.code.unpaid_leave": ["إجازة بدون راتب", "Unpaid leave"],
  "pay.code.absence": ["غياب", "Absence"], "pay.code.late": ["تأخير", "Lateness"], "pay.code.advance": ["قسط سلفة", "Advance installment"],
  "pay.code.deduction": ["استقطاع", "Deduction"], "pay.code.salary_cut": ["قطع راتب", "Salary cut"],
  "pay.newItem": ["بند جديد", "New item"], "pay.generated": ["تم إعداد كشف {m}", "Payroll for {m} prepared"],

  "adv.title": ["السلف والعهد", "Advances and assets"], "adv.sub": ["السلف المالية وأقساطها، والأجهزة والمعدات المسلّمة للموظفين", "Advances and installments; equipment handed to employees"],
  "adv.advances": ["السلف", "Advances"], "adv.assets": ["العهد والموجودات", "Assets"], "adv.newAdvance": ["سلفة جديدة", "New advance"],
  "adv.newAsset": ["عهدة جديدة", "New asset"], "adv.pay": ["تسجيل تسديد", "Record payment"], "adv.payments": ["التسديدات", "Payments"],

  "tsk.title": ["المهام والمتابعة", "Tasks"], "tsk.sub": ["مهام الموظفين وتواريخ التسليم والأولوية وحالة الإنجاز", "Tasks, due dates, priority and progress"],
  "tsk.new": ["مهمة جديدة", "New task"], "tsk.overdue": ["متأخرة", "Overdue"], "tsk.board": ["لوحة", "Board"], "tsk.list": ["قائمة", "List"],

  "arc.title": ["الأرشيف والبحث", "Archive and search"], "arc.sub": ["ابحث في كل الكتب والمعاملات بالاسم والرقم والتاريخ", "Search every document and transaction by name, number and date"],
  "arc.placeholder": ["اسم موظف، رقم كتاب، موضوع…", "Employee name, document number, subject…"], "arc.hint": ["اكتب كلمة للبحث أو اختر موظفاً لعرض كل معاملاته", "Type to search, or pick an employee to see all their transactions"],
  "arc.files": ["الملفات المؤرشفة", "Archived files"], "arc.kind": ["نوع المعاملة", "Transaction type"],

  "rep.title": ["التقارير والإحصائيات", "Reports and analytics"], "rep.sub": ["اختر تقريراً، راجعه، ثم صدّره إلى Excel أو PDF", "Pick a report, review it, export it to Excel or PDF"],
  "rep.run": ["عرض التقرير", "Show report"], "rep.pick": ["اختر تقريراً من القائمة", "Pick a report from the list"],

  "usr.title": ["المستخدمون وسجل العمليات", "Users and audit log"], "usr.sub": ["كل إضافة وتعديل وحذف تم في البرنامج، مع القيم قبل التعديل وبعده", "Every addition, change and deletion, with the values before and after"],
  "usr.users": ["المستخدمون", "Users"], "usr.audit": ["سجل العمليات", "Activity log"], "usr.new": ["مستخدم جديد", "New user"],
  "usr.username": ["اسم المستخدم", "Username"], "usr.fullName": ["الاسم", "Name"], "usr.role": ["الصلاحية", "Role"], "usr.password": ["كلمة المرور", "Password"],
  "usr.passwordKeep": ["اتركها فارغة للإبقاء على الحالية", "Leave empty to keep the current one"], "usr.active": ["فعّال", "Active"],
  "usr.lastLogin": ["آخر دخول", "Last sign-in"], "usr.role.admin": ["مدير النظام", "System administrator"],
  "usr.role.hr": ["مسؤول الشؤون الإدارية", "Administrative affairs"], "usr.role.accounts": ["الحسابات", "Accounts"], "usr.role.viewer": ["اطلاع فقط", "Read only"],
  "usr.role.admin.d": ["كل الصلاحيات", "Everything"], "usr.role.hr.d": ["الموظفون والكتب والإجازات… (المالية اطلاع)", "Employees, documents, leave… (finance read-only)"],
  "usr.role.accounts.d": ["الرواتب والسلف (الباقي اطلاع)", "Payroll and advances (the rest read-only)"], "usr.role.viewer.d": ["عرض فقط", "View only"],
  "usr.when": ["الوقت", "Time"], "usr.who": ["المستخدم", "User"], "usr.action": ["العملية", "Action"], "usr.entity": ["القسم", "Section"],
  "usr.summary": ["الوصف", "Summary"], "usr.changes": ["التغييرات", "Changes"], "usr.before": ["قبل", "Before"], "usr.after": ["بعد", "After"],
  "act.create": ["إضافة", "Create"], "act.update": ["تعديل", "Update"], "act.delete": ["حذف", "Delete"], "act.restore": ["استعادة", "Restore"],
  "act.purge": ["حذف نهائي", "Purge"], "act.login": ["تسجيل دخول", "Sign in"], "act.logout": ["تسجيل خروج", "Sign out"], "act.export": ["تصدير", "Export"],
  "act.import": ["استيراد", "Import"], "act.backup": ["نسخة احتياطية", "Backup"], "act.attach": ["إرفاق", "Attach"], "act.detach": ["إزالة مرفق", "Detach"],
  "act.generate": ["إعداد كشف", "Generate"], "act.approve": ["اعتماد", "Approve"], "act.reopen": ["إعادة فتح", "Reopen"], "act.password": ["تغيير كلمة المرور", "Password"],
  "act.reset": ["إعادة ضبط", "Reset"], "act.demo": ["مثال تجريبي", "Example data"], "act.photo": ["تغيير الصورة", "Photo changed"], "act.photo_remove": ["إزالة الصورة", "Photo removed"],
  "act.pin_set": ["ضبط الرقم السري", "PIN set"], "act.pin_clear": ["إلغاء الرقم السري", "PIN removed"],

  "auth.title": ["تسجيل الدخول", "Sign in"], "auth.sub": ["أدخل اسم المستخدم وكلمة المرور", "Enter your username and password"],
  "auth.setupTitle": ["إنشاء حساب مدير النظام", "Create the administrator account"],
  "auth.setupSub": ["أول تشغيل: هذا الحساب يملك كل الصلاحيات ويستطيع إضافة المستخدمين", "First run: this account can do everything and add users"],
  "auth.signIn": ["دخول", "Sign in"], "auth.create": ["إنشاء والدخول", "Create and sign in"], "auth.confirm": ["تأكيد كلمة المرور", "Confirm password"],
  "auth.mismatch": ["كلمتا المرور غير متطابقتين", "Passwords don't match"], "auth.changePw": ["تغيير كلمة المرور", "Change password"],
  "auth.oldPw": ["كلمة المرور الحالية", "Current password"], "auth.newPw": ["كلمة المرور الجديدة", "New password"], "auth.pwChanged": ["تم تغيير كلمة المرور", "Password changed"],
  "auth.offline": ["كل البيانات محفوظة على هذا الحاسوب فقط", "All data stays on this computer"],

  "set.title": ["الإعدادات", "Settings"], "set.sub": ["المظهر والتنقل واللغة والبيانات والقواعد", "Appearance, navigation, language, data and rules"],
  "set.appearance": ["المظهر", "Appearance"], "set.theme": ["السمة", "Theme"], "set.light": ["فاتح", "Light"], "set.dark": ["داكن", "Dark"], "set.system": ["حسب النظام", "System"],
  "set.accent": ["اللون الرئيسي", "Accent"], "set.green": ["أخضر", "Green"], "set.blue": ["أزرق", "Blue"], "set.orange": ["برتقالي", "Orange"], "set.graphite": ["غرافيت", "Graphite"],
  "set.navTone": ["لون شريط التنقل", "Navigation colour"], "set.navDark": ["داكن", "Dark"], "set.navLight": ["فاتح", "Light"], "set.navAccent": ["اللون الرئيسي", "Accent"],
  "set.backdrop": ["خلفية الصفحات", "Page background"], "set.bdNone": ["بدون", "None"], "set.bdPaper": ["ورق مسطّر", "Paper"], "set.bdDots": ["نقاط", "Dots"], "set.bdGradient": ["تدرّج", "Gradient"],
  "set.density": ["الكثافة", "Density"], "set.comfortable": ["مريحة", "Comfortable"], "set.medium": ["متوسطة", "Medium"], "set.compact": ["مضغوطة", "Compact"],
  "set.textSize": ["حجم النص", "Text size"], "set.motion": ["الحركة", "Motion"], "set.motionSystem": ["حسب النظام", "System"], "set.motionReduce": ["تقليل الحركة", "Reduce"],
  "set.nav": ["تخصيص الواجهة", "Customise the interface"], "set.navHint": ["اسحب الشريط في المعاينة إلى أي حافة", "Drag the bar in the preview to any edge"],
  "set.position": ["موضع الشريط", "Bar position"], "set.posTop": ["أعلى", "Top"], "set.posStart": ["يمين", "Right"], "set.posEnd": ["يسار", "Left"], "set.posBottom": ["أسفل (رصيف)", "Bottom (dock)"],
  "set.posStartLtr": ["يسار", "Left"], "set.posEndLtr": ["يمين", "Right"],
  "set.size": ["الحجم", "Size"], "set.sizeFull": ["أيقونة ونص", "Icon + label"], "set.sizeIcons": ["أيقونات فقط", "Icons only"], "set.sizeAuto": ["إخفاء تلقائي", "Auto-hide"],
  "set.width": ["عرض الشريط الجانبي", "Side bar width"], "set.order": ["ترتيب الصفحات وإظهارها", "Page order and visibility"],
  "set.orderHint": ["اسحب لإعادة الترتيب. لوحة التحكم والإعدادات لا يمكن إخفاؤهما.", "Drag to reorder. Dashboard and Settings can't be hidden."],
  "set.pinLast": ["تثبيت آخر سجل في الشريط", "Pin the last record in the bar"], "set.focus": ["وضع التركيز", "Focus mode"], "set.focusHint": ["F11 يخفي التنقل", "F11 hides the navigation"],
  "set.language": ["اللغة", "Language"], "set.data": ["البيانات", "Data"], "set.backup": ["نسخة احتياطية", "Back up"], "set.restore": ["استعادة من نسخة", "Restore from backup"],
  "set.backupDone": ["تم حفظ النسخة الاحتياطية", "Backup saved"], "set.restoreConfirm": ["ستُستبدل كل البيانات الحالية بمحتوى النسخة. تُحفظ نسخة أمان من بياناتك الحالية أولاً.",
    "All current data will be replaced by the backup. A safety copy of the current data is saved first."],
  "set.restored": ["تمت الاستعادة", "Restored"], "set.dataFolder": ["مجلد البيانات", "Data folder"], "set.backups": ["النسخ المحفوظة", "Saved backups"],
  "set.rules": ["قواعد الرواتب والإجازات", "Payroll and leave rules"], "set.rulesHint": ["قيم افتراضية شائعة؛ راجعها وعدّلها حسب التعليمات المعتمدة لديكم.", "Common defaults; review them against your approved instructions."],
  "set.org": ["بيانات الجهة", "Organisation"], "set.orgParent": ["الجامعة / الوزارة", "University / ministry"], "set.orgName": ["الكلية / الجهة", "College / body"], "set.orgDept": ["القسم", "Department"],
  "set.scale": ["سلم الرواتب (الدرجة × المرحلة)", "Salary scale (grade × stage)"], "set.grade": ["الدرجة {n}", "Grade {n}"],
  "set.r.certificatePct": ["مخصصات الشهادة % من الاسمي", "Certificate allowance % of nominal"], "set.r.maritalAllowance": ["مخصصات الزوجية", "Marital allowance"],
  "set.r.childAllowance": ["مخصصات الطفل الواحد", "Per-child allowance"], "set.r.maxChildren": ["أقصى عدد أطفال", "Max children"],
  "set.r.retirementPct": ["التوقيفات التقاعدية %", "Retirement %"], "set.r.taxPct": ["ضريبة الدخل %", "Income tax %"],
  "set.r.eveningPct": ["راتب المسائي % من الاسمي (عند عدم تحديده)", "Evening salary % of nominal (when not set)"],
  "set.r.eveningAllowances": ["تُصرف المخصصات على السطر المسائي", "Allowances also on the evening line"],
  "set.r.eveningRetirement": ["تُستقطع التوقيفات من السطر المسائي", "Retirement deduction on the evening line"],
  "set.r.workHoursPerDay": ["ساعات الدوام اليومي", "Work hours per day"],
  "set.r.eveningAnyDegree": ["السماح بالدوام المسائي لكل الشهادات (وليس البكالوريوس فقط)", "Allow the evening shift for every degree (not only bachelor's)"],
  "emp.file.tabs.papers": ["المستمسكات الرسمية", "Official papers"],
  "emp.photo.upload": ["رفع صورة", "Upload photo"], "emp.photo.scan": ["مسح صورة بالماسح", "Scan a photo"], "emp.photo.remove": ["إزالة الصورة", "Remove photo"],
  "emp.photo.change": ["الصورة الشخصية", "Profile photo"],
  "pap.checklist": ["الأساسية:", "Essentials:"], "pap.new": ["إضافة مستمسك", "Add paper"], "pap.empty": ["لا توجد مستمسكات بعد", "No papers yet"],
  "pap.emptyText": ["أضف أمر التعيين والبطاقة الوطنية وغيرها، ثم أرفق نسخها أو امسحها ضوئياً", "Add the appointment order, ID card and others, then attach or scan them"],
  "pap.issued": ["صدرت في", "Issued"], "pap.expires": ["نافذة حتى", "Valid until"], "pap.expired": ["منتهية", "Expired"],
  "scan.button": ["مسح ضوئي", "Scan"], "scan.title": ["مسح ضوئي", "Scan"], "scan.photoTitle": ["مسح الصورة الشخصية", "Scan a photo"],
  "scan.device": ["الماسح الضوئي", "Scanner"], "scan.searching": ["جارٍ البحث…", "Looking…"], "scan.noDevice": ["لا يوجد ماسح متصل", "No scanner found"],
  "scan.noDeviceText": ["شغّل الماسح وتأكد من توصيله بالحاسبة، ثم اضغط تحديث", "Turn the scanner on and connect it, then refresh"],
  "scan.source": ["مصدر الورق", "Paper source"], "scan.flatbed": ["الزجاج", "Flatbed"], "scan.feeder": ["المغذّي", "Feeder"],
  "scan.mode": ["الألوان", "Colour"], "scan.color": ["ملوّن", "Colour"], "scan.gray": ["رمادي", "Grey"], "scan.bw": ["أبيض وأسود", "B&W"],
  "scan.dpi": ["الدقة (نقطة/إنش)", "Resolution (dpi)"], "scan.fileName": ["اسم الملف", "File name"], "scan.defaultName": ["مسح ضوئي", "Scan"],
  "scan.start": ["ابدأ المسح", "Scan"], "scan.more": ["مسح صفحة أخرى", "Scan another page"], "scan.scanning": ["جارٍ المسح…", "Scanning…"],
  "scan.emptyTitle": ["ضع الورقة على الماسح", "Place the page on the scanner"], "scan.emptyText": ["تظهر الصفحات هنا؛ يمكنك تدويرها وترتيبها بالسحب وحذفها قبل الحفظ", "Pages show here; rotate, drag to reorder or remove them before saving"],
  "scan.pages": ["[[n:صفحة واحدة|صفحتان|# صفحات|# صفحة|# صفحة]] · تُحفظ كملف PDF واحد", "[[n:# page|# pages]] · saved as one PDF"], "scan.hint": ["إعدادات المسح تُحفظ للمرة القادمة", "Settings are remembered"],
  "scan.save": ["حفظ وإرفاق", "Save & attach"], "scan.usePhoto": ["استخدام الصورة", "Use photo"], "scan.page": ["صفحة {n}", "Page {n}"],
  "scan.preview": ["معاينة", "Preview"], "scan.rotate": ["تدوير", "Rotate"],
  "fp.button": ["استيراد البصمة", "Import fingerprint"], "fp.title": ["استيراد ملف جهاز البصمة", "Import from the fingerprint device"],
  "fp.pick": ["اختر ملف Excel من جهاز البصمة", "Choose the fingerprint device's Excel file"],
  "fp.pickText": ["يقبل سجل البصمات (الرقم + التاريخ والوقت) أو الكشف اليومي (الرقم + التاريخ + الحضور + الانصراف). xlsx أو xls أو csv", "A punch log (ID + date/time) or a daily sheet (ID + date + in + out). xlsx, xls or csv"],
  "fp.reading": ["جارٍ قراءة الملف…", "Reading…"], "fp.mapTitle": ["حدّد الأعمدة يدوياً", "Choose the columns"], "fp.retry": ["قراءة الملف", "Read file"],
  "fp.col.id": ["رقم البصمة", "Fingerprint ID"], "fp.col.name": ["الاسم", "Name"], "fp.col.datetime": ["التاريخ والوقت", "Date & time"],
  "fp.col.date": ["التاريخ", "Date"], "fp.col.in": ["الحضور", "Check-in"], "fp.col.out": ["الانصراف", "Check-out"],
  "fp.date": ["اليوم", "Day"], "fp.status": ["الحالة", "Status"],
  "fp.st.present": ["حاضر", "Present"], "fp.st.late": ["متأخر", "Late"], "fp.st.absent": ["غائب", "Absent"], "fp.st.leave": ["مُجاز", "On leave"],
  "fp.rulesLine": ["بداية الدوام {s} · سماح [[g:دقيقة|دقيقتان|# دقائق|# دقيقة|# دقيقة]] · بعد [[a:دقيقة|دقيقتين|# دقائق|# دقيقة|# دقيقة]] يُحسب غياباً", "Start {s} · {g} min grace · absent after {a} min"],
  "fp.editRules": ["تعديل القواعد", "Edit rules"], "fp.recorded": ["مسجّل سابقاً", "Already recorded"],
  "fp.unmatched": ["أرقام غير مربوطة ({n})", "Unlinked IDs ({n})"], "fp.allMatched": ["كل الأرقام مربوطة بموظفين", "Every ID is linked to an employee"],
  "fp.unmatchedHint": ["اربط رقم البصمة بالموظف مرة واحدة ويُحفظ في ملفه", "Link each ID to an employee once; it is saved in their file"],
  "fp.link": ["ربط", "Link"], "fp.linked": ["تم الربط", "Linked"], "fp.approve": ["اعتماد السجلات مباشرة (تدخل في الرواتب)", "Approve now (counts in payroll)"],
  "fp.other": ["ملف آخر", "Another file"], "fp.import": ["تسجيل [[n:حالة واحدة|حالتين|# حالات|# حالة|# حالة]] من التأخير والغياب", "Record {n} late/absent"], "fp.done": ["سُجّلت [[n:حالة واحدة|حالتان|# حالات|# حالة|# حالة]]", "{n} recorded"],
  "set.sec.attendance": ["الدوام والبصمة", "Attendance & fingerprint"], "set.r.morningStart": ["بداية الدوام الصباحي", "Morning start"],
  "set.r.eveningStart": ["بداية الدوام المسائي", "Evening start"], "set.r.graceMinutes": ["دقائق السماح للتأخير", "Grace minutes"],
  "set.r.absentAfterMinutes": ["يُحسب غياباً إذا تأخر أكثر من (دقيقة)", "Counts as absence after (minutes)"],
  "set.r.noPunchIsAbsent": ["عدم وجود بصمة في يوم دوام = غياب", "No punch on a work day = absence"], "set.r.weekend": ["أيام العطلة الأسبوعية", "Weekend days"],
  "ntf.many": ["لديك [[n:تنبيه جديد|تنبيهان جديدان|# تنبيهات جديدة|# تنبيهاً جديداً|# تنبيه جديد]]", "[[n:# new alert|# new alerts]]"],
  "ntf.assignmentEnding": ["ينتهي تكليف {name} ({role}) في {date}", "{name}'s assignment ({role}) ends {date}"],
  "ntf.contractEnding": ["ينتهي عقد {name} في {date}", "{name}'s contract ends {date}"],
  "ntf.paperExpiring": ["تنتهي {paper} لـ{name} في {date}", "{name}'s {paper} expires {date}"],
  "ntf.bonusDue": ["علاوة {name} مستحقة في {date}", "{name}'s yearly bonus is due {date}"],
  "ntf.promotionDue": ["ترفيع {name} مستحق في {date}", "{name}'s promotion is due {date}"],
  "ntf.taskDue": ["حان موعد المهمة: {title}", "Task due: {title}"],
  "ntf.leavesPending": ["[[n:طلب إجازة واحد|طلبا إجازة|# طلبات إجازة|# طلب إجازة|# طلب إجازة]] بانتظار الموافقة", "[[n:# leave request|# leave requests]] waiting"],
  "ntf.payrollDue": ["لم يُعدّ كشف رواتب {month} بعد", "{month} payroll has not been prepared"],
  "ntf.payrollDraft": ["كشف رواتب {month} ما زال مسودة غير معتمدة", "{month} payroll is still a draft"],
  "ntf.advancesDue": ["أقساط سلف {month}: [[n:سلفة واحدة|سلفتان|# سلف|# سلفة|# سلفة]] بمجموع {total} دينار", "{month} advance installments: {n}, total {total} IQD"],
  "set.notify": ["تنبيهات Windows", "Windows notifications"], "set.notifyHint": ["مواعيد التكليفات والعقود والعلاوات والرواتب والسلف", "Assignments, contracts, bonuses, payroll and advances"],
  "set.notifyTest": ["تجربة", "Test"], "set.notifyTestText": ["هكذا ستظهر التنبيهات", "This is how alerts look"],
  "set.r.payrollDay": ["التذكير بالرواتب من يوم (في الشهر)", "Payroll reminder from day"], "set.r.paperDays": ["التنبيه قبل انتهاء المستمسك (يوم)", "Alert before a paper expires (days)"],
  "set.security": ["التنبيهات والقفل", "Alerts & lock"], "sc.lock": ["قفل البرنامج", "Lock"],
  "lock.title": ["القفل برقم سري", "PIN lock"], "lock.hint": ["اختياري: يطلب رقماً سرياً عند فتح البرنامج وبعد فترة عدم استخدام", "Optional: asks for a PIN when UniStaff opens and after a quiet spell"],
  "lock.state": ["الحالة", "Status"], "lock.on": ["مفعّل", "On"], "lock.off": ["غير مفعّل", "Off"], "lock.setup": ["تفعيل القفل", "Turn on"],
  "lock.change": ["تغيير الرقم", "Change PIN"], "lock.remove": ["إلغاء القفل", "Turn off"], "lock.idle": ["القفل التلقائي بعد عدم الاستخدام", "Lock after inactivity"],
  "lock.minutes": ["[[n:دقيقة واحدة|دقيقتان|# دقائق|# دقيقة|# دقيقة]]", "{n} min"], "lock.never": ["أبداً", "Never"], "lock.current": ["الرقم الحالي", "Current PIN"],
  "lock.new": ["الرقم الجديد (4–8 أرقام)", "New PIN (4–8 digits)"], "lock.repeat": ["أعد كتابة الرقم", "Repeat PIN"],
  "lock.mismatch": ["الرقمان غير متطابقين", "The PINs do not match"], "lock.saved": ["تم حفظ الرقم السري", "PIN saved"], "lock.cleared": ["أُلغي القفل", "Lock turned off"],
  "lock.enter": ["أدخل الرقم السري", "Enter your PIN"], "lock.wrong": ["رقم غير صحيح", "Wrong PIN"],
  "lock.wrongLeft": ["رقم غير صحيح · بقيت [[n:محاولة واحدة|محاولتان|# محاولات|# محاولة|# محاولة]]", "Wrong PIN · [[n:# try|# tries]] left"], "lock.wait": ["محاولات كثيرة، انتظر [[n:ثانية|ثانيتين|# ثوانٍ|# ثانية|# ثانية]]", "Too many tries, wait {n} s"],
  "lock.open": ["فتح", "Unlock"], "lock.clear": ["مسح", "Clear"], "lock.back": ["حذف", "Delete"], "lock.now": ["قفل الآن", "Lock now"],
  "an.title": ["لوحة التحليلات", "Analytics"], "an.payTotal": ["صافي الرواتب خلال السنة", "Net payroll this year"], "an.payMonths": ["كشوف معدّة: {n}", "[[n:# month|# months]] prepared"],
  "an.leaveDays": ["أيام الإجازات", "Leave days"], "an.requests": ["عدد الإجازات: {n}", "[[n:# leave|# leaves]]"], "an.absenceDays": ["أيام الغياب", "Absence days"],
  "an.lateTimes": ["مرات التأخير: {n}", "[[n:# late arrival|# late arrivals]]"], "an.lateLabel": ["مرات التأخير", "Late arrivals"], "an.thanks": ["كتب الشكر والتقدير", "Thanks letters"],
  "an.penalties": ["العقوبات والتنبيهات: {n}", "[[n:# penalty|# penalties]]"], "an.penaltiesLabel": ["عقوبات وتنبيهات", "Penalties"],
  "an.payroll": ["صافي الرواتب شهرياً", "Net payroll by month"], "an.payrollSub": ["الدوام الصباحي والمسائي", "Morning and evening shifts"],
  "an.leaves": ["الإجازات شهرياً", "Leave by month"], "an.attendance": ["الغياب والتأخير شهرياً", "Absence and lateness by month"],
  "an.recognition": ["الشكر والعقوبات شهرياً", "Thanks and penalties by month"], "an.hires": ["التعيينات حسب السنة", "Hiring by year"], "an.hired": ["معيّنون", "Hired"],
  "an.age": ["الأعمار", "Age"], "an.service": ["سنوات الخدمة", "Years of service"], "an.years": ["{r} سنة", "{r} years"],
  "an.degree": ["الشهادات", "Degrees"], "an.gender": ["الجنس", "Gender"],
  "sal.title": ["الراتب والمخصصات", "Salary & allowances"], "sal.edit": ["تعديل الراتب", "Edit salary"], "sal.openFile": ["فتح ملف الموظف", "Open employee file"],
  "sal.hint": ["يُعاد حساب كشف الشهر تلقائياً إذا كان مسودة", "A draft month is recalculated automatically"],
  "sal.basic": ["الراتب الأساسي", "Basic salary"], "sal.items": ["مخصصات واستقطاعات خاصة بالموظف", "Employee allowances & deductions"],
  "sal.addItem": ["إضافة بند", "Add item"], "sal.noItems": ["لا توجد بنود خاصة", "No items"], "sal.preview": ["معاينة صافي الشهر", "This month's net"],
  "sal.total": ["المجموع", "Total"], "sal.needName": ["اكتب اسماً لكل بند له مبلغ أو نسبة", "Give each item with an amount or a percentage a name"], "sal.recalculated": ["أُعيد حساب كشف الشهر", "Month recalculated"],
  "sal.approvedNote": ["الكشف معتمد؛ ستظهر التعديلات بعد إعادة فتحه وإعادة الحساب", "This month is approved; reopen and recalculate to apply"],
  "set.ruleActive": ["تفعيل القاعدة", "Rule on"], "set.scaleHint": ["عند الإيقاف لا يُحسب الراتب الاسمي من السلّم، ويُدخل يدوياً", "When off, the nominal salary is entered by hand"],
  "set.customRules": ["قواعد إضافية", "Custom rules"], "set.customRulesHint": ["مخصصات أو استقطاعات تضيفها بنفسك، تُطبّق عند إعداد الرواتب", "Allowances or deductions you add; applied when payroll is generated"],
  "set.addRule": ["قاعدة جديدة", "New rule"], "set.noCustomRules": ["لا توجد قواعد إضافية بعد", "No custom rules yet"],
  "set.ruleName": ["اسم القاعدة", "Rule name"], "set.ruleType": ["النوع", "Type"], "set.ruleValue": ["القيمة", "Value"],
  "set.ruleDegrees": ["الشهادة", "Degree"], "set.ruleShift": ["الدوام", "Shift"], "set.allDegrees": ["كل الشهادات", "All degrees"], "set.r.deductApprovedAbsence": ["استقطاع الغياب المعتمد", "Deduct approved absence"],
  "set.r.deductLate": ["استقطاع التأخير المعتمد", "Deduct approved lateness"], "set.r.dayBase": ["أيام الشهر في حساب اليومية", "Days per month for the daily rate"],
  "set.r.ordinaryPerYear": ["الاعتيادية سنوياً (يوم)", "Ordinary leave per year"], "set.r.ordinaryMaxBalance": ["أقصى رصيد اعتيادية متراكم", "Max ordinary balance"],
  "set.r.sickPerYear": ["المرضية سنوياً", "Sick leave per year"], "set.r.specialPerYear": ["الخاصة سنوياً", "Special leave per year"],
  "set.r.unpaidDeducts": ["الإجازة بدون راتب تُستقطع", "Unpaid leave is deducted"],
  "set.r.bonusYears": ["العلاوة كل (سنة)", "Bonus every (years)"], "set.r.thanksMonths": ["قدم كتاب الشكر (شهر)", "Seniority per thanks letter (months)"],
  "set.r.maxStage": ["آخر مرحلة", "Last stage"], "set.r.retirementAge": ["سن التقاعد", "Retirement age"], "set.r.promotionYears": ["سنوات الترفيع حسب الدرجة", "Promotion years by grade"],
  "set.r.promotionDays": ["التنبيه قبل الاستحقاق (يوم)", "Alert before dues (days)"], "set.r.contractDays": ["التنبيه قبل انتهاء العقد (يوم)", "Alert before contract end (days)"],
  "set.r.assignmentDays": ["التنبيه قبل انتهاء التكليف (يوم)", "Alert before assignment end (days)"], "set.r.retirementDays": ["التنبيه قبل التقاعد (يوم)", "Alert before retirement (days)"],
  "set.sec.payroll": ["الرواتب", "Payroll"], "set.sec.leave": ["الإجازات", "Leave"], "set.sec.career": ["الترقيات والعلاوات", "Promotions"],
  "set.sec.alerts": ["التنبيهات", "Alerts"], "set.rulesSaved": ["تم حفظ القواعد", "Rules saved"],
  "set.account": ["الحساب", "Account"], "set.signedAs": ["مسجّل باسم {name}", "Signed in as {name}"], "set.about": ["حول البرنامج", "About"],
  "set.aboutText": ["برنامج Windows محلي لإدارة بيانات موظفي القسم ومعاملاتهم الإدارية والمالية، مع أرشفة الكتب الرسمية وإصدار التقارير. يعمل دون إنترنت وتبقى البيانات على هذا الحاسوب.",
    "A local Windows program for the department's staff records, administrative and financial transactions, document archive and reports. Works offline; data stays on this computer."],
  "set.licences": ["المكتبات المستخدمة مرخّصة بتراخيص مفتوحة (MIT، BSD، Apache، OFL).", "Bundled libraries use permissive licences (MIT, BSD, Apache, OFL)."],
  "set.templates": ["قوالب الكتب الرسمية", "Official letter templates"], "set.templatesHint": ["استخدم {{full_name}} و{{job_title}} و{{today}}… لملء بيانات الموظف تلقائياً", "Use {{full_name}}, {{job_title}}, {{today}}… to fill employee data"],
  "set.newTemplate": ["قالب جديد", "New template"], "set.preview": ["معاينة", "Preview"], "set.resetSection": ["إرجاع القيم الافتراضية", "Restore defaults"],

  "upd.title": ["التحديثات", "Updates"], "upd.sub": ["الإصدارات الجديدة من GitHub مع التحقق من سلامة الملف", "New versions from GitHub, verified with SHA-256"],
  "upd.current": ["الإصدار الحالي", "Current version"], "upd.check": ["التحقق الآن", "Check now"], "upd.checking": ["جارٍ التحقق…", "Checking…"],
  "upd.upToDate": ["لديك أحدث إصدار", "You're up to date"], "upd.available": ["يتوفر الإصدار {v}", "Version {v} is available"],
  "upd.download": ["تنزيل", "Download"], "upd.downloading": ["جارٍ التنزيل…", "Downloading…"], "upd.verifying": ["جارٍ التحقق من سلامة الملف…", "Verifying…"],
  "upd.install": ["التثبيت وإعادة التشغيل", "Install and restart"], "upd.page": ["فتح صفحة الإصدارات", "Open releases page"],
  "upd.auto": ["التحقق التلقائي من التحديثات", "Check for updates automatically"], "upd.autoHint": ["بعد التشغيل بثوانٍ، مرة كل 6 ساعات كحد أقصى", "Shortly after start, at most every 6 hours"],
  "upd.releases": ["الإصدارات", "Releases"], "upd.latest": ["الأحدث", "Latest"], "upd.installed": ["المثبّت", "Installed"],
  "upd.banner": ["يتوفر إصدار جديد من UniStaff ({v})", "A new version of UniStaff is available ({v})"], "upd.view": ["عرض", "View"],
  "upd.desktopOnly": ["التثبيت متاح في نسخة سطح المكتب فقط", "Installing is available in the desktop app only"],
  "upd.e.offline": ["لا يوجد اتصال بالإنترنت", "No internet connection"], "upd.e.rate_limited": ["تجاوزت حد طلبات GitHub، حاول لاحقاً", "GitHub rate limit reached, try later"],
  "upd.e.certificate": ["تعذّر الاتصال الآمن (شهادة)", "Secure connection failed (certificate)"], "upd.e.dns": ["تعذّر الوصول إلى github.com", "Can't reach github.com"],
  "upd.e.timeout": ["انتهت مهلة الاتصال", "The connection timed out"], "upd.e.blocked": ["الاتصال محجوب", "The connection was blocked"],
  "upd.e.not_found": ["لم يتم العثور على الإصدارات", "Releases not found"], "upd.e.checksum_mismatch": ["الملف المنزّل تالف (لم يطابق SHA-256) وتم حذفه", "The download was damaged (SHA-256) and was deleted"],
  "upd.e.http": ["تعذّر جلب معلومات التحديث من GitHub", "GitHub did not return the update information"],
  "upd.e.no_checksum": ["لا توجد بصمة SHA-256 منشورة لهذا الملف", "No SHA-256 published for this file"], "upd.e.no_installer": ["هذا الإصدار بلا ملف تثبيت لـ Windows", "This release has no Windows installer"],

  "err.engine.title": ["توقف محرك البرنامج", "The engine stopped"], "err.engine.text": ["بياناتك محفوظة. أعد تشغيل المحرك للمتابعة؛ إن تكرر ذلك انسخ التفاصيل وأرسلها للدعم.",
    "Your data is safe. Restart the engine to continue; if it happens again, copy the details for support."],
  "err.engine.restart": ["إعادة تشغيل المحرك", "Restart the engine"], "err.page.title": ["تعذّر عرض هذه الصفحة", "This page could not be shown"], "err.page.text": ["بياناتك محفوظة. أعد المحاولة أو انتقل إلى قسم آخر.", "Your data is safe. Try again or open another section."],
  "err.engine.log": ["فتح السجل", "Open the log"],
  "err.wrong_pin": ["الرقم السري غير صحيح", "Wrong PIN"], "err.invalid_pin": ["الرقم السري يجب أن يكون من 4 إلى 8 أرقام", "The PIN must be 4 to 8 digits"],
  "err.pin_wait": ["محاولات كثيرة خاطئة، انتظر قليلاً", "Too many wrong tries; wait a moment"], "err.locked": ["البرنامج مقفل", "UniStaff is locked"],
  "err.no_scanner": ["الماسح الضوئي غير متصل", "The scanner is not connected"], "err.scan_no_paper": ["لا توجد ورقة في الماسح", "No paper in the scanner"],
  "err.scan_busy": ["الماسح مشغول، حاول بعد لحظات", "The scanner is busy; try again shortly"], "err.scan_offline": ["الماسح غير متاح أو مطفأ", "The scanner is offline"],
  "err.scan_paper_jam": ["انحشرت الورقة في الماسح", "Paper jam in the scanner"], "err.scan_cover_open": ["غطاء الماسح مفتوح", "The scanner cover is open"],
  "err.scan_failed": ["تعذّر المسح الضوئي", "Scanning failed"], "err.scan_timeout": ["لم يستجب الماسح في الوقت المحدد", "The scanner did not answer in time"],
  "err.scan_unsupported": ["المسح الضوئي متاح في نسخة Windows", "Scanning works in the Windows app"],
  "err.fp_columns": ["لم يُعثر على عمودي رقم البصمة والوقت؛ حدّدهما يدوياً", "Couldn't find the ID and time columns; choose them below"],
  "err.fp_no_punches": ["لم تُقرأ أي بصمة من الملف؛ تحقق من الأعمدة", "No punches were read; check the columns"],
  "err.required": ["هذا الحقل مطلوب", "This field is required"], "err.invalid": ["القيمة غير صحيحة", "Invalid value"],
  "err.date_order": ["تاريخ الانتهاء قبل تاريخ البداية", "End date is before the start date"], "err.duplicate": ["القيمة مستخدمة مسبقاً", "Already used"],
  "err.confirm_duplicate": ["يوجد سجل مشابه: {name}", "A similar record exists: {name}"], "err.forbidden": ["ليست لديك صلاحية لهذا الإجراء", "You don't have permission for this"],
  "err.bad_login": ["اسم المستخدم أو كلمة المرور غير صحيحة", "Wrong username or password"], "err.weak_password": ["كلمة المرور قصيرة (4 أحرف على الأقل)", "Password is too short (at least 4 characters)"],
  "err.busy": ["هناك عملية تعمل في الخلفية، انتظر انتهاءها", "A background job is running, please wait"], "err.not_found": ["السجل غير موجود", "Not found"],
  "err.last_admin": ["يجب أن يبقى مدير نظام فعّال واحد على الأقل", "Keep at least one active administrator"], "err.self_delete": ["لا يمكنك حذف حسابك", "You can't delete your own account"],
  "err.unsupported_file": ["نوع الملف غير مدعوم", "This file type isn't supported"], "err.too_large": ["الملف أكبر من 50 ميغابايت", "The file is larger than 50 MB"],
  "err.approved": ["الكشف معتمد؛ أعد فتحه أولاً", "This payroll is approved; reopen it first"], "err.payroll_changed": ["تغيّرت بيانات بعد إعداد الكشف؛ أعد الحساب ثم اعتمده", "Data changed after this payroll was prepared; recalculate, then approve"],
  "err.not_started": ["لم تبدأ هذه الإجازة بعد", "This leave has not started yet"], "err.already_setup": ["يوجد مدير نظام مسبقاً", "An administrator already exists"],
  "err.damaged_backup": ["ملف النسخة الاحتياطية تالف؛ لم يتغير شيء في بياناتك الحالية", "This backup is damaged; your current data was not touched"],
  "err.internal": ["حدث خطأ غير متوقع؛ لم يُحفظ شيء. التفاصيل في سجل المحرك.", "Something went wrong and nothing was saved. Details are in the engine log."],
  "err.bad_backup": ["الملف ليس نسخة احتياطية من UniStaff", "Not a UniStaff backup"],
  "err.not_empty": ["المثال يُضاف إلى نظام فارغ فقط", "The example can only be added to an empty system"], "err.over_balance": ["يتجاوز الرصيد المتبقي", "Exceeds the remaining balance"],
  "err.overlap": ["يتداخل مع سجل آخر", "Overlaps another record"], "err.empty_file": ["الملف فارغ", "The file is empty"],
  "err.no_name_column": ["لم يُعثر على عمود «الاسم الكامل»", "No 'Full name' column found"], "err.cancelled": ["تم الإلغاء", "Cancelled"],

  "job.export": ["تصدير", "Export"], "job.backup": ["نسخة احتياطية", "Backup"], "job.demo": ["إنشاء المثال", "Creating the example"], "job.update": ["تنزيل التحديث", "Downloading the update"], "job.scan": ["مسح ضوئي", "Scanning"],
  "job.cancel": ["إيقاف", "Cancel"],

  "pal.placeholder": ["ابحث عن صفحة أو موظف أو كتاب…", "Search pages, employees, documents…"], "pal.move": ["للتنقل", "move"], "pal.pages": ["الصفحات", "Pages"], "pal.records": ["السجلات", "Records"],
  "pal.actions": ["إجراءات", "Actions"],
  "sc.title": ["اختصارات لوحة المفاتيح", "Keyboard shortcuts"], "sc.search": ["البحث", "Search"], "sc.help": ["الاختصارات", "Shortcuts"],
  "sc.focus": ["وضع التركيز", "Focus mode"], "sc.close": ["إغلاق", "Close"], "sc.back": ["رجوع / تقدّم", "Back / forward"], "sc.undo": ["التراجع عن حذف / إعادته", "Undo / redo a deletion"],
  "sc.zoom": ["حجم النص", "Text size"], "sc.grid": ["التنقل في الجداول", "Move in tables"], "sc.new": ["سجل جديد", "New record"],
  "focus.exit": ["خروج (Esc)", "Exit (Esc)"], "arrange.done": ["تم", "Done"], "arrange.hide": ["إخفاء", "Hide"], "arrange.show": ["إظهار", "Show"],
  "win.min": ["تصغير", "Minimise"], "win.max": ["تكبير", "Maximise"], "win.restore": ["استعادة الحجم", "Restore"], "win.close": ["إغلاق", "Close"],
  "nav.expand": ["توسيع الشريط", "Expand"], "nav.collapse": ["طي الشريط", "Collapse"], "nav.label": ["أقسام البرنامج", "Sections"],
  "cal.prevYear": ["السنة السابقة", "Previous year"], "cal.nextYear": ["السنة التالية", "Next year"], "cal.prevMonth": ["الشهر السابق", "Previous month"], "cal.nextMonth": ["الشهر التالي", "Next month"],
  "theme.toggle": ["تبديل السمة", "Toggle theme"], "theme.toLight": ["الوضع الفاتح", "Light mode"], "theme.toDark": ["الوضع الداكن", "Dark mode"], "upd.icon": ["يتوفر تحديث", "Update available"],
  "list.title": ["القوائم المحفوظة", "Saved lists"],
  "list.hint": ["ما تكتبه في حقول العنوان الوظيفي والتخصص والجامعة والقسم وأسماء المستمسكات يُحفظ هنا ويظهر خياراً في المرة القادمة. اضغط على قيمة لتعديلها.",
    "Values typed for job title, specialization, university, department and paper names are kept here and offered next time. Click a value to rename it."],
  "list.job_title": ["العناوين الوظيفية", "Job titles"], "list.specialization": ["التخصصات", "Specializations"], "list.university": ["الجامعات", "Universities"],
  "list.department": ["الأقسام", "Departments"], "list.division": ["الشعب", "Divisions"], "list.unit": ["الوحدات", "Units"],
  "list.paper_type": ["أسماء المستمسكات", "Paper names"], "list.count": ["[[n:قيمة واحدة|قيمتان|# قيم|# قيمة|# قيمة]]", "[[n:# value|# values]]"], "list.addPh": ["إضافة قيمة…", "Add a value…"],
  "list.removeText": ["إزالة «{v}» من الخيارات؟ لا يتغير شيء في سجلات الموظفين.", "Remove “{v}” from the choices? Employee records stay as they are."],
  "list.newValue": ["«{v}» — قيمة جديدة تُحفظ مع السجل", "“{v}” — a new value, kept when you save"],
  "pap.formTitle": ["المستمسكات والملفات الممسوحة", "Papers and scanned files"],
  "pap.formAddMore": ["إضافة مستمسكات جديدة", "Add more papers"],
  "pap.formHint": ["امسح أو أرفق كل مستمسك كملف مستقل وسمّه (مثل: بطاقة السكن، أمر جامعي). الأسماء الجديدة تُحفظ لتختارها مع الموظفين التاليين.",
    "Scan or attach each paper as its own file and name it (e.g. residence card, university order). New names are kept for the next employees."],
  "pap.newNamed": ["مستمسك باسم جديد", "Paper with a new name"], "pap.namePh": ["اسم المستمسك", "Paper name"],
  "pap.noFileYet": ["لم يُمسح أو يُرفق ملف بعد", "No file scanned or attached yet"], "pap.needName": ["اكتب اسماً لكل مستمسك فيه ملف", "Give each paper with a file a name"],
  "emp.gradeHint": ["اختياري: اتركها فارغة إذا لم تكن للموظف درجة", "Optional: leave empty when the employee has no grade"],
  "lv.hourlyHint": ["الإجازة الزمنية جزء من يوم؛ تُحسب حسب قواعد الزمنيات في تبويب الحدود", "Part of a day; counted by the hourly-leave rules (Limits tab)"],
  "lim.tab": ["الحدود والزمنيات", "Limits & hourly"],
  "lim.limitTitle": ["حد الإجازات", "Leave limit"],
  "lim.limitHint": ["الأيام التي تزيد على الحد تُخصم من راتب الشهر التالي", "Days above the limit are deducted from the next month's salary"],
  "lim.allowed": ["المسموح", "Allowed"], "lim.daysEach": ["يوم في", "days per"], "lim.month": ["الشهر", "month"], "lim.year": ["السنة", "year"],
  "lim.types": ["الإجازات التي تُحسب ضمن الحد", "Leave types counted against the limit"],
  "lim.excessIs": ["خصم كل يوم زائد:", "Each extra day costs:"], "lim.daily": ["أجر يوم من الراتب", "One day's pay"], "lim.fixed": ["مبلغ أحدده", "An amount I set"],
  "lim.perDay": ["دينار عن اليوم", "IQD per day"],
  "lim.hourlyTitle": ["الإجازات الزمنية", "Hourly leave"],
  "lim.hourlyHint": ["تُحسب زمنيات الشهر وتُخصم من راتب الشهر التالي", "A month's hourly leave is deducted from the next month's salary"],
  "lim.hDays": ["تتحول إلى أيام غياب", "Turn into days of absence"], "lim.hAmount": ["مبلغ عن كل زمنية", "An amount for each"],
  "lim.hEvery": ["كل", "Every"], "lim.hMakeDay": ["زمنيات = يوم غياب واحد (يُخصم أجر يوم)", "hourly leaves = one day's absence (a day's pay)"],
  "lim.hEach": ["خصم كل زمنية", "Deduct for each"], "lim.hFree": ["زمنيات مسموحة بلا خصم كل شهر", "Free hourly leaves a month"],
  "lim.hFreeHint": ["0 = كلها تُحسب", "0 = all count"],
  "lim.nextMonth": ["تُطبّق القواعد عند احتساب رواتب الشهر التالي للإجازة. الباقي من الزمنيات (أقل من يوم) يُدوَّر داخل السنة.",
    "Applied when the payroll of the month after the leave is made. Hourly leave short of a day carries over within the year."],
  "lim.usageFor": ["إجازات شهر", "Leave of"], "lim.onlyOver": ["من عليه خصم فقط", "Only those with a deduction"],
  "lim.colDays": ["أيام الإجازة", "Leave days"], "lim.colExcess": ["فوق الحد", "Over the limit"], "lim.colHourly": ["الزمنيات", "Hourly"],
  "lim.colHourlyDays": ["تحولت إلى غياب", "As absence"], "lim.colDeduction": ["الخصم من راتب {m}", "Deducted from {m}"],
  "lim.carry": ["{n} مدوّرة", "{n} carried"], "lim.none": ["لا يوجد خصم لهذا الشهر", "No deductions for this month"],
  "adv.monthsHint": ["يُقسم المبلغ على عدد الأشهر ويُستقطع من الراتب تلقائياً", "The amount is split over the months and taken from the salary"],
  "adv.installmentHint": ["أو اكتب مبلغ القسط وتُحسب الأشهر", "Or give the installment and the months are worked out"],
  "adv.fineHint": ["تُفرض إذا لم يُسدد قسط في موعده، مع استقطاع المتأخر في الشهر التالي", "Charged when an installment is missed; the overdue amount is taken next month"],
  "adv.fineOn": ["غرامة", "fine"],
  "pay.code.leave_excess": ["إجازات فوق الحد", "Leave over the limit"], "pay.code.hourly_leave": ["إجازات زمنية", "Hourly leave"],
  "pay.code.advance_fine": ["غرامة تأخير سلفة", "Advance late fine"],
} as const satisfies Record<string, readonly [string, string]>;

export type Key = keyof typeof D;
export type Lang = "ar" | "en";
type Vars = Record<string, string | number>;

const plural = { ar: new Intl.PluralRules("ar"), en: new Intl.PluralRules("en") };
const FORM: Record<string, number> = { one: 0, two: 1, few: 2, many: 3, other: 4, zero: 4 };

/** `{x}` puts a value in the sentence. `[[n:one|two|few|many|other]]` (Arabic) or `[[n:one|other]]` (English) picks the
 *  form that agrees with the number n, where `#` is the number: 1 يوم واحد، 2 يومان، 3 أيام، 11 يوماً، 100 يوم. */
function fill(s: string, lang: Lang, vars?: Vars) {
  if (vars && s.includes("[[")) {
    s = s.replace(/\[\[(\w+):([^\]]+)\]\]/g, (_, k, list: string) => {
      const forms = list.split("|");
      const cat = plural[lang].select(Number(vars[k]));
      return (forms.length === 2 ? forms[cat === "one" ? 0 : 1] : forms[FORM[cat]]).replace("#", String(vars[k]));
    });
  }
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`)) : s;
}

export interface I18n {
  lang: Lang;
  dir: "rtl" | "ltr";
  setLang: (l: Lang) => void;
  t: (k: Key, vars?: Vars) => string;
  /** field label */ tf: (key: string) => string;
  /** option label */ to: (value: unknown) => string;
  /** kind title */ tk: (kind: string) => string;
  /** report title / extra label */ tr: (key: string) => string;
}

const Ctx = createContext<I18n>(null!);
const LS = "unistaff.lang";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem(LS) as Lang) || "ar");
  const dir = lang === "ar" ? "rtl" : "ltr";
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);
  const setLang = useCallback((l: Lang) => { localStorage.setItem(LS, l); setLangState(l); }, []);
  const value = useMemo<I18n>(() => {
    const i = lang === "ar" ? 0 : 1;
    return {
      lang, dir, setLang,
      t: (k, vars) => fill(D[k]?.[i] ?? k, lang, vars),
      tf: (key) => FIELDS[key]?.[i] ?? EXTRA[key]?.[i] ?? key,
      to: (v) => (v === null || v === undefined || v === "" ? "" : OPTIONS[String(v)]?.[i] ?? String(v)),
      tk: (kind) => KINDS[kind]?.[i] ?? kind,
      tr: (key) => REPORTS[key]?.[i] ?? EXTRA[key]?.[i] ?? FIELDS[key]?.[i] ?? key,
    };
  }, [lang, dir, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);

/** What an entry of the activity log is about, in the interface's language (the engine writes plain keys and numbers). */
export function logSummary({ t, tf, to, tr }: I18n, r: { action: string; entity: string | null; summary: string }): string {
  const s = r.summary || "";
  let m: RegExpExecArray | null;
  if ((m = /^(\d+) rows\.(\w+)$/.exec(s))) return `${t("c.records", { n: Number(m[1]) })} · ${m[2].toUpperCase()}`;
  if ((m = /^(\d+) employees$/.exec(s))) return t("c.records", { n: Number(m[1]) });
  if ((m = /^(\d+) added, (\d+) skipped, (\d+) failed$/.exec(s))) return `${t("emp.import.done", { n: Number(m[1]) })}${m[2] !== "0" ? ` · ${t("emp.import.skipped", { n: m[2] })}` : ""}`;
  if ((m = /^(\w+)\.(pdf|xlsx)$/.exec(s))) return `${tr(m[1])} · ${m[2].toUpperCase()}`;
  if (r.entity === "lists" && (m = /^(\w+): (.*)$/.exec(s))) return `${tf(m[1])}: ${m[2]}`;
  if (["advances", "advance_payments"].includes(r.entity ?? "") && /^[\d.]+$/.test(s)) return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Number(s));
  if (s === "rules" || s === "lock" || s === "photo") return "";
  if (s === "resume") return t("lv.resume");
  return to(s) === s ? tf(s) : to(s);
}

/** Translate an engine error code into a sentence. */
export function errorText(t: I18n["t"], e: any): string {
  const code = e?.code as string | undefined;
  const key = `err.${code}` as Key;
  if (code && key in D) return t(key, { n: e?.data?.n ?? 0, name: e?.data?.other?.full_name ?? e?.data?.other?.subject ?? "" });
  const ukey = `upd.e.${code}` as Key;
  if (code && ukey in D) return t(ukey);
  return code || !e?.message ? t("c.unknownError") : e.message;
}
