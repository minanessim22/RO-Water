# Panorama Factory Station · Shift Log
## محطة مصنع بانوراما — سجل الوردية

تطبيق ويب تقدمي (PWA) للعمل بدون إنترنت (Offline-First) لمتابعة محطة معالجة المياه الصناعية، وتسجيل الورديات والتحاليل وخزانات المياه وساعات العمل.

هذا المستودع يحوي **ترحيلاً قيد التنفيذ** للتطبيق من Vanilla JS/HTML إلى **Vite 5 + React 18 + TypeScript (Strict Mode)**.

> **حالة النشر (Deployment status) — 24 نوفمبر 2026**
>
> - فرع **`main` هو المشروع الرسمي** الآن (Vite 5 + React 18 + TypeScript). الموقع المباشر **`https://panorama.qd.je`** يُنشر من **`dist/`** عبر GitHub Actions (Pages source = GitHub Actions)، والبناء الحي مطابق لشجرة `main`.
> - نسخة **v33** محفوظة كاملة في `legacy/` + `public/`، وكذلك في الوسم `v33-live-backup` والفرع `legacy/v33-backup` للرجوع السريع.
> - النشر **يدوي فقط** عبر `.github/workflows/deploy.yml` (trigger وحيد `workflow_dispatch`): `target=new` ينشر نسخة React من `dist/`، و`target=legacy` يعيد v33 من `legacy/`+`public/` (مسار التراجع). لا `push` ولا `pull_request` ولا `schedule` ولا `workflow_run`.
> - جذر الفرع يحتوي `index.html` يشير إلى `/src/main.tsx`؛ خدمة **جذر الفرع** عبر Pages تنتج صفحة فارغة. تُخدَم **`dist/`** فقط.

---

## 🛠️ بنيان المشروع (Architecture)

```
RO-Water/
├── src/
│   ├── api/             # عميل Supabase REST الآمن ومزامنة الجلسات
│   ├── boot/            # تهيئة أولية قبل أول paint (phone.ts)
│   ├── domain/          # منطق الأعمال الصافي (Business Logic) ومغطى جزئياً بـ Unit Tests
│   │   ├── types.ts           # جميع الأنواع والواجهات (TypeScript Interfaces)
│   │   ├── arabicNum.ts       # معالجة الأرقام العربية والمشرقية (٠-٩)
│   │   ├── tz.ts              # توقيت القاهرة الصارم (Africa/Cairo)
│   │   ├── limits.ts          # حدود ومعايير TDS والتنبيهات
│   │   ├── tanks.ts           # محاكاة مستويات الخزانات وتدفق المياه
│   │   ├── buildMsg.ts        # بناء نصوص الأحداث التلقائية
│   │   ├── blendCalc.ts       # حاسبة الخلط الدقيقة
│   │   └── timesheetCalc.ts   # حسابات أوقات الدوام والتأخير والإضافي
│   ├── offline/         # محرك المزامنة وإدارة localStorage
│   ├── store/           # حالة التطبيق الموحدة (AppContext) عبر React Context
│   ├── components/      # مكونات واجهة المستخدم (UI Components)
│   │   ├── modals/            # النوافذ المنبثقة المبنية على Native <dialog>
│   │   ├── views/             # شاشات الدخول، التحاليل، الحاسبة، دفتر الحضور، ولوحة التحليلات
│   │   └── charts/            # رسوم SVG خالية من المكتبات (مساحة، أعمدة، خريطة حرارية، خط مكثّف)
│   ├── export/          # تصدير Excel (xlsx من CDN بـ SRI عند التصدير) و CSV وصور PNG
│   ├── App.tsx          # المكون الجذري وتوجيه الشاشات
│   └── main.tsx         # نقطة الدخول وحماية الإطارات (Clickjacking)
├── scripts/             # generate-sw.mjs · verify-dist.mjs · test-server.mjs · patch-android.mjs
├── tests/               # 62 اختباراً: 54 Domain في 9 ملفات + 6 SW + differential + storageCompat
├── docs/                # PARITY_AUDIT · VERIFICATION · DESIGN_ALIGNMENT
├── legacy/              # نسخة v33 الأصلية الوحيدة (app.js · index.html · style.css · sw.js)
├── public/              # الأصول المخدومة: CNAME · manifest.webmanifest · icon-192/512.png
├── dist/                # ⚠️ ناتج بناء مولّد وغير مُتتبَّع في git (gitignored)
├── style.css            # نظام التصميم Obsidian Telemetry (أعيدت كتابته — انظر docs/DESIGN_ALIGNMENT.md)
└── index.html           # نقطة دخول Vite (ليست صفحة قابلة للنشر مباشرة)
```

