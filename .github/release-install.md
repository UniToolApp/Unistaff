### التثبيت

1. نزّل ملف `UniStaff_x.y.z_x64-setup.exe` من الأسفل وشغّله (لا يحتاج صلاحيات المدير).
2. إذا ظهرت رسالة «Windows protected your PC» اضغط **More info** ثم **Run anyway** — البرنامج غير موقّع رقمياً بعد.
3. للتأكد من سلامة الملف قارن بصمته مع `SHA256SUMS.txt`:
   ```
   certutil -hashfile UniStaff_x.y.z_x64-setup.exe SHA256
   ```

يحدّث البرنامج نفسه من صفحة **التحديثات** داخله، وبياناتك تبقى كما هي.
