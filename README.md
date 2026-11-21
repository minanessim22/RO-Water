# Panorama Factory Station · Shift Log
## محطة مصنع بانوراما — سجل الوردية

تطبيق ويب تقدمي (PWA) للعمل بدون إنترنت (Offline-First) لمتابعة محطة معالجة المياه الصناعية وتسجيل الورديات والتحاليل وخزانات المياه وساعات العمل.

تمت ترقية المشروع بنجاح من Vanilla JS/HTML إلى **Vite + React 18 + TypeScript (Strict Mode)** مع الحفاظ التام 100% على نفس التوافقية وقواعد البيانات والتخزين المحلي.

---

## 🛠️ بنيان المشروع (Architecture)

```
RO-Water/
├── src/
│   ├── api/             # عميل Supabase REST الآمن ومزامنة الجلسات
│   ├── domain/          # منطق الأعمال الصافي (Business Logic) ومغلف بـ Unit Tests
│   │   ├── types.ts           # جميع الأنواع والواجهات (TypeScript Interfaces)
│   │   ├── arabicNum.ts       # معالجة الأرقام العربية والمشرقية (٠-٩)
│   │   ├── tz.ts              # توقيت القاهرة الصارم (Africa/Cairo)
│   │   ├── limits.ts          # حدود ومعايير TDS والتنبيهات
│   │   ├── tanks.ts           # محاكاة مستويات الخزانات وتدفق المياه
│   │   ├── buildMsg.ts        # بناء نصوص الأحداث التلقائية
│   │   ├── blendCalc.ts       # حاسبة الخلط الدقيقة
│   │   └── timesheetCalc.ts   # حسابات أوقات الدوام والتأخير والإضافي
│   ├── offline/         # محرك المزامنة الفردي وإدارة localStorage
│   ├── store/           # حالة التطبيق الموحدة (AppContext) عبر React Context
│   ├── components/      # مكونات واجهة المستخدم (UI Components)
│   │   ├── modals/            # النوافذ المنبثقة المبنية على Native <dialog>
│   │   └── views/             # شاشات الدخول، التحاليل، الحاسبة، ودفتر الحضور
│   ├── export/          # تصدير Excel (XLSX Dynamic Import) و CSV وصور PNG
│   ├── App.tsx          # المكون الجذري وتوجيه الشاشات
│   └── main.tsx         # نقطة الدخول وتأمين Clickjacking
├── tests/               # 23 اختبار وحدة شامل لطبقة الـ Domain
├── legacy/              # نسخة احتياطية من الملفات القديمة الأصلية (v33)
├── dist/                # حزمة الإنتاج الجاهزة للنشر (Production Build)
├── style.css            # نظام الألوان Obsidian Pro Dark الزجاجي الفاخر
├── sw.js                # Service Worker (Plantlog-v34) لتخزين الـ App Shell
└── index.html           # صفحة الدخول المحدثة بـ CSP قوي
```

---

## 🚀 التشغيل والتطوير (Development & Build)

### 1. تشغيل الاختبارات (Domain Unit Tests)
```bash
node --experimental-strip-types --test tests/domain/*.test.ts
```
> النتيجة: 23/23 اختبار ناجح (Pass).

### 2. الفحص النوعي (Type Check)
```bash
node node_modules/typescript/lib/tsc.js --noEmit
```
> النتيجة: 0 أخطاء (Strict Clean).

### 3. بناء نسخة الإنتاج (Production Build)
```bash
ESBUILD_BINARY_PATH=/data/user/0/com.agy/files/usr/bin/esbuild node node_modules/vite/bin/vite.js build
```

---

## 🔒 عقد التوافقية والأمان (Compatibility Contract)
- **Supabase Backend**: نفس الجداول (`log`, `user_roles`, `app_settings`, `timesheet`) والأعمدة دون أي تعديل.
- **Local Storage**: الحفاظ التام على مفاتيح الجلسات وقوائم الانتظار القديمة:
  - `plantlog_sess`
  - `plantlog_queue`
  - `plantlog_cache`
  - `plantlog_tsq`
  - `plantlog_sched`
- **PWA Cache**: الترقية التلقائية إلى `plantlog-v34` مع تنظيف كاش `plantlog-v33` فور التنشيط.
- **Clickjacking Protection**: حماية الإطارات عبر `window.top.location.href = window.self.location.href`.
- **Dynamic Imports**: استدعاء مكتبة `xlsx` ديناميكياً فقط عند التصدير لتقليل حجم الحزمة الابتدائية إلى أدنى حد.
