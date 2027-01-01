# Changelog

All notable changes to **Panorama Factory Station · Shift Log** are documented
here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and the project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Per-user page access in Administration · Users & access**:
  - New **Pages** column and **Page access** dialog for non-administrator
    accounts: choose among six pages — Water Station, Inventory & Traceability,
    Daily Production, Analysis, Forms & Documents, My Timesheet — with
    Select all / Clear all and Save. Rows show `All pages` / `N of 6 pages` /
    `No pages`; administrators always have every page (shown as read-only
    `All pages`). Existing and new accounts default to all pages.
  - Home shows only allowed workspace cards, hero shortcuts and quick
    actions; the Water Station tools (Line Sample, Blend calculator, TDS
    limits) follow the Water Station page while role rules still apply;
    navigation guards block restricted views; the staff trace view requires
    the Inventory page; users with zero pages still reach Home and see a
    contact-administrator message. Pages are cached with the role for offline
    use and refreshed on sign-in.
  - Supabase migration `20270101140450_user_page_access.sql` adds
    `user_roles.pages` (`text[]`, default all six pages, CHECK over the allowed
    keys) and updates the access audit trigger to store pages before/after and
    mark `pages updated` in the summary; the Audit log shows a Pages line
    (friendly page labels). Verified on production inside a rolled-back
    transaction.
  - Domain `src/domain/pages.ts` + `tests/domain/pages.test.ts`; audit pages
    tests. Suite now **296 tests / 53 suites**; Administrator QA **106/106**
    (Pages dialog Save/Clear/Select all, PATCH, audit pages line, restricted
    editor/viewer Home, zero pages, phone 390px dark); regressions Trace
    22/22, QR 24/24, Inventory 48/48, Home 26/26, Forms 48/48.
- **English-first item and warehouse names outside Forms & Documents**:
  Inventory tables, the trace panel, batch/movement dialogs, new-batch item
  and warehouse pickers, the label preview/print sheet and new audit details
  now display the English item/warehouse name when set, falling back to the
  Arabic data name. New `itemDisplayName` / `warehouseDisplayName` helpers
  (with unit tests) are used for display and English-first sorting; the
  underlying data was not modified. Migration `20270101135157_audit_english_labels.sql`
  updates the batch audit trigger to store English-first item/warehouse
  labels in new audit entries (keys, actions and RLS unchanged). Suite now
  **296 tests / 53 suites**; regressions Trace 22/22, QR 24/24 (label
  expectations updated to English-first names), Inventory 48/48, Home 26/26,
  Admin 85/85, Forms 48/48.
- **English interface everywhere except Forms & Documents**:
  - The public batch trace page (`/?trace=<code>`) is now **English LTR**:
    status labels, expiry hints, dates, batch/quantity meta, warehouse, staff
    mode badge, movement timeline (English movement labels), actions
    (**Record movement**, **Print label**, **Open in Inventory**), locked
    staff section, not-found / loading / error+retry states, footer, document
    title and aria labels. The hero shows the English product name when set
    (Arabic name as data fallback) and the warehouse's English name when
    available; trace CSS uses Inter-first typography and LTR layout.
  - App chrome in English: browser title and PWA manifest name
    (`Panorama Factory Station — Shift Log`), Water Station header and footer
    (`Panorama Factory Station`), the Inventory eyebrow no longer shows an
    Arabic subtitle, and inventory Arabic-name placeholders are now English
    hints. (The rest of the app was already English.)
  - **Forms & Documents stays Arabic and unchanged**: hub, department pages,
    form sheets, saved-documents register, printed forms and form exports.
  - **Supabase migration** `20270101134329_public_trace_english_warehouse.sql`
    updates `get_public_batch_trace` to return the warehouse's English name
    when available (falling back to Arabic); the returned keys and the public
    whitelist are unchanged.
- **Tests/QA** — typecheck OK; **296 tests / 53 suites**. Trace QA was
    updated for English/LTR and passed **22/22** (public view, hidden
    internals, expired/unknown/empty/error+retry, phone + dark, staff timeline
    with English labels, QR decode, quick movement, open in Inventory, viewer
    read-only, 0 console issues); regressions: QR 24/24, Inventory 48/48,
    Home 26/26, Admin 85/85, Forms 48/48 (Arabic documents).
