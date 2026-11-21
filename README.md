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
- **على بيئة الحاسب العادي أو السيرفر (Ubuntu / macOS / Windows):**
```bash
npm install
npm run build
```
- **على بيئة الأندرويد (Antigravity / Termux):**
```bash
npm run postinstall
ESBUILD_BINARY_PATH=/data/user/0/com.agy/files/usr/bin/esbuild npm run build
```

---

## 📱 ملاحظات وتعديلات بيئة أندرويد (Android Notes)

بسبب القيود الأمنية الخاصة بنظام Android على الذاكرة المشتركة (`/storage/emulated/0` مقيدة بـ `noexec`)، تم إدراج سكريبت تلقائي `scripts/patch-android.mjs` يعمل كـ `postinstall`:
1. **Rollup Native Fallback**:
   - لا يمكن تحميل إضافات Node الثنائية (`.node` addons مثل `@rollup/rollup-android-arm64`) من مسار مشترك يحتوي على علامة `noexec`.
   - يقوم السكريبت بتوجيه Rollup داخلياً تلقائياً إلى حزمة `@rollup/wasm-node/dist/native.js` التي تعمل 100% عبر WebAssembly الخالص.
2. **Esbuild Daemon CWD**:
   - خدمة `esbuild` في وضع الخدمة تتطلب تشغيلها من مسار نظام تشغيل مسموح فيه بالـ execution (`/data/user/0/com.agy/files`) لتفادي مشكلة EACCES.
3. **Vite Config Bundler (`absWorkingDir`)**:
   - تم تعديل دالة `bundleConfigFile` في كاش Vite لحذف مسار `absWorkingDir` الصريح الذي يسبب تعذر حل المسارات الثنائية لمكتبات Go داخل مساحة تخزين أندرويد.
4. **توليد Service Worker التلقائي (`generate-sw.mjs`)**:
   - يتولّد ملف `sw.js` في كل عملية بناء مباشرة من `.vite/manifest.json` لضمان تضمين الـ Hashed Assets الدقيقة وحذف الكاش القديم `plantlog-v33` تلقائياً.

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
