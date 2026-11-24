# Phone Bootstrap

## Overview

A single self-invoking module that runs before React and before the stylesheet
paints. It decides from the physical screen size whether the device is a phone
and, if so, marks the document root so the single-column layout applies even
when the user requested the desktop site. Because the CSP forbids inline
scripts, this work is shipped as a module import rather than an inline
`<script>`.

## Interface

- `bootstrapPhoneClass(): void` — IIFE; the module exports nothing and is
  imported purely for its side effect [phone.ts:bootstrapPhoneClass]
- Consumed as `import './boot/phone.ts';` as the first import of the app entry [main.tsx:'./boot/phone.ts']

## Invariants

- The module has no exports; importing it is the entire API [phone.ts:(function bootstrapPhoneClass(): void { ... })()]
- It must be imported first because ES module imports are evaluated in
  declaration order and the CSP forbids an inline bootstrap script [phone.ts:CSP forbids inline scripts, so this must be a module imported FIRST]
- It is inert outside a browser: without `document` or `screen` it returns
  immediately [phone.ts:if (typeof document === 'undefined' || typeof screen === 'undefined') return]
- The phone decision uses `Math.min(screen.width, screen.height)`, not
  `innerWidth`, so a "desktop site" request cannot hide the phone layout [phone.ts:smallestSide = Math.min(screen.width, screen.height)]
- The `phone` class is added only when the smallest physical side is below
  768 px [phone.ts:if (smallestSide < 768)]
- Font-size compensation happens only when the reported width exceeds the
  physical side by more than 25 % (`scale > 1.25`) [phone.ts:if (scale > 1.25)]

## Side Effects

- Adds the `phone` class to `document.documentElement` [phone.ts:root.classList.add('phone')]
- Overwrites `document.documentElement.style.fontSize` to `16 * scale`px when
  the scale guard passes [phone.ts:root.style.fontSize = `${16 * scale}px`]
- Reads `screen.width`, `screen.height` and `window.innerWidth` before first
  paint [phone.ts:window.innerWidth]

## Verification

- Run: `pnpm test`