- **Administrator user management, audit log and per-warehouse inventory**:
  - **Add / delete users** on Users & access (Team access tab): an **Add user**
    dialog takes e-mail, password (8–72 characters), role (default Pending)
    and the timesheet flag; the password is hashed on the database (bcrypt via
    pgcrypto) and never shown again. **Delete** uses a two-tap confirm and
    removes the auth user, its identity and its access row; your own row has
    no Delete button and self-deletion is refused (`CANNOT_DELETE_SELF`); the
    last administrator cannot be removed (`LAST_ADMIN_REQUIRED`). Duplicate
    e-mail, weak password, invalid e-mail/role and vanished-account errors are
    mapped to plain messages. New accounts work with GoTrue immediately;
    Pending accounts cannot sign in until a role is chosen.
  - **Audit log** tab in Users & access (admin-only, read-only): every
    administrator override and access change with actor, Cairo timestamp,
    action badge and before → after lines. Covers movement edit/delete, batch
    identity/details, access updates, direct access removal and user
    creation/deletion; category chips (All / Inventory movements / Batches /
    Users & access), free-text search, refresh, empty and error states.
  - **Warehouse separation in Inventory**: a warehouse scope bar (All
    warehouses + one chip per warehouse with its batch count) filters the
    Stock and Movements lists, tab/status counts and KPIs to the chosen
    warehouse (raw materials, finished goods, packaging, …); Master data
    stays global; scoped empty states; the record-movement batch list follows
    the scope. Available to all signed-in roles.
  - **Supabase migrations** `20270101131947_audit_log.sql`,
    `20270101131952_admin_user_management.sql`,
    `20270101132032_admin_create_user_fix.sql`,
    `20270101132042_admin_create_user_fix_identities.sql`: append-only
    `audit_log` table (admin-only SELECT, no API writes) with movement/batch/
    access triggers; `admin_create_user` / `admin_delete_user` admin-checked
    SECURITY DEFINER RPCs; generated auth columns excluded from the inserts.
    Verified on production inside rolled-back transactions and with a
    temporary auth account that signed in through GoTrue and was then deleted
    (no rows retained).
  - **Tests/QA** — new `tests/domain/audit.test.ts` (11 tests); suite now
    **282 tests / 50 suites**. Headless-Chrome Administrator QA passed
    **85/85** (incl. add/delete user, audit filters/search, per-warehouse
    lists for admin and viewer, phone 390px dark checks; 0 unexpected console
    errors); regressions: Trace 22/22, QR 24/24, Inventory 48/48, Home 26/26,
    Forms 48/48.
