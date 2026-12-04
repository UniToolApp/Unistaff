<div dir="rtl">

<p align="center"><img src="docs/assets/icon.png" width="96" alt="أيقونة UniStaff"></p>

<h1 align="center">UniStaff</h1>
<p align="center">نظام إدارة القسم على حاسوب Windows واحد: الموظفون والكتب الرسمية والإجازات والرواتب والتقارير. يعمل دون إنترنت وتبقى بياناتك على الجهاز.</p>

<p align="center">
  <a href="https://github.com/UniToolApp/Unistaff/releases/latest"><img alt="أحدث إصدار" src="https://img.shields.io/github/v/release/UniToolApp/Unistaff?label=release&color=2e7d57"></a>
  <a href="https://github.com/UniToolApp/Unistaff/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/UniToolApp/Unistaff/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="المنصة" src="https://img.shields.io/badge/platform-Windows-0078d4">
  <img alt="بدون إنترنت" src="https://img.shields.io/badge/data-offline-2e7d57">
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="https://github.com/UniToolApp/Unistaff/releases/latest">التنزيل</a> ·
  <a href="docs/GUIDE.ar.md">دليل الاستخدام</a> ·
  <a href="docs/ARCHITECTURE.md">البنية التقنية</a> ·
  <a href="CHANGELOG.md">سجل التغييرات</a>
</p>

---

## لقطات من البرنامج

<p align="center"><img src="docs/screenshots/dashboard.png" width="860" alt="لوحة التحكم"></p>

<table>
  <tr>
    <td><img src="docs/screenshots/employee-file.png" alt="ملف الموظف"></td>
    <td><img src="docs/screenshots/leave-limits.png" alt="حدود الإجازات والزمنيات"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/payroll.png" alt="كشف الرواتب"></td>
    <td><img src="docs/screenshots/reports.png" alt="التقارير"></td>
  </tr>
</table>

## المزايا

| المجال | ماذا يقدّم |
|---|---|
| **ملف الموظف** | البيانات الشخصية والوظيفية والشهادة، الدرجة والمرحلة (اختياريتان)، مدة الخدمة، العلاوة والترفيع القادمان، رصيد الإجازات، راتب الشهر، كل المعاملات على خط زمني واحد، وطباعة الملف كاملاً PDF. |
| **المستمسكات الرسمية** | أمر التعيين وبطاقة السكن والشهادة وغيرها، كل مستمسك ممسوح أو مرفق كملف مستقل، مع تنبيه قبل انتهاء الصلاحية. |
| **الكتب الرسمية** | الوارد والصادر بكل أنواعه، إرفاق PDF وصور، بحث بالرقم والتاريخ والنوع، وإنشاء الكتب من قوالب. |
| **الإجازات** | الطلب والموافقة والمباشرة، أرصدة سنوية مع التدوير، حد شهري أو سنوي للإجازات، وإجازات زمنية تُخصم من راتب الشهر التالي. |
| **الرواتب** | كشف شهري بالمخصصات والاستقطاعات وقطع الراتب والمكافآت وأقساط السلف. **حملة البكالوريوس** في الدوام المسائي لهم **سطر مسائي منفصل**. مقارنة الأشهر وسجل كل تغيير مالي. |
| **السلف** | تسديد على عدد أشهر تحدده أو بقسط ثابت، مع غرامة تأخير اختيارية. |
| **المسار الوظيفي** | العلاوات والترفيعات القادمة، سجل الترقيات، النقل والتنسيب. |
| **المتابعة** | التكليفات، الحضور والغياب، الشكر والعقوبات، الدورات والإيفادات، التقييم والعقود والتقاعد، العهد، المهام. |
| **القوائم المحفوظة** | العناوين الوظيفية والتخصصات والجامعات والأقسام تُكتب مرة وتُعرض خياراتٍ بعدها. |
| **الأرشيف والتقارير** | بحث شامل في كل شيء، و14 تقريراً تُصدَّر إلى Excel وPDF بالعربية أو الإنجليزية، بألوان القسم. |
| **النظام** | بلا تسجيل دخول (مستخدم واحد على حاسوب واحد)، سجل عمليات يُظهر القيم قبل التعديل وبعده، نسخ احتياطي واستعادة، قواعد رواتب وإجازات قابلة للتعديل، وتحديثات من GitHub مع التحقق من سلامة الملف. |

## التثبيت

1. نزّل `UniStaff_x.y.z_x64-setup.exe` من [أحدث إصدار](https://github.com/UniToolApp/Unistaff/releases/latest) وشغّله؛ لا يحتاج صلاحيات المدير.
2. إذا ظهر تحذير «Windows protected your PC» اختر **More info ← Run anyway**، لأن البرنامج غير موقّع رقمياً بعد.
3. افتح البرنامج. زر **تجربة بمثال** في لوحة التحكم يملأه ببيانات تجريبية لاستكشاف كل الأقسام.

للتأكد من سلامة الملف قارن بصمته مع `SHA256SUMS.txt` في صفحة الإصدار:

```bash
certutil -hashfile UniStaff_x.y.z_x64-setup.exe SHA256
```

## البناء من المصدر

المتطلبات: Python 3.11 أو أحدث، وNode 20 أو أحدث، وRust المستقر، وWebView2 (موجود أصلاً في Windows 10 و11).

```bash
cd engine && python -m pip install -c constraints.txt -e ".[dev]" && python -m pytest -q
cd app && npm ci && npm run build
```

للتشغيل في المتصفح دون بناء النافذة المكتبية:

```bash
./scripts/start-web.sh
```

## كيف يعمل

نافذة Tauri 2 ترسم الواجهة بـ React، ومحرك Python مجمّد بـ PyInstaller ومضمّن في المثبّت يدير قاعدة SQLite ويجيب عبر JSON-RPC. التفاصيل في [ARCHITECTURE.md](docs/ARCHITECTURE.md).

## بياناتك

كل البيانات في `%APPDATA%\com.uni.unistaff`: قاعدة البيانات والملفات المرفقة والنسخ الاحتياطية. من الإعدادات ← البيانات تُنشئ نسخة احتياطية أو تستعيدها.

---

<p align="center">صُنع بواسطة Uni</p>

</div>