`dist/sw.js` هو الـ Service Worker `plantlog-v34-<hash>`، يُولَّد وقت البناء عبر `scripts/generate-sw.mjs`. **لا يوجد `sw.js` ولا `app.js` في جذر المستودع:** نسخة v33 في `legacy/` فقط، والأصول المخدومة (CNAME والأيقونات وmanifest) في `public/` وينسخها Vite إلى `dist/`.

---

## 🧭 System Blueprint (EGM)

### System Overview
Static single-page PWA built by Vite from `src/` and published as `dist/`. `src/main.tsx` mounts React (`src/App.tsx`); `src/store/AppContext.tsx` owns remote state; `src/api/supabase.ts` speaks the Supabase REST/auth contract; `src/offline/*` owns `localStorage` queues and single-flight sync; `src/domain/*` is pure business logic; `src/components/views/AnalyticsView.tsx` renders the analytics dashboard purely from `src/domain/analytics.ts`; `src/export/*` produces XLSX/CSV/PNG artifacts. `scripts/generate-sw.mjs` derives the service worker from the Vite build manifest, and `.github/workflows/deploy.yml` publishes `dist/` to GitHub Pages on manual dispatch only.

### Local Interface & Invariants
- `index.html` — Vite entry and security contract. Invariant: scripts load only from `'self'` and cdnjs; styles allow `'self'` plus Google Fonts and `'unsafe-inline'`; images allow `'self'`, `data:` and `blob:`; `connect-src` is limited to the Supabase origin; `object-src` and `form-action` are `'none'`; `base-uri` is `'self'` ([index.html:CSP]). No inline script and no `eval` is permitted.
- `vite.config.ts` — `base: '/'` keeps assets root-relative; `build.manifest: true` is required by the service-worker generator; the `rollup/parseAst` alias applies on Android only ([vite.config.ts:base], [vite.config.ts:build]).
- `tsconfig.json` — `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `noEmit`, `jsx: react-jsx`, and `include: ["src"]` ([tsconfig.json:compilerOptions]).
- `package.json` — the scripts are the build contract: `build` runs `tsc` → `vite build` → `generate-sw.mjs` → `verify-dist.mjs`; `test` runs the Node test runner over `tests/`; `postinstall` runs `scripts/patch-android.mjs` ([package.json:scripts]).

### Subdirectories & System Boundaries
- `src`: [./src/README.md](./src/README.md) — application source: UI components, store, API client, offline queue, domain logic, exports.
- `scripts`: [./scripts/README.md](./scripts/README.md) — build-time generators and verifiers (service worker, dist checks, Android patch, local static server).
- `tests` — test-only (`tests/domain/*`, `differential`, `storageCompat`, `sw`); no runtime contract.
- `docs` — parity audit, verification log, design alignment records; no code.
- `legacy` — archived v33 app (`app.js`, `index.html`, `style.css`, `sw.js`) used only by the `target=legacy` rollback; excluded from the build.
- `public` — served assets (`CNAME`, `manifest.webmanifest`, icons) copied verbatim into `dist/`.
- `.github/workflows/deploy.yml` — manual Pages deployment: `workflow_dispatch` with `target=new|legacy`; each target's build/assembly step verifies its own CNAME (`dist/CNAME` for `new`, `_site/CNAME` for `legacy`), then a shared step rejects any published `index.html` that references `/src/main.tsx`, before `upload-pages-artifact` + `deploy-pages` ([.github/workflows/deploy.yml:Verify published index.html]).

### Global Invariants
- Storage keys are a compatibility contract: `plantlog_sess`, `plantlog_queue`, `plantlog_cache`, `plantlog_tsq`, `plantlog_sched` ([src/offline/storage.ts:OfflineStorage], [src/api/supabase.ts:setSession]).
- Supabase contract: same REST endpoints and tables (`log`, `user_roles`, `app_settings`, `timesheet`); no schema change lives in this repository ([src/api/supabase.ts:api]).
- The published `dist/` must contain `CNAME` (`panorama.qd.je`, exactly 14 bytes) and must not reference `/src/main.tsx` ([.github/workflows/deploy.yml:Verify build output]).
- The service-worker cache name derives from the sorted precache list hash, and activation deletes every other cache ([scripts/generate-sw.mjs:generateServiceWorker]).

### Global Side Effects
- Network: Supabase REST/auth calls ([src/api/supabase.ts:api]); lazy `xlsx@0.18.5` fetch from cdnjs with SRI on the first export only ([src/export/xlsxExport.ts:loadXlsx]).
- Browser storage: `localStorage` session/queue/cache/schedule keys, and service-worker `Cache` entries.
- Build output: writes the gitignored `dist/` (including generated `dist/sw.js`) and copies `public/`.
- Deployment: GitHub Pages artifacts through Actions; no automatic trigger.

### System Verification
- Run: `pnpm test`
- Build gate: `pnpm run build` (tsc → Vite build → service worker → `verify-dist`)

---

## ✅ المتطلبات المسبقة (Prerequisites)

- **Node.js 22+** (تم التحقق على Node v24.21.0 — انظر [`docs/VERIFICATION.md`](docs/VERIFICATION.md)).
- **pnpm 9+** — الـ lockfile المعتمد هو `pnpm-lock.yaml` (lockfileVersion 9.0).
- متصفح حديث (Chrome/Edge/Safari) للـ PWA.
- لا تحتاج إلى تثبيت أي شيء عالمياً غير pnpm.

> `package-lock.json` موجود لكنه **قديم** (سبق إضافة `rollup`/`postcss`/`@rollup/rollup-win32-x64-msvc`) ولا يُستخدم. لا تستخدم `npm ci` — قد يفشل أو يثبّت شجرة ناقصة.

---

## 📦 التثبيت (Install)

الأمر الذي نجح فعلياً على بيئة التحقق:

```bash
pnpm install --node-linker=hoisted --shamefully-hoist
```

- `.npmrc` في المستودع يحتوي `node-linker=hoisted` مسبقاً.
- `pnpm install` الافتراضي (أو `npm ci`) أعطى شجرة **ناقصة** هنا (rollup / postcss / @esbuild/win32-x64 / @rollup/rollup-win32-x64-msvc) وفشل `vite build` بعده. التفاصيل في [`docs/VERIFICATION.md`](docs/VERIFICATION.md) → §1.
- سكربت `postinstall` (`scripts/patch-android.mjs`) يتخطى نفسه تلقائياً على غير Android.

---

## 🚀 الأوامر (Scripts)

| الأمر | ما يفعله |
|---|---|
| `pnpm dev` | خادم التطوير على `http://127.0.0.1:5173` |
| `pnpm typecheck` | فحص الأنواع `tsc --noEmit` (strict) |
| `pnpm build` | `tsc` + `vite build` + توليد `dist/sw.js` + `verify-dist` |
| `pnpm preview` | معاينة `dist/` المبنية على `http://127.0.0.1:4173` |
| `pnpm test` | 26 اختباراً وقت التحقق (23 Domain في 7 ملفات + SW + differential + storageCompat) |
| `pnpm preview:local` | خادم محلي بديل من `scripts/test-server.mjs` |

> `pnpm test` يشغّل `tests/sw.test.mjs` الذي يفحص `dist/sw.js`، لذلك **يجب بناء `dist/` قبل تشغيل الاختبارات كاملة**.
> `tests/differential.test.mjs` يقارن مع `legacy/app.js`: بحسب `docs/VERIFICATION.md` كان يطبع 5 فروقات ويخرج بالكود 0؛ بعد ذلك عُدِّل ليُفشل عند أي فرق **غير مسموح** (الـ 5 صارت مسجّلة كفروقات مسموحة). إذا شغّلت الاختبارات اليوم فاعتبر أي فشل في هذا الملف إشارة حقيقية.

---

## 💻 التشغيل محلياً (Run locally)

```bash
pnpm install --node-linker=hoisted --shamefully-hoist
pnpm dev
# افتح http://127.0.0.1:5173
```

لمعاينة **نسخة الإنتاج** كما ستُنشر:

```bash
pnpm build
pnpm preview   # http://127.0.0.1:4173
```

ملاحظات:
- التطبيق يحتاج اتصالاً بـ Supabase (`connect-src` داخل CSP في `index.html`) أو بيانات مخزّنة مسبقاً في `localStorage`؛ بدون ذلك سيقف على شاشة الدخول.
- **لا تستخدم حساب إنتاج حقيقي للاختبار**؛ كل الاختبارات الموثقة جرت على ردود mock.
- `pnpm build` يعيد كتابة `dist/` بالكامل ويولّد `dist/sw.js` جديداً — لا تعتمد على `dist/` قديم في git (غير مُتتبَّع).

---

## 🔎 ما تم التحقق منه فعلياً (Verified)

بتاريخ 23 نوفمبر 2026، ووفق [`docs/VERIFICATION.md`](docs/VERIFICATION.md):

- `tsc --noEmit` → **exit 0** بلا تشخيصات (`strict: true`).
- الاختبارات → **36 pass / 0 fail** (28 Domain في 8 ملفات منها `jwt.test.ts` + 6 اختبارات لـ `sw.test.mjs` + `differential.test.mjs` + `storageCompat.test.mjs`).
- البناء → **PASSED**، `dist verification PASSED`، والـ SW يُولَّد لكل بناء (اسم الكاش يتغيّر مع الـ hash، مثلًا `plantlog-v34-<hash>`) ويحتوي **7 أصول precached** بعد إزالة chunk `xlsx`.
- أحجام الحزمة (آخر بناء موثّق، الجولة الثالثة): app JS **214.24 kB** (gzip 68.81)، CSS **30.72 kB** (gzip 7.11)، **بلا أي chunk لـ `xlsx`** (كان 428.98 kB) — المكتبة تُحمَّل من cdnjs عند التصدير فقط.
- 42 لقطة شاشة (بعد/قبل) على 3 مقاسات و0 أخطاء console/page في Chrome headless، على خلفية Supabase وهمية (اللقطات **قبل** تعديلات التباين الأخيرة).
- **فحص تباين WCAG آلي** على `style.css`: 32 زوجاً، **0 إخفاق مطلوب** — نص ≥ 4.5:1 وعناصر واجهة ≥ 3:1 (بعد تغيير ألوان الزر الرئيسي و`text-tertiary`).
- **23/23 فحصاً سلوكياً** على البناء الفعلي (Playwright): 9 في الجولة الثانية (A8/A9/A10، تحذير الخروج، T8/T9، `html.phone`، xlsx عبر CDN مع SRI ثم CSV عند الحجب) + 7 في الجولة الثالثة (L11, M11, M8, T7, M1, O7, C7) + 5 لترقية الـ Service Worker (v33 → v34 بنفس الأصل: الجلسة باقية، الطابور اتزامن، الكاش بيخدم أوفلاين، وكاش v33 اتمسح).

> ℹ️ `docs/PARITY_AUDIT.md` **لقطة تاريخية** لحالة الفرع قبل جولات الإصلاح؛ في أولها ملاحظة بالبنود التي عُولجت. سجل الجولات (قبل/بعد) في `docs/VERIFICATION.md` (أقسام **Round 2** و**Round 3**).

- **إعادة تمثيل CI محلياً** بـ **pnpm 9.15.9** (نفس النسخة المثبتة في الـ workflow): `pnpm install --frozen-lockfile` → typecheck → build → verify-dist → test كلها exit 0. ده يثبت توافق الـ lockfile مع pnpm 9، لكنه **مش** تشغيل GitHub Actions حقيقي.

**لم يُنفَّذ** (لا تعتبره أخضر): Lighthouse، حسابات Supabase حقيقية/RLS، تصدير PNG في متصفح حقيقي، ترقية SW على Safari/Firefox أو جهاز حقيقي، تشغيل GitHub Actions فعلياً، وأي نشر على Pages.

---

## 🧾 المستندات المرجعية (Docs)

| الملف | ماذا يحتوي |
|---|---|
| [`docs/PARITY_AUDIT.md`](docs/PARITY_AUDIT.md) | تدقيق مطابقة 95 بنداً بين `legacy/app.js` (v33) والنسخة React: 61 OK · 29 GAP · 4 IMPROVED · 1 UNVERIFIED، مع الأدلة والملفات والأسطر. |
| [`docs/VERIFICATION.md`](docs/VERIFICATION.md) | سجل ما نُفِّذ فعلاً في كل جولة (typecheck، 36 اختبار، بناء + verify-dist، 42 لقطة شاشة، 21 فحص Playwright، ترقية SW، محاكاة CI بـ pnpm 9) وما **لم** يُنفَّذ. |
| [`docs/DESIGN_ALIGNMENT.md`](docs/DESIGN_ALIGNMENT.md) | كيف طُبِّق نظام التصميم "Obsidian Telemetry" على نسخة React، والانحرافات المقصودة عن المواصفة، وما لم يتغيّر من سلوك. |

---

## 🚢 النشر على GitHub Pages (يدوي فقط — manual only)

الـ workflow: **Actions → «Deploy to GitHub Pages (manual only)» → Run workflow**. الـ trigger الوحيد هو `workflow_dispatch` — لا `push` ولا `pull_request` ولا `schedule` ولا `workflow_run`.

المدخلات:
- `target` (مطلوب): `new` = بناء نسخة React ونشرها · `legacy` = نشر نسخة v33 من `legacy/` و`public/` **بدون build** (مسار التراجع).
- `ref` (اختياري): فرع / وسم / commit للبناء منه؛ الافتراضي هو الـ commit الذي بدأ منه التشغيل.

### target=new — بناء ونشر نسخة React

بالترتيب:
1. `actions/checkout` (على `ref` إن مُرِّر) ← `pnpm/action-setup` (pnpm 9) ← `actions/setup-node` (Node 22، cache: pnpm).
2. `pnpm install --frozen-lockfile --node-linker=hoisted --shamefully-hoist`
3. `pnpm run typecheck`
4. `pnpm run build`
5. `pnpm test`
6. **تحقق قبل الرفع (يفشل الـ workflow):** `dist/index.html` موجود، `dist/CNAME` موجود وقيمته `panorama.qd.je` بطول **14 بايت بالضبط** (بدون سطر جديد)، و`dist/index.html` **لا يحتوي** `/src/main.tsx`.
7. `actions/upload-pages-artifact` من `dist/` ← `actions/deploy-pages`.

### target=legacy — نشر v33 بدون build (تراجع)

1. `actions/checkout` (على `ref` إن مُرِّر) ثم تجميع `_site/` من:
   `legacy/{index.html,app.js,style.css,sw.js}` + `public/{manifest.webmanifest,icon-192.png,icon-512.png,CNAME}`.
2. **تحقق قبل الرفع (يفشل الـ workflow):**
   - كل URL مذكور في مصفوفة `FILES` داخل `legacy/sw.js` موجود فعلاً في `_site/` (بعد إزالة `?v=33` وتحويل `/` إلى `/index.html`).
   - `_site/CNAME` = `panorama.qd.je` وطوله 14 بايت.
   - `_site/index.html` لا يحتوي `/src/main.tsx`.
3. `actions/upload-pages-artifact` من `_site/` ← `actions/deploy-pages`.

### الصلاحيات والتزامن

على مستوى الـ job فقط: `contents: read` + `pages: write` + `id-token: write`. والتزامن `concurrency.group: pages` **بدون** `cancel-in-progress` — نشرة واحدة في المرة، ونشرة جارية لا تُلغى في منتصفها. لا يوجد `permissions` على مستوى الـ workflow.

### شرط لازم ليعمل النشر فعلياً

هذا الـ workflow ينشر عبر Pages Actions، فيعمل فقط إذا كان **Settings → Pages → Source = GitHub Actions**. إذا كان المصدر «Deploy from a branch» فإن خطوة `deploy-pages` **تفشل** ولا يتغيّر الموقع الحي. تغيير المصدر قرار بشري خارج الـ workflow.

> ⚠️ **لم يُشغَّل هذا الـ workflow ولا مرة** — لا محلياً ولا في GitHub Actions. الذي تحقق محلياً هو أوامر الـ shell فقط (تجميع `_site` وكل الفحوص الستة، إيجابية وسلبية) عبر `sh`؛ أما `actions/checkout` و`pnpm/action-setup` و`setup-node` و`upload-pages-artifact` و`deploy-pages` فلم تُنفَّذ. راجع أول تشغيل يدوي بنفسك.

---

## ↩️ إجراء التراجع اليدوي (Manual rollback)

التراجع هنا = إعادة الموقع إلى نسخة **v33** التي كانت مخدومة قبل الترحيل.

1. **أسرع تراجع:** Actions → «Deploy to GitHub Pages (manual only)» → Run workflow → `target=legacy` → Run. يجمّع `_site/` من `legacy/`+`public/` وينشره عبر `deploy-pages`. تحقق بعدها من `https://panorama.qd.je` أن سجل الوردية القديم يعمل.
2. **بدون تشغيل الـ workflow:** Actions → آخر تشغيل ناجح لـ «pages build and deployment» (أو آخر نشر `new` سليم) → **Re-run jobs**.
3. **لو GitHub Pages لسه على وضع الفرع (`main` / root):** تأكد أن المصدر **Branch: `main` / `(root)`** ثم Save وأعد النشر من `main` (استعادة commit قديم تحتاج `git revert` على `main` — لا يُنفَّذ من هنا).
4. **أجهزة الـ PWA المثبّتة:** العميل يفضل على الـ App Shell المخزّن حتى يتثبّت الـ SW الجديد وينشط. الـ v33 في كاش `plantlog-v33` والنسخة الجديدة في `plantlog-v34-<hash>`. بعد التراجع/التحديث: أغلق **كل** تبويبات التطبيق وأعد فتحه مرة أو مرتين؛ إن بقي عالقاً: DevTools → Application → Storage → **Clear site data**، أو أعد تثبيت الـ PWA.
5. **وثّق الحادث:** التاريخ والسبب ومن نفّذ ماذا في `MIGRATION_REPORT.md`.

---

## 🔒 حالة عقد التوافقية (Compatibility contract — current state)

- **Supabase**: نفس الجداول (`log`, `user_roles`, `app_settings`, `timesheet`) ونفس الأعمدة والاستعلامات؛ لا تغيير مقصود في المخطط أو RLS. أذونات RLS الموصوفة في `MIGRATION_REPORT.md` هي **افتراضات مطلوبة** لم تُتحقَّق من مشروع Supabase الحقيقي.
- **Local Storage**: نفس المفاتيح: `plantlog_sess`, `plantlog_queue`, `plantlog_cache`, `plantlog_tsq`, `plantlog_sched`. وقت التدقيق كان اختبار `storageCompat` يستخدم مخططاً غير مطابق (حدود `{prepMin,…}` بدل `{pt:{min,max}}`، و`tsq` كمصفوفة بدل كائن بمفتاح اليوم)؛ **أُعيدت كتابته بعد ذلك** ليستخدم صيغ v33 الحقيقية. يبقى: لا يوجد اختبار ببيانات v33 فعلية من قاعدة الإنتاج، و`plantlog_sched` يكتب `undefined` بدل `null` (T12، غير مؤثر وظيفياً).
- **PWA Cache**: الـ SW `plantlog-v34-<hash>` يحذف الكاشات الأخرى عند التنشيط؛ manifest/icons تُخدم **stale-while-revalidate** (`/assets/*` cache-first، التنقّل network-first). ترقية v33→v34 مُختبرة end-to-end في Chromium (5/5) ولم تُختبر على جهاز/Safari/Firefox حقيقي.
- **حماية الإطارات**: مطابقة لـ legacy `app.js:3` — إخفاء `documentElement` ثم محاولة كسر الإطار داخل `try/catch` (لا انهيار عند parent من أصل مختلف). مغطاة بفحص Playwright (C7).
- **تصدير Excel**: `xlsx@0.18.5` **ليس تبعية npm**؛ يُحمَّل عند التصدير فقط من cdnjs (`https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js`) بوسم `<script integrity=… crossorigin="anonymous">` مع SRI مطابق لـ legacy. هذا يُصلح انحراف العقد، لكنه يترك **trust boundary لطرف ثالث**: الـ CSP يسمح بـ `cdnjs`، وإذا حُجب الـ CDN أو فشل فحص SRI فالنتيجة fallback إلى CSV (لا تُحمَّل المكتبة إطلاقاً بدون SRI). مسار التحميل هذا **لم يُختبر في متصفح** في بيئة التحقق.

---

## 📱 ملاحظات بيئة أندرويد (Android notes)

بسبب قيود Android على الذاكرة المشتركة (`noexec`)، يعمل `scripts/patch-android.mjs` كـ `postinstall` ويتخطى نفسه تلقائياً على غير أندرويد:

1. **Rollup Native Fallback**: توجيه Rollup إلى `@rollup/wasm-node/dist/native.js` (WASM خالص) لأن إضافات `.node` لا تُحمِّل من مسار `noexec`.
2. **Esbuild Daemon CWD**: تشغيل خدمة esbuild من مسار مسموح بالتنفيذ لتفادي `EACCES`.
3. **Vite Config Bundler (`absWorkingDir`)**: حذف المسار الصريح الذي يعطّل حل مكتبات Go.
4. **توليد Service Worker تلقائياً**: `scripts/generate-sw.mjs` يبني `sw.js` من `.vite/manifest.json` عند كل بناء ويحذف الكاش القديم.

> هذه الملاحظات موروثة من بيئة Android الأصلية، ولم يُعَد التحقق منها في بيئة التحقق الحالية.

---

## ⚠️ قيود معروفة (Known limitations)

ليست قائمة كاملة — المرجع هو [`docs/PARITY_AUDIT.md`](docs/PARITY_AUDIT.md) و[`MIGRATION_REPORT.md`](MIGRATION_REPORT.md) → Open risks. أبرزها:

- مسارات استرجاع الجلسة (A8/A9/A10) عُولجت في المصدر **بعد** تاريخ التدقيق لكنها لم تُختبر بحسابات حقيقية.
- **عولجت ومغطاة بفحوص Playwright**: L6 (الانتقال ليوم الإدخال)، L11 (رسالة فشل الحذف)، M1 (ستايل صفوف History)، M8 (تثبيت تعبئة الحاسبة)، M11 (رسالة الحفظ الأوفلاين)، T7 (مزامنة طابور الدوام من الـ poll)، O7 (نقطة الاتصال `live/err`)، T12 (`plantlog_sched` = `null`)، C7 (حماية الإطارات)، C11 (SWR لـ manifest/icons).
- **متبقٍ**: لا تحقق بحسابات/أجهزة/CI حقيقي (انظر آخر README: Verified / Not run)، وLighthouse، وقرار ملكية قائمة الانتظار على الأجهزة المشتركة، وقيود التباين الزخرفية (`border-subtle`/`border-strong` < 3:1 — حدود فقط).
- ملكية offline queue على الأجهزة المشتركة عند تسجيل الخروج لم تُحسم بعد.
- `xlsx@0.18.5` يُحمَّل من CDN طرف ثالث (cdnjs) عند التصدير فقط؛ القدرة على تصدير Excel تتوقف على وصول الجهاز إلى ذلك الـ CDN.
- ترقية SW وتجربة الهاتف الحقيقية لم تُختبرا.
- النشر يدوي ومعاينة فقط — أي إضافة trigger تلقائي تُعيد خطر استبدال الموقع الحي.
