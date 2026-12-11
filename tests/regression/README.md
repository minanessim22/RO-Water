# Baseline regression suite (Phase 2)

Added **before** any refactor, on branch `refactor/cleanup` (tag
`refactor/baseline`). These tests run the ORIGINAL production code; they must
keep passing, unchanged, after every Phase 3 step.

| File | What it pins down |
|---|---|
| `domainEdge.test.ts` | Pure domain edge cases: normals, decimals, rounding, `0`, `null`, `''`, `undefined`, type coercion. |
| `exportText.test.ts` | `productionExport` clipboard/report text, including 0, decimals and negative waste. |
| `exportBrowserStubs.test.mjs` | Excel exporters executed with hand-written browser stubs: row/sheet/file parity, the Analytics-vs-Export `ls` label, and the CSV fallback (BOM, quotes, null, 0, decimals, Arabic, exact filenames). |
| `whatsapp-copy-baseline.md` + `fixtures/whatsappCopy.json` | Verbatim "Copy for WhatsApp" expression and its empirical expected text, to compare after step C5. |

Run them (after a build, because the existing `sw.test.mjs` needs `dist/`):

```bash
node --experimental-strip-types --test tests/regression/*.test.ts tests/regression/*.test.mjs
```

No new dependencies are used: Node's built-in test runner, `Blob`, and
hand-written `window`/`document`/`URL` stubs.
