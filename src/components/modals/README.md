# Modals

## Overview

Dialog layer of the shift log. `ModalDialog` is the single wrapper around the
native `<dialog>` element; four concrete dialogs (`ConfirmModal`,
`HistoryModal`, `LimitsModal`, `ExcelModal`) render their content inside it and
are mounted once by the app shell `[src/App.tsx:ConfirmModal]`. A fifth,
`TankLevelModal`, is kept in the tree but is **not mounted** anywhere: the tanks
card was removed from the dashboard by request, so no component calls
`openTankModal` and the tank-level flow has no UI entry point

Selection is a single global key. `activeModal` in
`src/store/AppContext.tsx` holds one of `'none' | 'confirm' | 'tank' |
'history' | 'limits' | 'excel'`, each dialog returns `null` unless the key is
its own, so at most one dialog is ever in the DOM and the mounted dialogs can be
mounted unconditionally
`[src/components/modals/HistoryModal.tsx:activeModal]`.

Upstream: [../README.md](../README.md).

## Interface

- `ModalDialog` and `ModalDialogProps` (`isOpen`, `onClose`, `children`, `id?`,
  `className?`) — the shared native-`<dialog>` wrapper with
  `showModal()`/`close()` synchronization and `modal-dialog` styling hook
  `[src/components/modals/ModalDialog.tsx:ModalDialog]`.
- `ConfirmModal` (`React.FC`, no props) — generic confirm sheet driven by the
  `confirmState` object (`title`, `body`, `extra`, `kindClass`, `onConfirm`)
  `[src/components/modals/ConfirmModal.tsx:confirmState]`.
- `TankLevelModal` (`React.FC`, no props) — numeric level editor for the tank
  named by `activeTankKey`, seeded from `tankLevels(items)` and capped by
  `TCAPS` `[src/components/modals/TankLevelModal.tsx:activeTankKey]`. Kept in the
  tree but not mounted: no component calls `openTankModal`, so this flow is
  currently unreachable.
- `HistoryModal` (`React.FC`, no props) — day picker that sets the global
  `selectedDay` filter `[src/components/modals/HistoryModal.tsx:handleSelectDay]`.
- `LimitsModal` (`React.FC`, no props) — min/max TDS editor for `pt`, `ft`,
  `rt`, and `ls` `[src/components/modals/LimitsModal.tsx:LKEYS]`.
- `ExcelModal` (`React.FC`, no props) — day multi-select that drives
  `exportLogXlsx` `[src/components/modals/ExcelModal.tsx:dayStats]`.
- `dayStats.ts` / `useDayStats.ts` — the shared day-map computation behind both
  pickers: `computeDayStats` returns the ExcelModal shape `{ days, sorted }`,
  `computeDayStatsWithTotal` adds HistoryModal's `total`, and the two hooks keep
  the original `[items]` memo dependencies
  `[src/components/modals/dayStats.ts:computeDayStats]`
  `[src/components/modals/useDayStats.ts:useDayStats]`.

## Invariants

- Each dialog is its own gate: it returns `null` unless `activeModal` equals its
  key, and `TankLevelModal` additionally requires `activeTankKey`
  `[src/components/modals/ConfirmModal.tsx:activeModal]`,
  `[src/components/modals/ExcelModal.tsx:activeModal]`,
  `[src/components/modals/LimitsModal.tsx:activeModal]`,
  `[src/components/modals/TankLevelModal.tsx:activeTankKey]`.
- Concrete dialogs always pass `isOpen={true}`; visibility is owned by the null
  gate, not by the `isOpen` prop
  `[src/components/modals/ConfirmModal.tsx:isOpen]`,
  `[src/components/modals/ExcelModal.tsx:isOpen]`.
- `ModalDialog` keeps the real dialog element in sync inside an effect, calling
  `showModal()` only when closed, `close()` only when open, and swallowing a
  `showModal()` exception (detached/duplicate-open cases)
  `[src/components/modals/ModalDialog.tsx:showModal]`.
- The Escape key path is the `cancel` event: `preventDefault()` then `onClose()`,
  so the native close and React state never diverge
  `[src/components/modals/ModalDialog.tsx:handleCancel]`.
- A backdrop click closes the dialog only when the event target is the dialog
  element itself, so clicks inside the `.sheet` bubble without closing it
  `[src/components/modals/ModalDialog.tsx:handleDialogClick]`.
- Confirm order is fixed: the pending action runs first, then the modal closes
  `[src/components/modals/ConfirmModal.tsx:handleConfirm]`.
- Form state is re-seeded on every open so a re-opened dialog never shows stale
  values: `ExcelModal` resets on `activeModal === 'excel'`, `LimitsModal` on
  `activeModal`/`limits`, `TankLevelModal` on `activeModal`/`activeTankKey`/
  `items` `[src/components/modals/ExcelModal.tsx:setSelectedDays]`,
  `[src/components/modals/LimitsModal.tsx:setFormLimits]`,
  `[src/components/modals/TankLevelModal.tsx:setVal]`.
- `LimitsModal` treats an empty box as "no limit" and persists `null`, not `0`,
  and rejects `min > max` before saving
  `[src/components/modals/LimitsModal.tsx:handleSave]`.
- `TankLevelModal` validates `0 <= level <= TCAPS[key]` with
  `parseArabicNum` (Arabic-Indic digits accepted) and rounds/clamps the seed
  value into range `[src/components/modals/TankLevelModal.tsx:handleSave]`.
- `ExcelModal` treats "All days" as an override of the per-day map, and a day
  uncheck resets the all-days box
  `[src/components/modals/ExcelModal.tsx:handleAllToggle]`.
- Export requires at least one chosen day and is rejected inline with
  `Select at least one day` `[src/components/modals/ExcelModal.tsx:handleExport]`.

## Side Effects

- `dialog.showModal()` / `dialog.close()` move the page into the native top
  layer with modal focus and inert background
  `[src/components/modals/ModalDialog.tsx:showModal]`.
- `ConfirmModal` invokes the caller-supplied `confirmState.onConfirm()` without
  awaiting it; the save itself is the caller's async work
  `[src/components/modals/ConfirmModal.tsx:handleConfirm]`.
- `TankLevelModal` would call `saveTankLevel(key, value)`, which appends a `tl`
  log entry through `addEntry` in the app context; because nothing mounts it and
  nothing calls `openTankModal`, this write is currently unreachable
  `[src/store/AppContext.tsx:saveTankLevel]`.
- `LimitsModal` calls `saveLimits(...)`, a network write whose failure message
  names the Supabase settings table
  `[src/components/modals/LimitsModal.tsx:saveLimits]`.
- `ExcelModal` calls `exportLogXlsx(items, chosenDays)`, which produces and
  downloads the workbook, then closes on success
  `[src/components/modals/ExcelModal.tsx:exportLogXlsx]`.
- `HistoryModal` mutates the shared visible-day filter through `setSelectedDay`
  and then closes `[src/components/modals/HistoryModal.tsx:setSelectedDay]`.

## Verification

- Run: `pnpm test`
- The configured suite covers the domain and offline modules; it does not mount
  these dialogs, so dialog behaviour is verified by inspection and manual use.
