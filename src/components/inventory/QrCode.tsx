import React, { useMemo } from 'react';
import { safeQrMatrix } from '../../domain/qr.ts';

/**
 * Inline SVG QR code. The quiet zone is part of the viewBox so the printed
 * label and the on-screen code stay scannable on both light and dark themes
 * (white background, dark modules, no theme tokens).
 */
export const QrCode: React.FC<{
  value: string;
  /** Accessible name; pass '' inside an already aria-hidden print sheet. */
  label: string;
  className?: string;
  quiet?: number;
}> = ({ value, label, className, quiet = 4 }) => {
  const matrix = useMemo(() => safeQrMatrix(value), [value]);

  if (!matrix) {
    return (
      <span
        className={`inv-qr inv-qr--unavailable${className ? ` ${className}` : ''}`}
        role="img"
        aria-label={label ? `${label} unavailable` : undefined}
      >
        QR
      </span>
    );
  }

  const extent = matrix.size + quiet * 2;
  return (
    <svg
      className={`inv-qr${className ? ` ${className}` : ''}`}
      viewBox={`${-quiet} ${-quiet} ${extent} ${extent}`}
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      shapeRendering="crispEdges"
      focusable="false"
    >
      <rect x={-quiet} y={-quiet} width={extent} height={extent} fill="#ffffff" />
      <path d={matrix.path} fill="#0b1f28" />
    </svg>
  );
};
