/**
 * QR helpers for batch trace labels.
 *
 * The encoder is Project Nayuki's QR Code generator library (MIT), vendored
 * under `src/vendor/qrcodegen.ts` so the PWA keeps working offline and the
 * project adds no npm dependency. This module only turns the text into a
 * module matrix and an SVG path; rendering lives in the React component.
 */
import { qrcodegen } from '../vendor/qrcodegen.js';

export type QrEcc = 'L' | 'M' | 'Q' | 'H';

export interface QrMatrix {
  /** Side length in modules, excluding the quiet zone. */
  size: number;
  /** QR version 1–40. */
  version: number;
  /** One boolean per module: modules[y][x] is true for a dark module. */
  modules: boolean[][];
  /** SVG path data in module units (one 1×1 square per dark module). */
  path: string;
}

const ECC_LEVELS: Record<QrEcc, qrcodegen.QrCode.Ecc> = {
  L: qrcodegen.QrCode.Ecc.LOW,
  M: qrcodegen.QrCode.Ecc.MEDIUM,
  Q: qrcodegen.QrCode.Ecc.QUARTILE,
  H: qrcodegen.QrCode.Ecc.HIGH,
};

/**
 * Encode text (UTF-8) into a QR module matrix. Uses the smallest version that
 * fits and automatically picks the mask. Throws when the text is too long for
 * the chosen error-correction level (callers render a fallback).
 */
export function qrMatrix(text: string, ecc: QrEcc = 'M'): QrMatrix {
  const qr = qrcodegen.QrCode.encodeText(text, ECC_LEVELS[ecc]);
  const size = qr.size;
  const modules: boolean[][] = [];
  const parts: string[] = [];
  for (let y = 0; y < size; y += 1) {
    const row: boolean[] = [];
    for (let x = 0; x < size; x += 1) {
      const dark = qr.getModule(x, y);
      row.push(dark);
      if (dark) parts.push(`M${x} ${y}h1v1h-1z`);
    }
    modules.push(row);
  }
  return { size, version: qr.version, modules, path: parts.join('') };
}

/** Convenience wrapper: null instead of throwing for unsupported input. */
export function safeQrMatrix(text: string, ecc: QrEcc = 'M'): QrMatrix | null {
  try {
    if (!text) return null;
    return qrMatrix(text, ecc);
  } catch {
    return null;
  }
}