- **Administrator role with users & access management and inventory overrides**:
  a full-access `admin` role for `public.app_role` that inherits every editor
  permission across all modules.
  - **Users & access** — a new admin-only Home quick action opens a workspace
    (view `'admin'`, no sidebar) listing every account with e-mail, role and
    the timesheet flag. Administrators change a role (Pending / Viewer /
    Editor / Administrator) or enable/disable timesheet access; changes save
    via `PATCH public.user_roles` and apply immediately. An admin's own row is
    shown as **You** and disabled; the last administrator cannot be demoted or
    deleted (server guard `LAST_ADMIN_REQUIRED`, explained in plain language).
    Administrators can also read/write every timesheet row.
  - **Access-aware UI** — the admin role is accepted by the session/role
    loader (own-row filtered query so an admin never picks up another
    account's role), the Home hero shows **Administrator access**, the Water
    Station badge reads **Admin**, all editor controls stay available (forms,
    production, calculator, TDS limits, inventory, trace page), and
    editors/viewers see no admin controls.
  - **Inventory overrides** — the Movement ledger gets administrator-only
    **Edit** and **Delete** actions (delete is a two-tap confirm) plus an
    "Admin override" note; the edit dialog changes movement type, quantity,
    reference and note while keeping the original date and author. Batch
    status/dates now also lets an administrator correct item, warehouse and
    batch number. Every movement edit/delete recomputes the batch balance from
    the whole ledger and is refused with `INVENTORY_BALANCE_WOULD_BE_NEGATIVE`
    if it would go negative; on-hand quantity still cannot be typed over and
    `public_code` stays immutable. The error is mapped to a friendly message.
  - **Supabase migrations** — `20270101124953_admin_role_enum.sql` adds the
    enum value; `20270101125013_administrator_role.sql` adds
    `can_view()`/`can_edit()`/`is_admin()` helpers and rewrites every RLS
    policy to use them, adds admin policies for `user_roles`, all `timesheet`
    rows and movement update/delete, the last-admin guard trigger, the
    `inventory_movements_admin_sync` balance-recompute trigger, and lets the
    batch trigger accept identity fixes from administrators. No existing table
    or query changed. Verified against production inside rolled-back
    transactions as an authenticated admin context (balance 100 → 60 → 110 →
    150, public code fixed, negative rejected, editor 0 rows, last-admin guard;
    no test rows retained).
  - **Tests/QA** — new `src/domain/roles.ts` + `tests/domain/roles.test.ts`
    (6 tests) and a negative-balance error test; suite now **271 tests / 47
    suites**. New headless-Chrome Administrator QA passed **51/51** (admin Home
    and sidebar badge, Users & access list/KPIs/search/role + timesheet save,
    own-row lock and last-admin error mapping, batch identity correction,
    movement edit/delete with live balance recalculation, negative-balance
    rejection, editor and viewer hiding of admin controls, plus 390px phone /
    dark-theme checks where account rows become cards and the override dialog
    fits the viewport; 0 unexpected console errors); regressions: Trace 22/22,
    QR 24/24, Inventory 48/48, Home 26/26, Forms 48/48.
- **Factory operations home, sidebar-free**: the app opens on a polished
  **Home** view after sign-in (`view = 'home'`) with a water-inspired hero
  showing the user's name, Cairo date, access level and offline status. A bento
  grid links the six main workspaces — **Water Station** (featured, with
  today's shift-log entry count), **Inventory & Traceability** (second
  featured card, see below), **Daily Production**, **Analysis**,
  **Forms & Documents** and **My Timesheet** — plus quick shortcuts for
  Line Sample, Blend calculator, History, Export Excel and TDS Limits.
  Home has **no sidebar**. The rail is reserved for the Water Station workspace
  and lists only **Water Station**, **Line Sample**, **Blend calculator** and
  **TDS Limits** (editor-only tools hidden for viewers); every other view uses
  a top-bar **Home** return control, with a top-bar theme switch where no rail
  exists. My Timesheet stays visible but locked for accounts without access.
  Includes light/dark styling and a one-column phone layout; verified by
  **26 headless-Chrome checks** (0 console issues) after the Inventory card
  joined the grid.
- **Saved-documents register + complete form save**: saving a form now sends
  the complete canonical `FormData` payload (`fields`, all table rows,
  `choices`, `notes`, `sigs`, and F-13 `tags`). A **Saved documents** register
  appears on the Forms & Documents hub and under each paper workspace, updating
  immediately after Save. It provides a search button (Arabic-normalised across
  every field/table cell/choice/note/signature/tag and metadata), a multi-select
  filter panel (forms + departments) with an inclusive document-date range,
  refresh/empty/error states, and an expandable **عرض الكل** view showing every
  value on the saved paper. Backed by new helpers in `src/domain/formRecords.ts`
  with **5 new domain tests** (suite: **235 tests / 37 suites**). Expanded
  headless-Chrome Forms QA passed **48 checks** with 0 console issues; all five
  tested PDFs remain one A4 page each.
- **Inventory & Traceability — Phase 1 foundation**: the new **Inventory &
  Traceability** Home card (view `'inventory'`, no sidebar) opens a workspace
  for the factory's stock and its history:
  - **Master data** — items/SKUs (Arabic/English names, type, unit, reorder
    point, active) and warehouses (code, kind, active) with add/edit dialogs.
  - **Batch stock** — batch rows (item/SKU, warehouse, on-hand quantity with
    unit, expiry with day hints, derived status chips and a low-stock badge),
    status filter chips (All / Available / Quarantine / Blocked / Expiring
    soon / Expired / Low stock) and Arabic-aware multi-token search across
    item, SKU, batch, warehouse and QC reference. A **Batch trace** panel
    shows the selected batch's identity, quantity, production/expiry dates,
    QC reference, notes and a chronological movement timeline with the
    running balance after each entry.
  - **Movements** — an append-only ledger (receipt, production, issue/sale,
    adjustment in/out, return) with signed quantities, references, users and
    notes, searchable by item, batch, kind, reference, note or user; no
    edit/delete controls for editors/viewers (administrators get override
    controls — see the Administrator role entry).
  - **KPIs** — active items, in-stock batches (quarantine count), low-stock
    items below their reorder point and expiry alerts (expired + expiring
    within 30 days). Quantities are never summed across different units.
  - **Dialog flows** — add/edit item, add/edit warehouse, batch status/dates/
    QC/notes (identity and quantity locked), recording a movement on an
    existing batch, and opening a **new batch with its first inbound
    movement**. Outbound issues are checked client-side and by the database;
    editor-only controls with a read-only banner for viewers; responsive phone
    layout and light/dark themes.
  - **Supabase migration** `20270101112222_inventory_foundation.sql`: four
    additive tables (`inventory_warehouses`, `inventory_items`,
    `inventory_batches`, `inventory_movements`), RLS (viewers read, editors
    write; movements are select/insert only), audit-stamp triggers, a movement
    trigger that is the only writer of `qty_on_hand` (rejects over-issue and
    issues from held batches, and the batch trigger rejects direct quantity or
    identity edits), and the editor-checked
    `create_inventory_batch_with_movement` RPC that opens a batch together
    with its first inbound movement. Seeds the `RAW`, `FG` and `PK`
    warehouses. No existing table, policy or dependency changed. Verified
    against live Supabase inside rolled-back transactions as real
    editor/viewer/anon contexts; no test rows were retained.
  - **Tests/QA** — `src/domain/inventory.ts` with **20 new domain tests**
    (the suite then had **255 tests / 43 suites**); headless-Chrome Inventory QA
    passed **48/48 checks** (editor journey, client + mapped database
    validation errors, viewer read-only, dark theme, 390px phone without page
    overflow, and 0 unexpected console logs — the only two logged HTTP errors
    are the intentional 409/400 mock negative paths). Home QA was updated for
    six cards and passes **26/26**; Forms QA still passes **48/48**.
- **Batch QR labels + trace deep links (Inventory)**: each batch now has a
  scannable QR and a printable label:
  - **QR in the trace panel** — the selected batch shows an SVG QR (white quiet
    zone, dark modules, scannable in light and dark themes) plus **Print
    labels**. The payload is `<origin>/?trace=<public_code>` built by
    `publicTraceUrl()` (the earlier `/?batch=` link is kept for staff handoff).
  - **Label dialog** — preview, **Copies** 1–30 (clamped; 10 labels per A4
    page), and a print-only body copy hidden on screen. Each 92 × 50 mm label
    shows the QR, `RO-WATER · PANORAMA FACTORY`, batch number, Arabic item
    name, SKU · warehouse, quantity + unit, QC reference, production/expiry
    dates and `SCAN TO TRACE · <public_code>`. The sheet prints as 2 × 5 labels on A4 with
    dashed cut guides (12 labels = 2 pages, 10 = 1); `window.print()` sets a
    label file title and restores it on `afterprint`; viewers can print labels
    too.
  - **Staff deep links** — the earlier `https://panorama.qd.je/?batch=<id>` link
    (kept for staff handoff) routes to Inventory, consumes and cleans the query
    parameter, selects that batch and shows a confirmation notice; unknown ids
    show a clear error while stock stays usable. The public label payload is
    handled by the dedicated trace page below.
  - **Offline, dependency-free QR** — vendored Project Nayuki QR generator
    (`src/vendor/qrcodegen.js`, MIT, compiled to ESM JS with a `.d.ts`) behind
    `src/domain/qr.ts` and `QrCode.tsx`; no external service, no npm
    dependency change.
  - **Tests/QA** — `tests/domain/qr.test.ts` adds **7 domain tests** (matrix
    square/finder patterns/path, determinism, ECC levels, safe failures, trace
    URLs); the suite then had **262 tests / 45 suites**. Headless-Chrome QR QA
    passed **24/24 checks** after the public-trace update, including real jsQR
    decoding of the on-screen, preview,
    print and dark-theme QR; copy clamping; print media + PDF page counts
    (12 labels = 2 pages, 10 = 1); valid/invalid/viewer deep links; 390px
    phone; 0 console errors. Existing Inventory QA (48/48), Home QA (26/26)
    and Forms QA (48/48) still pass.
- **Dedicated public trace page for label scans (`/?trace=<code>`)**: scanning a
  printed label now opens a standalone Arabic RTL trace page instead of the
  whole app or the login screen.
  - **Public view (no login)** — the page renders outside the app shell,
    sidebar, Home and login gate and takes the whole viewport. Visitors see only
    whitelisted facts: product name (Arabic/English), batch number, quantity +
    unit, derived status (available / quarantine / blocked / expiring / expired
    / out of stock), production & expiry dates with a day countdown, warehouse
    and last update. QC reference, SKU, notes, users, references and the
    movement ledger are never shown publicly; a locked section invites staff to
    sign in. Unknown/empty codes and network failures show Arabic states with
    retry.
  - **Staff view (signed-in Viewer/Editor)** — the same URL detects the session
    and adds SKU, QC reference, batch notes and the full movement ledger with
    Arabic movement labels and running balances. Actions: **تسجيل حركة**
    (Editor only, reuses the movement dialog on that batch), **طباعة الملصق**
    (label dialog) and **فتح في المخزون** (`/?batch=<id>` handoff, which
    Inventory cleans once consumed). Viewers get no write action.
  - **Public trace codes** — every batch gets a short immutable code
    `RW-<16 uppercase hex>`; label QR payloads are
    `<origin>/?trace=<public_code>` (built by `publicTraceUrl()`) and the code
    is printed on the label (`SCAN TO TRACE · <code>`) and shown in the label
    preview. Existing batches were backfilled. Changing a code after creation
    is rejected (`INVENTORY_BATCH_CODE_LOCKED`).
  - **Supabase migration `20270101121949_inventory_public_trace.sql`** (applied
    as `inventory_public_trace`): adds `public_code` with generator trigger,
    NOT NULL + unique + length check, and an UPDATE guard; adds
    `get_public_batch_trace(text)` — SECURITY DEFINER, stable, search_path
    pinned, granted to anon + authenticated — returning only the whitelisted
    public object or `{found:false}`. Direct anon table access stays denied and
    the editor/viewer RLS is unchanged. Verified through the live REST endpoint
    as anon on the owner's real batch (public fields only) and with an unknown
    code; test writes were removed.
  - **Tests/QA** — three new domain tests for `publicTraceUrl()`
    (`tests/domain/qr.test.ts`); suite now **265 tests / 46 suites**.
    Headless-Chrome Trace-page QA passed **22/22 checks**: public limited view
    without any app shell or login gate; absence of QC/notes/SKU/users/refs/
    timeline in public HTML; expired/unknown/empty/error states + retry; phone
    390px; dark theme; staff full ledger with Arabic labels and balances;
    label-preview QR decoded by jsQR to `/?trace=`; quick issue updating balance
    120 → 100 and the ledger; open-in-Inventory handoff; viewer read-only; no
    unexpected console errors. Updated QR QA is **24/24** (QR payload now
    `?trace=`), Inventory QA **48/48**, Home QA **26/26**, Forms QA **48/48**.
- **Roadmap**: e-commerce (B2B/B2C storefronts) was dropped from the plan by
  owner decision; the focus stays on internal factory operations (inventory,
  traceability, production, quality, maintenance and management reporting).
  No e-commerce code exists in the app.
- Analytics **Average Transfer Time** card: weighted minutes per ton (sum of
  transfer minutes ÷ sum of tons), same-day End → next Start gap mean and median,
  completed-transfer count, total litres and total minutes for the selected range,
  with an English card matching the existing cards and an empty state when no
  completed transfer exists.
- Analytics **Custom** range beside the unchanged 7D/14D/30D/ALL buttons: inclusive
  `from` / `to` date inputs. Incomplete or invalid input is ignored; the view keeps
  its previous fixed range and the domain falls back to the default 14-day window.
- **Department forms & documents centre** built from
  `Panorama_Warehouse_Forms.docx`: **Forms & Documents** destination on Home
  (`view` = `forms`), an F-00 guide with the four document cycles and five fixed
  rules (clickable steps), and six department pages (Quality, Warehouse,
  Purchasing, Production, Sales, Finance & Approval) derived from form ownership
  plus co-signing departments.
- **18 editable Arabic forms (F-01..F-18)** in `src/domain/formRegistry.ts`:
  RTL A4-style paper sheet with ruled fields, auto-growing notes, choice chips,
  signature blocks, copies distribution and special layouts — F-10 pallet card
  (single-column label rows) and F-13 four-up quality tags (cut lines and tone
  bands). F-02/F-14 compute line totals and the grand total; F-18 computes the
  signed stock-count difference; number parsing accepts Arabic-Indic digits.
- **Save, reopen, print and PDF**: saved documents live in the new Supabase
  `form_documents` table (server audit stamps + revision counter); create,
  update and delete are editor-only, viewers read the latest saved document
  read-only. PATCH uses optimistic concurrency (`id` + `rev`; conflict UI offers
  "save as new copy" or "reload latest"). Print/PDF uses a dedicated print-only
  copy in a body portal (`@page` A4 portrait); the **PDF** button opens the
  browser print dialog with a meaningful title for *Save as PDF* — no new npm
  dependency. Unsaved edits are kept per form in memory for the current browser
  tab only (never in `localStorage`/`sessionStorage`), survive switching app
  screens, are restored on return, and are cleared on save, explicit discard,
  sign-out or account switch; the editor warns before a page unload while dirty.
- Department-forms tests: 26 domain/registry tests plus 2 in-memory draft tests
  (including one that makes every `localStorage` call throw).
- **Forms refinements — guides, English name, pickers and phone layout**: the
  hub title, eyebrow and breadcrumbs now use **Forms & Documents**.
  Each F-00 cycle guide moved from the hub to the department page(s) taking part
  in it via `cyclesForDepartment()` — Warehouse 4, Quality 3, Production 2,
  Purchasing 1, Sales 1, Finance 0 — preserving the original cycle numbers and
  clickable form steps; the hub keeps the five fixed rules.
  Date/time/datetime fields are native pickers under a DD/MM/YYYY or HH:MM
  display with a calendar/clock icon; new documents default document dates to
  Cairo today and time fields to the current Cairo time (F-03 التاريخ والوقت,
  F-10 productionDate/palletTime, F-13 tag dates, F-15 exitTime), while
  delivery/expiry dates stay blank. Phone-width sheets fit the viewport:
  single-column fields, stacked signature cards, full-width single-column F-13
  tag cards, compact inline F-10 label/value rows and 16px controls; only wide
  data tables scroll horizontally inside the paper with a hint. Print output
  remains A4.
- Forms refinement tests and QA: 4 new domain tests (cycle→department mapping,
  date/time picker helpers, canonicalisation of legacy ISO values and the new
  date/time defaults); the suite then had **230 tests** in **35 suites**
  (typecheck, build and full suite verified at that point). Headless-Chrome QA
  with mocked Supabase passed **40 checks** then, covering guide placement, the English section
  name, native picker defaults and saved values, a date picked through the native
  input and saved, phone-width F-04/F-13/F-10 layouts with inner table scrolling,
  viewer read-only mode, print media and one-page A4 PDFs for F-02/F-04/F-10/F-13/F-17.
- **Centre-aligned page text, original form layout**: all Forms & Documents page
  text is centred in every
  language direction instead of alternating right/left — hub hero (decorative
  paper-stack art removed), section headings/descriptions, department and form
  cards, department hero, F-00 cycle guides/steps/notes, fixed rules,
  breadcrumbs, and workspace toolbar, document picker and status text. Inside
  the editable and printed paper, the original layout is restored: labels stay
  on the right beside their dotted lines and only the written value is centred
  on its dotted line (info grids, F-10 pallet rows, F-13 tag rows and signature
  values), while choice rows, table cells/headers, notes, signature blocks,
  copies and the footer keep their original alignment. Phone layouts keep
  compact inline label/value rows with the value centred, replacing the
  stretched label-above-value rows. Headless QA was re-run after the layout fix
  (40/40 checks, no console issues) and PDFs for F-02/F-04/F-10/F-13/F-17 remain
  one A4 page each without extra print tightening.

### Security

- Offline data isolation on shared browsers: `OfflineStorage` now binds caches,
  log/timesheet/production queues and the shift schedule to the signed-in user
  (opaque SHA-256 owner digest in `plantlog_owner`; the raw user id is never stored), `signOut` clears every user-scoped key, and a different
  account on the same browser discards foreign data before loading. Legacy
  owner-less pending queues are dropped once; regression tests cover the rules.
- CSP narrowed: removed the unused Google Fonts origins (fonts are self-hosted)
  and restricted the only allowed CDN script to the pinned `xlsx` 0.18.5 path.
- CI/deploy GitHub Actions are pinned to immutable commit SHAs.
- Supabase migration `20261228203944_harden_api_grants_and_prod_delete` revokes
  broad `anon`/`authenticated` table grants, denies default grants for future
  tables and adds the editor-only DELETE policy on `production_day`; it is
  mirrored under `supabase/migrations`.
- Supabase migration `20261228210413_optimize_rls_auth_initplan` wraps the
  `auth.uid()` / `has_timesheet()` calls in the `user_roles` and `timesheet`
  policies (one evaluation per statement), clearing the performance advisor
  warnings without changing access rules; it is mirrored under
  `supabase/migrations`.
- Supabase migration `20261228212418_department_form_documents` adds
  `public.form_documents` with least-privilege grants (no `anon`), RLS
  (`form docs read` for viewer/editor, `ins`/`upd`/`del` for editors only),
  data-shape/size constraints and the `stamp_form_document` trigger for
  server-side audit stamps and the `rev` counter; mirrored under
  `supabase/migrations`.
- Supabase migration `20261228213703_restrict_form_document_trigger_execute`
  revokes the default `EXECUTE` privilege on the `stamp_form_document()`
  trigger function from `PUBLIC`, `anon` and `authenticated` (it is not
  callable through the Data API; triggers still fire and stamp rows); mirrored
  under `supabase/migrations`.

## [34.2.0] — 2026-12-11

### Removed

- The archived v33 sources (`legacy/`) and the `v33-live-backup` tag. Git history
  is untouched: the old tree stays reachable in earlier commits and in the
  `v34.1.1` release/tag, which remains available as the rollback target.
- The differential test that executed `legacy/app.js`
  (`tests/differential.test.mjs`); the suite is now **92 tests**. The remaining
  storage-compatibility test still uses real v33 data formats as fixtures.
- The `target=legacy` deployment input and its steps. Rollback is now a normal
  `workflow_dispatch` from an earlier release/tag through the `ref` input, so it
  passes the same test gate as any release.

### Changed

- README, SECURITY and the package READMEs describe the new rollback path and no
  longer reference the removed archive; the deployment workflow documentation
  covers the `ref`-only dispatch.

## [34.1.1] — 2026-12-11

### Changed

- Dependency batch, each pull request reviewed before applying: `rollup` 4.70.0
  (with the matching `@rollup/wasm-node` and `@rollup/rollup-win32-x64-msvc`
  binaries), `@types/node` 26.6.11 and `@vitejs/plugin-react` 5.2.0.
- GitHub Actions majors: `actions/checkout` v7, `actions/setup-node` v7,
  `pnpm/action-setup` v6, `actions/upload-pages-artifact` v5 and
  `actions/deploy-pages` v5. The CI and deploy workflows were re-verified after
  the upgrade.

### Added

- Proprietary [`LICENSE`](./LICENSE) (all rights reserved).
- `docs/social-preview.png`, the repository social-preview/banner image.

### Removed

- The stale `design/*` branches and the `legacy/v33-backup` branch. v33 stayed in
  `legacy/` and the `v33-live-backup` tag for rollback at that release; both were
  removed in v34.2.0 (the code remains in git history and the v34.1.1 release).

## [34.1.0] — 2026-12-10

### Changed

- Build toolchain upgraded from Vite 5 to **Vite 6.4** (fixes the launch-editor,
  optimized-deps path-traversal and esbuild dev-server advisories).
- Removed the unused `zod` and `vitest` dependencies and the leftover Vitest
  config; the suite runs on the Node test runner. `pnpm audit` is clean.

### Added

- Repository health: CI workflow for pull requests and feature branches,
  CONTRIBUTING/SECURITY/CODE_OF_CONDUCT, CHANGELOG, issue forms, PR template,
  CODEOWNERS, Dependabot, editor/line-ending configuration, GitHub About
  description/topics/homepage and Open Graph meta tags.

## [34.0.0] — 2026-12-10

The React/Vite rewrite is the official project and the live site is deployed from
`main`. This entry summarises the production-reporting and dashboard work shipped
on top of the migration.

### Added

- Daily production report: cartons, derived consumption and waste per Cairo
  calendar day, with the opening balance carried from the most recent logged
  ending balance (or counted as an empty tank when there is none).
- The Final Tank Level entry is optional: a day with production activity and no
  logged level is counted as ending with an empty tank (0 L) and the app says so
  on the Water and waste cards; a logged level always wins.
- Production **History** card: saved days only, newest first, with month arrows, a
  month input, an **All months** toggle, a month total row, inline carton editing,
  per-row Edit / Log / Delete actions (two-tap delete) and a sticky actions column.
- Copy writes a readable **water-waste report** (one block per saved day plus the
  period total and the empty-tank estimate note); Excel exports the full table with
  a CSV fallback.
- Offline deletes for production reports: a deleted day is queued in
  `plantlog_prodd` and flushed before queued saves.
- Analytics **water-waste panel** (gauge, litres, trend against the previous
  window, worst days, daily chart) and **production panel** (cartons, bottles,
  production water, waste per carton, daily cartons chart).
- Shared axis-label helpers (`src/components/views/format.ts`) for the dashboard.
- CI workflow for pull requests and feature branches (typecheck, build, tests).
- Community health files: contributing guide, security policy, code of conduct,
  issue forms, pull-request template, Codeowners, Dependabot, editor/line-ending
  configuration.

### Changed

- The opening-balance override field was removed: the opening balance is derived
  and can never block a report. A value saved by an older build is still honoured.
- The History card lists only days whose report was saved; derived days no longer
  appear as "cartons missing".
- The Analytics tab dropped the duplicated "Water waste by day" list and the
  quality-alerts panel; the waste and production panels replace them. TDS limits
  remain available on the log screens.
- Documentation: all `README.md` files were audited and completed (boot theme
  module, mounted-modal count, storage keys, `production_day`, file tables,
  accessibility claims, current test counts and verification scopes).

### Fixed

- `StatusGrid` and `WastePanel` printed double-encoded characters (`â€”`, `Â·`)
  instead of em dashes and middle dots.
- The production screen no longer blocks on a missing opening/ending balance, and
  the monthly waste report no longer lists days that were never saved.

### Security

- Vulnerability alerts and CodeQL default setup are enabled on the repository;
  dependency updates are proposed by Dependabot and gated by CI.

## [33.0.0] — legacy

The original vanilla JS/HTML PWA (`app.js`, `index.html`, `style.css`, `sw.js`).
It was archived in `legacy/` (and the `v33-live-backup` tag) for the rollback path
until v34.2.0; both were removed then, and the tree now lives only in git history
and the `v34.1.1` release.
