# Panorama Factory Station · Shift Log

<div align="center">

**An offline-first PWA for an industrial water-treatment station** — shift log, lab analyses, water tanks, timesheet, and daily production/waste reports.

[![Live app](https://img.shields.io/badge/live-panorama.qd.je-0e7c86?style=flat-square)](https://panorama.qd.je)
[![Deploy](https://github.com/minanessim22/RO-Water/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/minanessim22/RO-Water/actions/workflows/deploy.yml)
[![CI](https://github.com/minanessim22/RO-Water/actions/workflows/ci.yml/badge.svg)](https://github.com/minanessim22/RO-Water/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-offline--first-5A0FC8?style=flat-square)

**[Live app](https://panorama.qd.je)** · [Docs](./docs/README.md) · [Changelog](./CHANGELOG.md) · [Contributing](./CONTRIBUTING.md) · [Security](./SECURITY.md)

</div>

The `main` branch is the official **Vite 6 + React 18 + TypeScript (strict)** app.
Every push to `main` runs typecheck, the production build and the test suite, then
publishes `dist/` to GitHub Pages. The archived v33 app is no longer shipped in the
tree; its code remains in git history and in the `v34.1.1` release, which is the
rollback target.

## ✨ Highlights

- **Offline-first by design** — Supabase cache plus `localStorage` queues; the generated service worker precaches the shell, self-hosted fonts and hashed assets.
- **Factory operations home** — the default landing page after sign-in, with **no sidebar**: a water-inspired hero with today's date, access and offline status, a bento grid of six workspace cards (**Water Station**, **Inventory & Traceability**, **Daily Production**, **Analysis**, **Forms & Documents**, **My Timesheet**) and quick shortcuts (Line Sample, Blend calculator, History, Export Excel, TDS Limits, plus **Users & access** for administrators). The sidebar appears only inside the Water Station workspace and lists **Water Station**, **Line Sample**, **Blend calculator**, **TDS Limits** (editor-only tools stay hidden for viewers); the profile badge reads Admin / Editor / Viewer. Every other view uses the top-bar **Home** return control and, where there is no rail, a theme switch. My Timesheet stays visible but locked for accounts without timesheet access. Light/dark and phone layouts included.
- **Saved-documents register** — saving a form persists the complete canonical paper payload (fields, rows, choices, notes, signatures and F-13 tags). A searchable **Saved documents** table appears under every form workspace and on the Forms & Documents hub, with a search button across all paper content (Arabic-normalised), multi-select form and department filters, an inclusive document-date range, expandable full details and refresh/empty/error states.
- **Inventory & Traceability** — a new Home workspace (view `'inventory'`, no sidebar) for **master data** (items/SKUs and warehouses), **batch stock** with derived status (available, quarantine, blocked, expiring soon, expired, out of stock), an **append-only movement ledger** (receipt, production, issue/sale, adjustment in/out, return) and a **per-batch trace timeline** with a running balance. On-hand quantity is maintained only by the database movement trigger (direct quantity edits are rejected); new batches open atomically with their first movement through `create_inventory_batch_with_movement`. Ledger rows are append-only for editors and viewers; **administrators** can override a posted movement (type, quantity, reference, note) or delete it, and can correct a batch's item, warehouse and batch number — every change recomputes the batch balance from the whole ledger and is rejected if it would go negative. Add/edit/record controls are editor + administrator; viewers get a read-only workspace. A **warehouse scope bar** keeps each warehouse as its own list: **All warehouses** plus one chip per warehouse (raw materials, finished goods, packaging, …) with its batch count; selecting one filters the Stock and Movements lists, their tab/status counts and the KPIs to that warehouse, while Master data stays global. **QR + labels:** the trace panel shows a scannable QR for the selected batch; scanning a label opens a **dedicated public trace page** (`/?trace=<public_code>`) with limited public facts, while signed-in staff see the full ledger and actions; **Print labels** produces an A4 sheet of 92 × 50 mm labels (2 × 5 per page, 1–30 copies) carrying the QR, batch number, item, warehouse, quantity, production/expiry dates and QC reference. The QR encoder is vendored (Project Nayuki, MIT) so the feature works offline with no npm dependency or external service. Backed by the additive Supabase migrations `20270101112222_inventory_foundation.sql` and `20270101121949_inventory_public_trace.sql` (public trace codes + field-whitelisted public lookup RPC).
- **Administrator role** — `public.app_role` gains `admin`, a full-access role that inherits every editor permission across all modules and adds **Users & access**: a dedicated admin-only workspace from the Home quick actions with two tabs. **Team access** lists every account (e-mail, role, timesheet flag) and lets an administrator change a role (Pending / Viewer / Editor / Administrator) or enable/disable timesheet access, **add a sign-in user** (e-mail + password of 8–72 characters, hashed on the database with bcrypt) and **delete an account** (two-tap confirm; removes the auth user and its access row), plus read/write of every timesheet row. An admin's own access row and delete button are disabled; the last administrator cannot be demoted or deleted (`LAST_ADMIN_REQUIRED`); deleting your own account is refused (`CANNOT_DELETE_SELF`). **Audit log** lists every administrator override and access change (actor, time, before → after): movement edit/delete, batch identity/details, access updates, user create/delete; it comes from database triggers, is readable only by administrators and cannot be edited or deleted from the app. Administrators also get **inventory overrides**: edit or delete a posted movement (movement type, quantity, reference, note; date and original author are preserved) and correct a batch's item, warehouse or batch number. Any movement edit/delete recomputes the batch balance from the whole ledger and is refused with `INVENTORY_BALANCE_WOULD_BE_NEGATIVE` if it would go negative; quantity is never typed over, and the public trace code stays immutable. Backed by the Supabase migrations `20270101124953_admin_role_enum.sql`, `20270101125013_administrator_role.sql`, `20270101131947_audit_log.sql`, `20270101131952_admin_user_management.sql`, `20270101132032_admin_create_user_fix.sql` and `20270101132042_admin_create_user_fix_identities.sql`.
- **Language** — every screen, message, export and the public trace page are in English, except **Forms & Documents** (hub, department pages, form sheets, saved-documents register and printed forms) which stays Arabic RTL. Product/warehouse names are data: the English name is displayed wherever available — Inventory tables, trace panel, dialogs, labels and audit details — with the Arabic data name as fallback (set English names in Master data for items that do not have one).
- **Per-user page access** — each non-Administrator account has a **Pages** control in Administration · Users & access (a summary button such as `All pages` / `4 of 6 pages` / `No pages` opens a dialog with checkboxes and Select all / Clear all). The six pages are Water Station (including Line Sample, Blend calculator and TDS limits, still subject to the role), Inventory & Traceability, Daily Production, Analysis, Forms & Documents and My Timesheet (also needs the Timesheet switch). Home shows only allowed cards, hero shortcuts and quick actions; navigation guards block restricted views; accounts with no pages still reach Home with a contact-administrator message; the staff trace view needs the Inventory page. Administrators always have every page; existing and new accounts default to all pages. Stored in `user_roles.pages` (migration `20270101140450_user_page_access.sql`, CHECK over the six keys) and recorded in the audit log (Pages before → after). Defined in `src/domain/pages.ts` with unit tests.
- **Shift log** — transfers, RO cycles, tank levels, TDS measurements and notes, with a safe two-tap delete and editable history.
- **Lab analyses** — line samples against configurable TDS limits with Excel/PNG export.
- **Daily production report** — cartons → litres, opening/ending final-tank balance, water waste, and a saved-report history with Excel and clipboard-report exports.
- **Analytics** — transfer volume, RO runtime, average transfer time per ton, same-day transfer gaps, TDS health, production efficiency and a dedicated water-waste panel (gauge, trend, worst days); range buttons 7D/14D/30D/ALL plus an inclusive custom from/to range.
- **Department forms & documents** — **Forms & Documents** built from the Panorama warehouse document cycle: six department pages and 18 editable Arabic forms (F-01..F-18) with computed line totals/stock differences, four-up F-13 quality tags, an F-10 pallet-card layout and F-00 cycle guides placed on the departments taking part in each cycle. Page text is centre-aligned; inside the forms the original layout is kept, with labels on the right and only the value on each dotted line centred. Native date/time pickers default document dates to today and time fields to now; phone-width forms keep compact inline label/value rows, stack signature cards and scroll only wide tables inside the paper. Save to Supabase with editor/viewer RLS and optimistic revision checks, print, or export any form to A4 PDF.
- **Timesheet** — check-in/out, shift comparison, lateness/overtime and Excel export.
- **Engineered for the field** — strict TypeScript, 265 automated tests, a CSP with no inline scripts, and one command to build and verify the PWA.

---

## 🛠️ Project Structure (Architecture)

```
RO-Water/
├── .github/             # Deploy + CI workflows, issue/PR templates, Dependabot, CODEOWNERS
├── src/
│   ├── api/             # Secure Supabase REST client and session sync; inventory reads/writes (inventory.ts)
│   ├── boot/            # Early initialization before first paint (theme.ts · phone.ts)
│   ├── domain/          # Pure business logic, partially covered by unit tests
│   │   ├── types.ts           # All types and interfaces (TypeScript Interfaces)
│   │   ├── arabicNum.ts       # Arabic and Eastern Arabic numeral handling (٠-٩)
│   │   ├── tz.ts              # Strict Cairo time (Africa/Cairo)
│   │   ├── limits.ts          # TDS limits, thresholds, and alerts
│   │   ├── tanks.ts           # Tank level and water flow simulation
│   │   ├── buildMsg.ts        # Building automatic event messages
│   │   ├── blendCalc.ts       # Precise blend calculator
│   │   ├── timesheetCalc.ts   # Attendance, lateness, and overtime calculations
│   │   ├── analytics.ts       # Dashboard aggregation, transfer-time stats, custom ranges, deltas and quality metrics
│   │   ├── production.ts      # Daily production/waste report derivation
│   │   ├── forms.ts           # Department-form types, blank/normalise/compute/number parsing and file names
│   │   ├── formRegistry.ts    # Data-only registry: F-00 guide, F-01..F-18 definitions and six departments
│   │   ├── inventory.ts       # Inventory types, derived stock/expiry status, filters, trace, labels URL and error helpers
│   │   ├── qr.ts              # QR module matrix + SVG path helper for batch trace labels (vendored encoder)
│   │   └── jwt.ts             # JWT payload decoding for the session
│   ├── offline/         # Sync engine, timesheet queue and localStorage management
│   ├── vendor/          # Vendored Project Nayuki QR encoder (MIT, ESM + .d.ts) — no npm dependency
│   ├── store/           # AppContext (log/session state) and useProductionDays
│   ├── components/      # UI components
│   │   ├── modals/            # Pop-ups built on native <dialog>
│   │   ├── admin/             # Administrator Users & access workspace (accounts, roles, timesheet access)
│   │   ├── views/             # Login, home hub, analyses, calculator, timesheet, analytics and production screens
│   │   ├── charts/            # Library-free SVG charts (area, bar, heatmap, sparkline, gauge)
│   │   ├── forms/             # Documents centre: hub, department pages, paper sheet, workspace and print CSS
│   │   ├── inventory/         # Inventory & Traceability workspace: stock, ledger, trace panel, master data, dialogs and CSS
│   │   └── trace/             # Dedicated public trace page opened by label QR (/?trace=<code>), English LTR and staff mode
│   ├── export/          # Excel export (xlsx from CDN with SRI at export time), CSV, PNG and the clipboard report
│   ├── App.tsx          # Root component and screen routing
│   └── main.tsx         # Entry point and clickjacking (frame) protection
├── scripts/             # generate-sw.mjs · verify-dist.mjs · test-server.mjs · patch-android.mjs
├── tests/               # 296 tests / 53 suites: domain unit tests in 18 files + regression suite + SW + storageCompat
├── docs/                # Audits, verification log, migration & design notes — see docs/README.md
├── public/              # Served assets: CNAME · manifest.webmanifest · icon-192/512.png · fonts
├── dist/                # ⚠️ Generated build output, untracked in git (gitignored)
├── CHANGELOG.md         # Release history (Keep a Changelog)
├── CONTRIBUTING.md      # Setup, scripts, rules and PR process
├── SECURITY.md          # Private vulnerability-reporting policy
├── CODE_OF_CONDUCT.md   # Contributor Covenant
├── LICENSE              # Proprietary — all rights reserved
├── style.css            # "Obsidian Telemetry" design system (see docs/DESIGN_ALIGNMENT.md)
└── index.html           # Vite entry point (not a directly deployable page)
```

`dist/sw.js` is the Service Worker `plantlog-v34-<hash>`, generated at build time by `scripts/generate-sw.mjs`. **There is no `sw.js` or `app.js` in the repository root:** the build serves `dist/sw.js` only, and the static assets (CNAME, icons, manifest, fonts) live in `public/`, which Vite copies into `dist/`.

---

## 🧭 System Blueprint (EGM)

### System Overview
Static single-page PWA built by Vite from `src/` and published as `dist/`. `src/main.tsx` mounts React (`src/App.tsx`); `src/store/AppContext.tsx` owns the log/session state, while the saved daily production reports live in `src/store/useProductionDays.ts` (inside the same React tree, but outside the context); `src/api/supabase.ts` speaks the Supabase REST/auth contract; `src/offline/*` owns `localStorage` queues and single-flight sync; `src/domain/*` is pure business logic; `src/domain/roles.ts` holds the access model (viewer/editor/admin) used by `canWrite`/`isAdmin`; `src/domain/pages.ts` defines the six per-user pages and `canUsePage` (exposed as `canAccessPage` by AppContext, loaded from `user_roles.pages` and cached offline), and the admin-only **Users & access** workspace (`src/components/admin/AdminView.tsx` + `admin.css`, API in `src/api/adminUsers.ts`) lists accounts, changes role/timesheet access through `user_roles` RLS, creates/deletes sign-in accounts through the `admin_create_user` / `admin_delete_user` RPCs and renders the admin-only audit log (`src/domain/audit.ts`, `src/api/audit.ts`); `src/components/views/HomeView.tsx` renders the default **Factory operations hub** (`view = 'home'`, styled by `home.css`) with the six workspace cards, live today's-entry count for Water Station and permission-aware shortcuts; the **Inventory & Traceability** workspace (`src/components/inventory/InventoryView.tsx`, view `'inventory'`, styled by `inventory.css`, dialogs in `InventoryDialogs.tsx`) renders a warehouse-scope bar (All + each warehouse, filtering the Stock and Movements lists, counts and KPIs per warehouse), batch stock, the movement ledger, master data and per-batch tracing from `src/api/inventory.ts` and the pure helpers in `src/domain/inventory.ts`; the trace panel renders the batch QR (`src/domain/qr.ts` + `QrCode.tsx`, using the vendored MIT encoder in `src/vendor/`), and the label dialog (`LabelDialog`) prints an A4 label sheet whose QR opens the **dedicated public trace page** (`/?trace=<public_code>`). That page (`src/components/trace/TracePage.tsx`, rendered by `src/App.tsx` before the app shell and login gate) reads only the whitelisted anon RPC `get_public_batch_trace` for visitors, while signed-in staff additionally load the full RLS-protected snapshot and can record a movement, print the label or open the batch in Inventory; `src/components/views/AnalyticsView.tsx` renders the analytics dashboard from `src/domain/analytics.ts` plus the saved production reports from `src/domain/production.ts`; `src/export/*` produces XLSX/CSV/PNG artifacts, and `src/export/productionExport.ts` also writes the clipboard-ready production report; `src/components/forms/*` renders the department documents centre from the data-only `src/domain/formRegistry.ts`, with saved rows stored in the Supabase `form_documents` table; the saved-documents register (`src/components/forms/SavedDocsRegister.tsx`, with flattening/search/filter helpers in `src/domain/formRecords.ts`) loads all rows for the hub and the current form's rows below each workspace. `scripts/generate-sw.mjs` derives the service worker from the Vite build manifest, and `.github/workflows/deploy.yml` publishes `dist/` to GitHub Pages on every push to `main` once its test job passes.

```mermaid
flowchart LR
  subgraph Browser
    UI["React views<br/>components/views"]
    CTX["AppContext<br/>log · session · limits"]
    PROD["useProductionDays<br/>daily production reports"]
    DOM["Pure domain<br/>domain/*"]
    OFF["Offline queues<br/>plantlog_* keys"]
    SW["Service worker<br/>precached shell + fonts"]
  end
  SB[("Supabase REST / auth")]
  UI --> CTX
  UI --> PROD
  UI --> DOM
  CTX --> SB
  PROD --> SB
  CTX --> OFF
  PROD --> OFF
  OFF -->|flush when online| SB
  SW -.->|offline shell and assets| UI
```

#### Analytics transfer metrics

The **Average Transfer Time** card in Analytics is computed by `computeTransferStats` from the same Cairo-day window as the rest of the dashboard. A transfer is a `ts` row followed by its `te` row; if an End is logged more than once, the last End before the next Start (or the end of data) counts, and unmatched Ends or Starts without an End are ignored. Transfer durations are whole minutes (rounded from the End minus Start timestamps, as in the log messages). The primary value is weighted: sum of transfer minutes / sum of tons (litres / 1000), rounded to one decimal. The secondary gap is the mean and median of End -> next Start minutes, counting only pairs on the same Cairo calendar day. The same pass returns the completed-transfer count, total litres and total minutes; empty data or zero total volume yields `null` ratios (shown as `—`), never `NaN`.

The fixed **7D / 14D / 30D / ALL** buttons are unchanged. **CUSTOM** adds `from` / `to` date inputs (both inclusive). Incomplete input (`from` or `to` missing) or invalid input (non-date or `from > to`) is ignored: the view keeps the previous fixed range while the custom range is incomplete, and `computeDashboard` falls back to the default 14-day window when called with an invalid custom range. Range selection lives in component state only; it was not persisted before and is not persisted now. The new card uses the same English labels as the rest of the Analytics screen.

#### Department forms & documents

The Documents centre (`src/components/forms/FormsView.tsx`) is opened from the Home card **Forms & Documents** (view `'forms'`); the sidebar is reserved for the Water Station workspace. It renders the Panorama warehouse document cycle: six department pages (Quality, Warehouse, Purchasing, Production, Sales, Finance & Approval) whose form lists are derived from ownership plus the departments that co-sign each form in `src/domain/formRegistry.ts` (data only). The F-00 guides are split across the department pages: `cyclesForDepartment()` maps each cycle to every step-department (purchase cycle on Purchasing/Warehouse/Quality, issue on Production/Warehouse/Quality, production on Production/Warehouse/Quality, sales on Sales/Warehouse), `CycleCards` keeps the original F-00 numbering and clickable form steps, and the hub keeps the five fixed rules (`RulesList`). The registry transcribes **F-01..F-18** (header fields, table columns/widths, choices, signatures, copies, and the special F-10 pallet card / F-13 four-up quality tags). Leaving and re-entering via Home remounts the view at the hub; leaving a dirty form keeps its in-memory draft.

`FormSheet.tsx` renders the same definition in two modes: an editable A4-style paper sheet (RTL Arabic, controls styled as ruled fields/table cells) and a read-only print copy. Only the print copy is shown in `@media print` through a body portal while `body.has-fm-print` is set (workspace mount), so printing the rest of the app is unchanged; `@page` is A4 portrait. The paper keeps fixed light colours in both app themes. No PDF library is bundled: **PDF** opens the browser print dialog with *Save as PDF*, and the document title is set to form code + Arabic title + document reference so the suggested filename is meaningful.

Date and time fields use native pickers wrapped by `PickerInput`: a transparent `date` / `time` / `datetime-local` input sits over a DD/MM/YYYY or HH:MM display with a calendar/clock icon, so tapping anywhere on the phone opens the system picker while stored values stay in the friendly display format (legacy ISO values are canonicalised when a document is loaded). New documents default document dates to Cairo today and time fields to the current Cairo time — F-03 التاريخ والوقت as a datetime, F-10 productionDate and palletTime, F-13 tag dates and F-15 exitTime; delivery dates and expiry dates stay intentionally blank.

On phone-width screens (`@media screen and (max-width: 760px)`) the sheet fits the viewport instead of forcing a horizontal page scroll: the info grid becomes one column, signature cards stack, F-13 tags become full-width single-column cards and F-10 keeps the same inline label/value rows as the sheet. Labels stay on the right and only dotted-line values are centred; controls use 16px type for comfortable typing. Only a wide data table scrolls horizontally inside its own `.fm-table-scroll` wrapper with a hint underneath; printing remains A4 through the separate print copy.

The **Saved documents** register (`SavedDocsRegister.tsx`, backed by `src/domain/formRecords.ts`) shows every saved form on the hub and the current form's saved rows directly under each paper workspace. Saving normalises and sends the full `FormData` shape (`fields`, `rows`, `choices`, `notes`, `sigs`, and `tags` for F-13), so nothing written on the paper is dropped. The register has a search button (Arabic-normalised across field labels/values, table cells, choices, notes, signatures, tags and document metadata), a filter panel with multi-select form and department checkboxes plus an inclusive document-date range, row refresh, and an expandable **عرض الكل** panel that renders every field, filled table row, choice, note, signature and F-13 tag. The table scrolls horizontally inside its wrapper on phones; printing still uses the separate print copy.

The Forms & Documents pages are centre-aligned in every language direction: the hub hero (the decorative paper-stack art was removed so the heading sits dead-centre), section headings and descriptions, department and form cards, the department hero, F-00 guide cards/steps/notes, the fixed-rules list, breadcrumbs, and workspace toolbar/document/status text. Inside the paper the original form layout is kept: labels stay in their RTL/start position beside dotted lines, only the written value is centred on its dotted line (info grids, F-10 pallet rows, F-13 tag rows and signature values), and choice rows, tables, notes, signature blocks, copies and footer keep their original alignment. The official letterhead keeps its brand/code corners, and all tested print outputs fit one A4 page without extra print tightening.

Editing is editor-or-administrator (`canWrite`); viewers open the latest saved document read-only and can still print/export. Saved documents live in `public.form_documents` (one row per document: form code, owner department, title, extracted `doc_number` / `doc_date`, full `data` JSON). RLS lets approved viewers/editors/administrators read and editors/administrators write. A `BEFORE INSERT OR UPDATE` trigger stamps `created_by`, `updated_by`, `created_at`, `updated_at` from `user_roles` and increments `rev`; PATCH requests filter on `id` + the last seen `rev` (0 rows = conflict) and the UI offers "save as new copy" or "reload latest". Local unsaved edits are kept per form in memory for the current browser tab only — never in `localStorage`/`sessionStorage` — so form values returned by Supabase are not persisted in clear text; they survive app-screen switches, restore on return, are cleared on save/explicit discard, and are dropped on sign-out or account switch. The editor warns before unloading a dirty page. Computed cells are derived, not stored: line totals + grand total on F-02/F-14 and the signed difference on F-18; number parsing accepts Arabic-Indic digits and separators. The feature adds no npm dependencies.

#### Inventory & Traceability (Phase 1 foundation)

The **Inventory & Traceability** card on Home opens view `'inventory'` (no sidebar; top-bar Home return and theme switch). The workspace has three tabs: **Stock** (batch rows with item/SKU, warehouse, on-hand and unit, expiry with a day hint, a derived status chip and a trace button; status filter chips and Arabic-aware search across item, SKU, batch, warehouse and QC reference), **Movements** (the append-only ledger with date, item/batch, kind chip, signed quantity, reference, user and note) and **Master data** (items with SKU, type, unit, reorder point and active flag; warehouses with code, kind and active flag). The right-hand **Batch trace** panel shows the selected batch's identity, quantity, production/expiry dates, QC reference, notes and a chronological timeline of its movements with the running balance after each entry. KPIs count active items, in-stock batches (with quarantine count), low-stock items (active items below their reorder point) and expiry alerts (expired + expiring within 30 days). Quantities are never summed across different units.

Data model: `inventory_warehouses`, `inventory_items`, `inventory_batches` and `inventory_movements` are created by the additive Supabase migration `supabase/migrations/20270101112222_inventory_foundation.sql` (seeded with the `RAW`, `FG` and `PK` warehouses). RLS lets approved viewers/editors/administrators read and editors/administrators write; `inventory_movements` has select + insert policies for editors and administrators, while administrators also get update/delete plus the `inventory_movements_admin_sync` trigger, which recomputes the batch balance from the whole ledger and rejects a negative result (`INVENTORY_BALANCE_WOULD_BE_NEGATIVE`). A `BEFORE INSERT` trigger on movements locks the batch row, updates `qty_on_hand` and enforces issue rules (`INVENTORY_INSUFFICIENT_STOCK`, `INVENTORY_BATCH_NOT_AVAILABLE`); the batch trigger rejects direct `qty_on_hand` changes (`INVENTORY_QTY_MANAGED`) and identity changes for non-administrators (`INVENTORY_BATCH_IDENTITY`); administrators may correct item, warehouse and batch number, and `public_code` stays immutable for everyone. `create_inventory_batch_with_movement(...)` (SECURITY INVOKER, editor-or-admin checked) opens a batch and its first inbound movement atomically. Audit stamps use the editor's e-mail from `user_roles`. The UI never sends `qty_on_hand`; outbound issues are checked again client-side, while the database remains the authority. `inventoryErrorMessage()` maps database codes to actionable messages, including `INVENTORY_BALANCE_WOULD_BE_NEGATIVE`. The `audit_log` table is written only by the movement/batch/user_roles audit triggers and the admin user RPCs; it is readable only by administrators and has no API write grants. Add/edit dialogs are native `<dialog>` sheets; the UI is responsive (tables scroll only inside their wrapper) and supports light/dark. No npm dependencies were added.

**QR labels and trace deep links:** the trace panel shows a QR block for the selected batch (SVG with a white quiet zone and dark modules in both themes). The payload is `<origin>/?trace=<public_code>`; `publicTraceUrl()` builds it from the short immutable public code (`RW-` + 16 uppercase hex, generated by trigger and backfilled for existing batches), and `qrMatrix()`/`QrCode` encode and render it locally with the vendored Project Nayuki encoder (`src/vendor/qrcodegen.js`, MIT; compiled to ESM JS with a `.d.ts` via esbuild) — no external service, no npm dependency, works offline. The staff deep link `<origin>/?batch=<internal-id>` (`batchTraceUrl()`) is kept for the trace page's **Open in Inventory** handoff and for staff deep links. **Print labels** opens `LabelDialog`: a label preview, a copies control (1–30; 10 labels per A4 page, so 12 labels print as 2 pages and 10 as 1), and a body-level print-only copy (`inv-print-root`, hidden on screen). Each 92 × 50 mm label carries the QR, `RO-WATER · PANORAMA FACTORY`, batch number, item name (English name when set, Arabic data name as fallback), SKU · warehouse (English name when set), quantity + unit, QC reference, production/expiry dates and `SCAN TO TRACE · <public_code>`; the sheet is a 2 × 5 grid at 100% with dashed cut guides, and `@media print` with `body.has-inv-print` hides `#root` and shows only the sheet (the shared A4 `@page` margins from `forms.css` are reused). `window.print()` temporarily sets a label file title and restores it on `afterprint` (with a timeout fallback). Viewers can print labels too. Scanning a label with a phone camera opens the **dedicated public trace page** at `/?trace=<public_code>`: `AppContent` renders `TracePage.tsx` before the app shell and login gate, and the page takes the whole viewport (`tr-body` on `<body>`). As a public page it calls the anon-granted SECURITY DEFINER RPC `public.get_public_batch_trace(p_code)`, which returns only whitelisted facts (batch number, Arabic/English item names, item kind, unit, production/expiry dates, raw status, on-hand quantity, warehouse name and last update — never notes, QC, SKU, users, movement rows, references or IDs). The English LTR public page shows the English product name (falling back to the Arabic name when no English name is set), status, quantity, dates with a day countdown, warehouse (English name via the RPC when available) and a locked 'staff sign-in' section; unknown/empty codes and network failures show clear English states with retry. Signed-in approved staff (Viewer/Editor) load the full RLS-protected snapshot on the same URL: SKU, QC, batch notes, the full movement ledger with running balances, and actions — **Record movement** (Editor only), **Print label** and **Open in Inventory** (`/?batch=<id>`, which InventoryView consumes and cleans). The public code is immutable after creation (`INVENTORY_BATCH_CODE_LOCKED`). Migration `supabase/migrations/20270101121949_inventory_public_trace.sql` (applied as `inventory_public_trace`) adds the code column/trigger/guard and the RPC; anon direct table access remains denied and the editor/viewer RLS is unchanged. Verified on production: anon RPC via REST on a real batch returns the public view; unknown codes return `{found:false}`; test writes were removed. Not in this slice: in-app camera scanning, QR/barcode for movements or pallets, approvals, purchasing/sales order workflows, and e-commerce (e-commerce was dropped from the roadmap by owner decision — no storefront/B2B/B2C work is planned or present in the repo).

### Local Interface & Invariants
- `index.html` — Vite entry and security contract. Invariant: scripts load only from `'self'` and cdnjs; styles allow `'self'` and `'unsafe-inline'` (fonts are self-hosted; no external font origin); images allow `'self'`, `data:` and `blob:`; `connect-src` is limited to the Supabase origin; `object-src` and `form-action` are `'none'`; `base-uri` is `'self'` ([index.html:Content-Security-Policy]). No inline script and no `eval` is permitted.
- `vite.config.ts` — `base: '/'` keeps assets root-relative; `build.manifest: true` is required by the service-worker generator; the `rollup/parseAst` alias applies on Android only ([vite.config.ts:base], [vite.config.ts:build]).
- `tsconfig.json` — `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `noEmit`, `jsx: react-jsx`, and `include: ["src"]` ([tsconfig.json:compilerOptions]).
- `package.json` — the scripts are the build contract: `build` runs `tsc` → `vite build` → `generate-sw.mjs` → `verify-dist.mjs`; `test` runs the Node test runner over `tests/`; `postinstall` runs `scripts/patch-android.mjs` ([package.json:scripts]).

### Subdirectories & System Boundaries
- `src`: [./src/README.md](./src/README.md) — application source: UI components, store, API client, offline queue, domain logic, exports.
- `scripts`: [./scripts/README.md](./scripts/README.md) — build-time generators and verifiers (service worker, dist checks, Android patch, local static server).
- `tests` — test-only (`tests/domain/*`, `storageCompat`, `sw`); no runtime contract.
- `docs` — parity audit, verification log, design alignment records; no code.
- `public` — served assets (`CNAME`, `manifest.webmanifest`, icons, fonts) copied verbatim into `dist/`.
- `.github/workflows/deploy.yml` — Pages deployment on every push to `main` plus manual `workflow_dispatch`. Job `test` (install → typecheck → build → test → CNAME and `/src/main.tsx` checks → upload `dist/`) gates job `deploy` through `needs: test`; a manual run can deploy any branch/tag/commit through the `ref` input ([.github/workflows/deploy.yml:Verify published index.html has no /src/main.tsx]).

### Global Invariants
- Storage keys are a compatibility contract: `plantlog_sess`, `plantlog_queue`, `plantlog_cache`, `plantlog_tsq`, `plantlog_sched`, plus the production-report keys `plantlog_prodq` / `plantlog_prodc` / `plantlog_prodd`, the theme key `plantlog_theme` and the offline-owner key `plantlog_owner` ([src/offline/storage.ts:OfflineStorage], [src/store/useProductionDays.ts:QUEUE_KEY], [src/boot/theme.ts:KEY], [src/api/supabase.ts:setSession]).
- Offline data belongs to one signed-in user: `signOut` clears every user-scoped offline key and the owner marker, while switching accounts on the same browser discards foreign caches and pending queues before loading; unsaved in-memory form drafts are dropped on sign-out and account changes too ([src/offline/storage.ts:reconcileOwner], [src/store/AppContext.tsx:signOut], [src/offline/formDrafts.ts]).
- Supabase contract: REST endpoints and tables (`log`, `user_roles`, `app_settings`, `timesheet`, `production_day`, `form_documents`, `inventory_warehouses`, `inventory_items`, `inventory_batches`, `inventory_movements`); the live schema is described by the migrations mirrored in `supabase/migrations/` ([src/api/supabase.ts:api], [src/api/formDocs.ts], [src/api/inventory.ts], [src/store/useProductionDays.ts:production_day]).
- Department forms: `FormSheet` is the single renderer for the editable sheet and the print-only copy; the print copy lives in a body portal and `@media print` hides `#root` only while `body.has-fm-print` is present. Paper colours are fixed (light) regardless of theme. Saved documents are rows in `form_documents`; unsaved drafts live only in the in-memory `formDrafts` map for the current tab (never in browser storage) and are cleared by `clearAllFormDrafts()` on sign-out/account change.
- Inventory: on-hand quantity is written only by the `inventory_movements` trigger; the client never sends `qty_on_hand`. Ledger rows are append-only for editors and viewers; administrators may override (update/delete) a movement, with the batch balance recomputed from the whole ledger and rejected if it would go negative. New batches open through `create_inventory_batch_with_movement`, which is the only path that creates a batch and its opening movement together. The public trace page reads only the whitelisted anon RPC `get_public_batch_trace()` (no notes, QC, SKU, users, references or IDs); `public_code` is immutable after creation, and full ledgers/actions require an approved viewer/editor/administrator session. The audit log (`audit_log`) is admin-read only and written by triggers/admin RPCs; sign-in accounts are created/deleted only through the admin-checked `admin_create_user` / `admin_delete_user` RPCs (bcrypt password hashing, no plain-text storage).
- The published `dist/` must contain `CNAME` (`panorama.qd.je`, exactly 14 bytes) and must not reference `/src/main.tsx` ([.github/workflows/deploy.yml:Verify build output]).
- The service-worker cache name derives from the sorted precache list hash, and activation deletes every other cache ([scripts/generate-sw.mjs:generateServiceWorker]).

### Global Side Effects
- Network: Supabase REST/auth calls ([src/api/supabase.ts:api]), including `form_documents` reads/writes ([src/api/formDocs.ts]) and inventory reads/writes plus the create-batch RPC ([src/api/inventory.ts]); lazy `xlsx@0.18.5` fetch from cdnjs with SRI on the first export only ([src/export/xlsxExport.ts:loadXlsx]).
- Browser storage: `localStorage` session/queue/cache/schedule keys, and service-worker `Cache` entries.
- Printing: the form workspace renders a print-only copy into a body portal; `window.print()` opens the browser dialog where the user chooses a printer or *Save as PDF* with the generated filename. The document title is restored after printing.
- Build output: writes the gitignored `dist/` (including generated `dist/sw.js`) and copies `public/`.
- Deployment: GitHub Pages artifacts through Actions, triggered automatically by pushes to `main` once the test job passes.

### System Verification
- Run: `pnpm test`
- Build gate: `pnpm run build` (tsc → Vite build → service worker → `verify-dist`)

---

## ✅ Prerequisites

- **Node.js 22+** (verified on Node v24.21.0 — see [`docs/VERIFICATION.md`](docs/VERIFICATION.md)).
- **pnpm 9+** — the authoritative lockfile is `pnpm-lock.yaml` (lockfileVersion 9.0).
- A modern browser (Chrome/Edge/Safari) for the PWA.
- You don't need to install anything globally except pnpm.

> Only `pnpm-lock.yaml` is shipped. There is no `package-lock.json`: do not use `npm install` / `npm ci`, because the npm tree resolves differently and `vite build` can fail. `pnpm` is the only supported package manager.

---

## 📦 Install

The command that actually worked in the verification environment:

```bash
pnpm install --node-linker=hoisted --shamefully-hoist
```

- The repository's `.npmrc` already contains `node-linker=hoisted`.
- A default `pnpm install` (or `npm ci`) produced an **incomplete** tree here (rollup / postcss / @esbuild/win32-x64 / @rollup/rollup-win32-x64-msvc), and `vite build` failed afterward. Details in [`docs/VERIFICATION.md`](docs/VERIFICATION.md) → §1.
- The `postinstall` script (`scripts/patch-android.mjs`) automatically skips itself on non-Android systems.

---

## 🚀 Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Development server at `http://127.0.0.1:5173` |
| `pnpm typecheck` | Type check with `tsc --noEmit` (strict) |
| `pnpm build` | `tsc` + `vite build` + generate `dist/sw.js` + `verify-dist` |
| `pnpm preview` | Preview the built `dist/` at `http://127.0.0.1:4173` |
| `pnpm test` | Full test suite (currently 296 tests / 53 suites: domain unit tests in 18 files + regression suite + SW + storageCompat) |
| `pnpm preview:local` | Alternative local server from `scripts/test-server.mjs` |

> `pnpm test` runs `tests/sw.test.mjs`, which inspects `dist/sw.js`, so **`dist/` must be built before running the full test suite**.

---

## 💻 Run Locally

```bash
pnpm install --node-linker=hoisted --shamefully-hoist
pnpm dev
# Open http://127.0.0.1:5173
```

To preview the **production build** as it will be deployed:

```bash
pnpm build
pnpm preview   # http://127.0.0.1:4173
```

Notes:
- The app needs a connection to Supabase (`connect-src` in the CSP in `index.html`) or data previously stored in `localStorage`; without either, it will stay on the login screen.
- **Do not use a real production account for testing**; all documented tests were run against mock responses.
- `pnpm build` fully rewrites `dist/` and generates a fresh `dist/sw.js` — don't rely on an old `dist/` (it is untracked in git).

---

## 🔎 What Was Actually Verified

> This section is a **historical snapshot** of the migration verification (November 2026). The suite has grown
> since then; the current source of truth for the checks is `pnpm test` / `pnpm build` locally and the
> `test` job of `.github/workflows/deploy.yml`.

As of November 23, 2026, according to [`docs/VERIFICATION.md`](docs/VERIFICATION.md):

- `tsc --noEmit` → **exit 0** with no diagnostics (`strict: true`).
- Tests → **36 pass / 0 fail** (28 Domain in 8 files including `jwt.test.ts` + 6 tests in `sw.test.mjs` + `differential.test.mjs` + `storageCompat.test.mjs`).
- Build → **PASSED**, `dist verification PASSED`, and the SW is generated on every build (the cache name changes with the hash, e.g. `plantlog-v34-<hash>`) and contains **10 precached assets** (the shell, the three self-hosted fonts and the hashed JS/CSS).
- Bundle sizes (last documented build, round three): app JS **214.24 kB** (gzip 68.81), CSS **30.72 kB** (gzip 7.11), with **no `xlsx` chunk** (it was 428.98 kB) — the library is loaded from cdnjs at export time only.
- 42 screenshots (before/after) at 3 sizes and 0 console/page errors in headless Chrome, against a fake Supabase backend (the screenshots were taken **before** the latest contrast adjustments).
- **Automated WCAG contrast check** on `style.css`: 32 pairs, **0 required failures** — text ≥ 4.5:1 and UI elements ≥ 3:1 (after changing the primary button colors and `text-tertiary`).
- **21/21 behavioral checks** on the actual build (Playwright): 9 in round two (A8/A9/A10, exit warning, T8/T9, `html.phone`, xlsx via CDN with SRI then CSV fallback when blocked) + 7 in round three (L11, M11, M8, T7, M1, O7, C7) + 5 for the Service Worker upgrade (v33 → v34 on the same origin: the session persists, the queue synced, the cache serves offline, and the v33 cache was deleted).

> ℹ️ `docs/PARITY_AUDIT.md` is a **historical snapshot** of the branch state before the fix rounds; it opens with a note listing the items that have since been addressed. The round log (before/after) is in `docs/VERIFICATION.md` (sections **Round 2** and **Round 3**).

- **Local CI reproduction** with **pnpm 9.15.9** (the workflow pins major version 9): `pnpm install --frozen-lockfile` → typecheck → build → verify-dist → test all exit 0. The same command chain now also runs on GitHub Actions, where the `test` job passed and the `deploy` job published `dist/` to Pages.
- **Live deployment verified**: `https://panorama.qd.je` served the exact `dist/` bytes produced by `main` (asset hashes and file sizes matched the local build), and `/CNAME` returned `panorama.qd.je`.

**Not executed** (do not treat as green): Lighthouse, real Supabase accounts/RLS, PNG export in a real browser, SW upgrade on Safari/Firefox or a real device, and the negative CI case on GitHub (a deliberately failing test on a scratch branch — proven locally, not yet observed in an Actions run).

---

## 🧾 Reference Documents (Docs)

| Document | What it contains |
|---|---|
| [`docs/README.md`](docs/README.md) | Index of every reference document in this repository. |
| [`docs/PARITY_AUDIT.md`](docs/PARITY_AUDIT.md) | Historical parity audit of 95 items between the archived v33 app and the React version (61 OK · 29 GAP · 4 IMPROVED · 1 UNVERIFIED), with evidence and line numbers. The v33 sources it cites were removed from the tree in v34.2.0 and remain in git history / the `v34.1.1` release. |
| [`docs/VERIFICATION.md`](docs/VERIFICATION.md) | Round-by-round verification log: typecheck, tests, build + verify-dist, screenshots, Playwright checks, service-worker upgrade, CI simulation, and what was **not** executed. |
| [`docs/MIGRATION_REPORT.md`](docs/MIGRATION_REPORT.md) | The v33 → Vite + React + TypeScript migration record: scope, decisions, known risks and rollback. |
| [`docs/DRIFT_REPORT_2026-11-24.md`](docs/DRIFT_REPORT_2026-11-24.md) | EGM documentation-drift audit generated on 2026-11-24 (documentation defects, not code regressions). |
| [`docs/social-preview.png`](docs/social-preview.png) | Repository social-preview/banner image (upload it in **Settings → Social preview**). |
| [`docs/DESIGN_ALIGNMENT.md`](docs/DESIGN_ALIGNMENT.md) | How the "Obsidian Telemetry" design system was applied to the React version, the intentional deviations, and what behavior did not change. |
| [`CHANGELOG.md`](CHANGELOG.md) | Release history in Keep a Changelog format. |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Development setup, scripts, the rules that must not be broken, commit style and PR process. |
| [`SECURITY.md`](SECURITY.md) | Private vulnerability reporting, supported versions and hardening notes. |

---

## 🚢 Deploying to GitHub Pages (automatic on push to `main`)

The workflow `.github/workflows/deploy.yml` has **two triggers**: `push` on `main` (automatic) and `workflow_dispatch` (**Actions → "Test and deploy to GitHub Pages" → Run workflow**, manual). Publication never happens before the tests pass, because the `deploy` job declares `needs: test`: a failing typecheck, build or test suite blocks the deployment entirely.

Pull requests and pushes to other branches run `.github/workflows/ci.yml` instead: the same typecheck, production build and full test suite, without publishing anything.

**Jobs:**
1. `test` ("Test and build") — install, typecheck, build, all tests, output checks; it uploads `dist/` as the Pages artifact.
2. `deploy` — `needs: test`; publishes the artifact with `actions/deploy-pages` only after the gate passed.

Inputs (manual runs only):
- `ref` (optional): a branch / tag / commit to build from; the default is the commit the run was started from. Dispatching an earlier release/tag (for example `v34.1.1`) is the rollback path.

### Job `test` — the quality gate (any push or dispatch)

In order:
1. `actions/checkout` (at `ref` if provided) → `pnpm/action-setup` (pnpm 9) → `actions/setup-node` (Node 22, cache: pnpm).
2. `pnpm install --frozen-lockfile --node-linker=hoisted --shamefully-hoist`
3. `pnpm run typecheck`
4. `pnpm run build` (tsc + Vite + service-worker generation + `verify-dist`)
5. `pnpm test` — after the build, because `tests/sw.test.mjs` reads `dist/sw.js`.
6. **Pre-upload verification (fails the job):** `dist/index.html` exists, `dist/CNAME` exists with the value `panorama.qd.je` at **exactly 14 bytes** (no trailing newline), and `dist/index.html` **does not contain** `/src/main.tsx`.
7. `actions/upload-pages-artifact` from `dist/`.

### Job `deploy` — publish

`actions/deploy-pages` publishes the artifact uploaded by `test`. There is no separate rollback mode any more: to roll back, dispatch this workflow from an earlier tag or commit (the same build + test gate applies, so a broken tree cannot be published).

### Permissions and concurrency

Workflow level: `contents: read` + `pages: write` + `id-token: write`. The `test` job narrows that to `contents: read` only; `deploy` keeps `contents: read` + `pages: write` + `id-token: write`. Concurrency is `concurrency.group: pages` with `cancel-in-progress: false` — one deployment at a time, and a running deployment is never canceled midway.

### Required condition for deployment to actually work

This workflow deploys through Pages Actions, so it works only if **Settings → Pages → Source = GitHub Actions**. If the source is "Deploy from a branch", the `deploy-pages` step **fails** and the live site does not change. Changing the source is a human decision outside the workflow.

> ✅ This workflow **has** run on GitHub Actions — every step (`actions/checkout`, `pnpm/action-setup`, `setup-node`, `upload-pages-artifact`, `deploy-pages`) succeeded on the manual runs (#8 onwards), and pushes to `main` now trigger it automatically through the `test → deploy` chain.

---

## ↩️ Manual Rollback Procedure

Rollback = redeploying an earlier commit or release of the React app.

1. **Fastest rollback:** Actions → "Test and deploy to GitHub Pages" → Run workflow → set `ref` to an earlier tag such as `v34.1.1` → Run. The same test gate runs, then `deploy-pages` publishes that build. Check `https://panorama.qd.je` afterwards.
2. **Without running the workflow:** Actions → the last healthy deployment → **Re-run jobs**.
3. **Reverting code:** `git revert` the offending commit on `main` and push — the automatic run rebuilds and redeploys only if the tests pass.
4. **Installed PWA devices:** The client stays on the cached App Shell until the new service worker installs and activates. After a rollback/update: close **all** app tabs and reopen the app once or twice; if it stays stuck: DevTools → Application → Storage → **Clear site data**, or reinstall the PWA.
5. **Document the incident:** the date, the reason and who did what in the commit message, and in `CHANGELOG.md` when the behaviour changes.

---

## 🔒 Compatibility Contract — Current State

- **Supabase**: the existing tables (`log`, `user_roles`, `app_settings`, `timesheet`, `production_day`, `form_documents`) and their columns and queries are unchanged. The additive migration `20270101112222_inventory_foundation.sql` adds the four inventory tables with RLS (viewers read, editors write), an immutable movement ledger, trigger-maintained batch quantity and the `create_inventory_batch_with_movement` RPC, and seeds the `RAW`/`FG`/`PK` warehouses. The second additive migration `20270101121949_inventory_public_trace.sql` adds the immutable `public_code` on batches (trigger-generated, backfilled for existing rows) and the anon-callable, field-whitelisted `get_public_batch_trace(text)` RPC; direct anon table access remains denied and the editor/viewer RLS was unchanged by that migration. The RPC was verified through the live REST endpoint as anon (real batch + unknown code). The pre-existing RLS permissions described in [`docs/MIGRATION_REPORT.md`](docs/MIGRATION_REPORT.md) were verified read-only against the live Supabase project in the 2026-12-28 security audit. The inventory policies, triggers and RPC were verified against live Supabase on 2027-01-01 as real authenticated editor/viewer/anon contexts inside rolled-back transactions: editor insert + RPC + movement (with audit stamps), rejections for direct quantity edits, identity changes, issuing from a held batch, over-issue and ledger update/delete; viewer read-only with 0-row updates and blocked inserts/RPC; anon denied; no test rows retained. The two administrator migrations `20270101124953_admin_role_enum.sql` and `20270101125013_administrator_role.sql` add the `admin` enum value, the `can_view()`/`can_edit()`/`is_admin()` helpers used by every RLS policy, administrator policies for `user_roles`, all `timesheet` rows and movement update/delete, the `LAST_ADMIN_REQUIRED` guard trigger and the balance-recompute trigger. Verified against live Supabase inside rolled-back transactions with an authenticated admin context: the admin sees all user rows, opens a batch via the RPC, edits/deletes movements with live balance recalculation (100 → 60 → 110 → 150), corrects batch identity while `public_code` stays fixed, negative balances are rejected, an editor's movement update/delete affects 0 rows, and demoting the last admin raises `LAST_ADMIN_REQUIRED`; no test rows retained. The next four migrations — `20270101131947_audit_log.sql` (append-only `audit_log` table, admin-only RLS, movement/batch/access audit triggers), `20270101131952_admin_user_management.sql` (`admin_create_user` / `admin_delete_user` SECURITY DEFINER RPCs with bcrypt via pgcrypto and audit entries) and the follow-up fixes `20270101132032_admin_create_user_fix.sql` / `20270101132042_admin_create_user_fix_identities.sql` (generated auth columns excluded from the inserts) — were verified on production inside rolled-back transactions: audit triggers wrote 5 entries with actor and before/after; viewers saw 0 audit rows and RPC calls returned `ADMIN_REQUIRED`; invalid create/delete requests were rejected (`USER_EMAIL_INVALID`, `USER_PASSWORD_TOO_SHORT`, `USER_ROLE_INVALID`, `USER_EMAIL_TAKEN`, `CANNOT_DELETE_SELF`, `USER_NOT_FOUND`). A temporary auth account created through `admin_create_user` signed in successfully through GoTrue, then was deleted through `admin_delete_user`; its auth.users / auth.identities / user_roles rows and test audit entries were removed. The most recent migration `20270101134329_public_trace_english_warehouse.sql` makes `get_public_batch_trace` prefer the warehouse's English name (falling back to Arabic) for the English public trace page; returned keys and the whitelist are unchanged. `20270101135157_audit_english_labels.sql` updates the batch audit trigger to record English-first item/warehouse labels in new audit details (keys, actions and RLS unchanged). The page-access migration `20270101140450_user_page_access.sql` adds `user_roles.pages` (`text[]`, default all six pages, CHECK over the allowed keys) and updates the access audit trigger to store pages before/after and mark `pages updated` in the summary; verified on production inside a rolled-back transaction (a viewer's pages changed from 6 to 2, one audit entry with before/after pages, a no-op update not logged).
- **Local Storage**: the same keys: `plantlog_sess`, `plantlog_queue`, `plantlog_cache`, `plantlog_tsq`, `plantlog_sched`, plus `plantlog_prodq` / `plantlog_prodc` / `plantlog_prodd` (production reports and pending deletions), `plantlog_theme` (theme choice) and `plantlog_owner` (opaque SHA-256 digest of the offline data owner's user id). At audit time, the `storageCompat` test used a mismatched schema (limits as `{prepMin,…}` instead of `{pt:{min,max}}`, and `tsq` as an array instead of an object keyed by day); it was **rewritten afterward** to use the real v33 formats. Still outstanding: there is no test using actual v33 data from the production database, and `plantlog_sched` writes `undefined` instead of `null` (T12, no functional impact).
- **PWA Cache**: the SW `plantlog-v34-<hash>` deletes other caches on activation; the manifest/icons are served **stale-while-revalidate** (`/assets/*` cache-first, navigation network-first). The v33→v34 upgrade was tested end-to-end in Chromium (5/5) and was not tested on a real device/Safari/Firefox.
- **Frame protection**: same guard as the pre-migration app — hide `documentElement`, then attempt to break out of the frame inside a `try/catch` (no crash when the parent is cross-origin). Covered by a Playwright check (C7).
- **Excel export**: `xlsx@0.18.5` is **not an npm dependency**; it is loaded at export time only from cdnjs (`https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js`) with a `<script integrity=… crossorigin="anonymous">` tag and the SRI hash pinned to that CDN file. This fixes the contract drift, but leaves a **third-party trust boundary**: the CSP allows `cdnjs`, and if the CDN is blocked or the SRI check fails, the result is a fallback to CSV (the library is never loaded without SRI). This loading path was **not tested in a browser** in the verification environment.

---

## 📱 Android Environment Notes

Because of Android's shared-memory restrictions (`noexec`), `scripts/patch-android.mjs` runs as a `postinstall` and automatically skips itself on non-Android systems:

1. **Rollup Native Fallback**: redirect Rollup to `@rollup/wasm-node/dist/native.js` (pure WASM), because `.node` addons can't load from a `noexec` path.
2. **Esbuild Daemon CWD**: run the esbuild service from an execution-permitted path to avoid `EACCES`.
3. **Vite Config Bundler (`absWorkingDir`)**: remove the explicit path that breaks Go library resolution.
4. **Automatic Service Worker generation**: `scripts/generate-sw.mjs` builds `sw.js` from `.vite/manifest.json` on every build and deletes the old cache.

> These notes are inherited from the original Android environment and have not been re-verified in the current verification environment.

---

## ⚠️ Known Limitations

This is not a complete list — the reference is [`docs/PARITY_AUDIT.md`](docs/PARITY_AUDIT.md) and [`docs/MIGRATION_REPORT.md`](docs/MIGRATION_REPORT.md) → Open risks. The most notable:

- The session-recovery paths (A8/A9/A10) were addressed in the source **after** the audit date but have not been tested with real accounts.
- **Addressed and covered by Playwright checks**: L6 (navigating to the entry day), L11 (delete-failure message), M1 (History row styling), M8 (pinning the calculator's prefill), M11 (offline save message), T7 (syncing the timesheet queue from the poll), O7 (the `live/err` connection indicator), T12 (`plantlog_sched` = `null`), C7 (frame protection), C11 (SWR for manifest/icons).
- **Remaining**: no verification with real accounts/devices/CI (see the last README: Verified / Not run), Lighthouse, the decision on offline queue ownership on shared devices, and decorative contrast limits (`border-subtle`/`border-strong` < 3:1 — borders only).
- Ownership of the offline queue on shared devices at logout is not yet settled.
- `xlsx@0.18.5` is loaded from a third-party CDN (cdnjs) at export time only; Excel export depends on the device being able to reach that CDN.
- The SW upgrade and the real phone experience have not been tested.
- Inventory is the first Phase 1 slice: master data, batch stock with separate per-warehouse lists, append-only movements (with administrator-only corrections), traceability, per-batch QR and printable labels are implemented. Scanning uses the phone's camera to open the `/?trace=` **public trace page** (no in-app camera scanner yet); the public page exposes only whitelisted, non-sensitive batch facts, while the full ledger and actions require an approved employee session. Label printing is a fixed A4 sheet of 92 × 50 mm labels (2 × 5, up to 30 per run). Approvals, purchasing/sales orders and e-commerce are not included; e-commerce is not planned. A fourth access role, **Administrator** (`admin`), extends the editor permissions with **Users & access** (add/delete accounts, roles and timesheet access for every account, audit log) and inventory overrides (edit/delete posted movements with ledger-derived balances, correct batch identity); the public trace code stays immutable and the last administrator cannot be removed. The live inventory tables, RLS, triggers and RPC were verified against production Supabase inside rolled-back transactions as real editor/viewer/anon plus administrator contexts, and the UI was verified by browser QA against a mocked REST layer; end-to-end data entry through the deployed UI with a production account has not been exercised in this work.
- Deployment is automatic on every push to `main` once the `test` job passes; a manual rollback is a workflow dispatch from an earlier release/tag (for example `v34.1.1`).

---

## 🤝 Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) before opening a pull request: install
command, scripts, the rules that must not be broken (CSP, the `xlsx` CDN/SRI
contract, storage keys, the Supabase contract, domain purity and docs parity),
commit style and the release flow. The pull-request template lists the checks that
CI runs.

## 🔐 Security

Report vulnerabilities **privately** through
[GitHub security advisories](https://github.com/minanessim22/RO-Water/security/advisories/new),
never as a public issue. Supported versions, scope, hardening (CSP, SRI, strict
TypeScript, Dependabot, vulnerability alerts, CodeQL) and the public-by-design
publishable Supabase key are documented in [`SECURITY.md`](SECURITY.md).

## 📄 License

**Proprietary — all rights reserved.** See [`LICENSE`](LICENSE). No permission
is granted to use, copy, modify, merge, publish, distribute, sublicense or sell
copies of the software, in whole or in part, without the prior written
permission of the copyright holder.

## 🙌 Acknowledgements

Built with React, Vite, TypeScript, Supabase and the "Obsidian Telemetry" /
Clean-Light design system. The v33 app was the parity reference during the
migration and now lives only in git history and the `v34.1.1` release.
