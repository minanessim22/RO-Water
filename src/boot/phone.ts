/**
 * First-paint bootstrap (legacy app.js line 2).
 *
 * Phones that request the "desktop site" report a large innerWidth, which would
 * otherwise switch the app to the desktop layout. This marks the document as a
 * phone before React (or the stylesheet) paints and compensates the root font
 * size so the single-column layout still fits the physical screen.
 *
 * CSP forbids inline scripts, so this must be a module imported FIRST in
 * `main.tsx` — imports are evaluated in declaration order.
 */
(function bootstrapPhoneClass(): void {
  if (typeof document === 'undefined' || typeof screen === 'undefined') return;
  const root = document.documentElement;
  const smallestSide = Math.min(screen.width, screen.height);
  const innerWidth = window.innerWidth;

  if (smallestSide < 768) {
    root.classList.add('phone');
    const scale = innerWidth / smallestSide;
    if (scale > 1.25) {
      root.style.fontSize = `${16 * scale}px`;
    }
  }
})();
