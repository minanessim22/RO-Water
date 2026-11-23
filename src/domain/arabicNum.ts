/**
 * Converts Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩) and Arabic decimal commas (، or \u066b)
 * to standard ASCII numeric floating point values.
 */
export function num(v: any): number {
  const str = String(v ?? '')
    .replace(/[\u0660-\u0669]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString())
    .replace(/[\u066b,]/g, '.')
    .trim();
  const n = parseFloat(str);
  return Number.isFinite(n) ? n : NaN;
}

export const parseArabicNum = num;
