# Phase 2 — WhatsApp copy baseline (recorded before C5)

This file records the **exact** "Copy for WhatsApp" expression that exists in
`src/components/LogList.tsx` at the Phase 2 baseline (`refactor/baseline`,
HEAD `0f7ea4e`), together with fixtures and the expected output computed by
evaluating that verbatim expression against the real `src/domain/tz.ts`
functions. It is a documentation artifact only (not executed); after step C5 the
extracted `dayCopyText()` must produce **exactly** `expectedText` for these
fixtures.

## Source (verbatim)

`src/components/LogList.tsx` lines 99-120:

```ts
const handleCopyDay = async (d: string) => {
  const list = items.filter((e) => dayOf(e.ts) === d).sort((a, b) => a.ts - b.ts);
  const text = d + '\n\n' + list.map((e) => `${tOf(e.ts)} — ${e.msg}`).join('\n\n');
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    try {
      const t = document.createElement('textarea');
      t.value = text;
      document.body.appendChild(t);
      t.select();
      ok = document.execCommand('copy');
      t.remove();
    } catch {}
  }
  if (ok) {
    setCopiedDay(d);
    setTimeout(() => setCopiedDay(null), 1800);
  }
};
```

Key facts to preserve:
- `d` is the `groupedDays` key, i.e. `dayOf(e.ts)` — the **weekday label**
  (`Friday, Dec 11, 2026`), not an ISO date.
- Rows are filtered from the whole `items` array (not the current view) with
  `dayOf(e.ts) === d`, then sorted by `ts` ascending.
- Separator is an **em dash** (`—`) with one space on each side.
- An empty `msg` leaves a trailing `" — "` (space after the dash).
- Header and blocks are joined with a blank line (`\n\n`).

## Fixtures and expected output

Fixtures (timestamps created with `fromInput('2026-12-11T…')`):

| id | at | type | f | msg |
|---|---|---|---|---|
| a | 2026-12-11T08:05 | ts | `{ vol: 12.5 }` | `Transfer started 12.5 L` |
| b | 2026-12-11T09:40 | ls | `{ v: 0 }` | `فحص "خط" TDS = 0 ppm` |
| c | 2026-12-11T10:00 | nt | `{ txt: "" }` | `` (empty) |
| d | 2026-12-12T07:00 | nt | `{}` | `other day` |

Expected `tOf()` values: `08:05 AM`, `09:40 AM`, `10:00 AM`; header `d` =
`Friday, Dec 11, 2026`. The `d` fixture row is excluded.

Expected text (exact, including the trailing space after the last dash):

```
Friday, Dec 11, 2026

08:05 AM — Transfer started 12.5 L

09:40 AM — فحص "خط" TDS = 0 ppm

10:00 AM — 
```

The machine-readable version of the same baseline lives in
`tests/regression/fixtures/whatsappCopy.json`.
