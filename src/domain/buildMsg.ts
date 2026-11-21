import type { LogRow, LogType } from "./types.ts";
import { fmt } from "./tz.ts";
import { blendText, roText, TNAME } from "./tanks.ts";

export function lastBefore(items: LogRow[], type: LogType, ts: number): LogRow | null {
  let r: LogRow | null = null;
  for (const e of items) {
    if (e.type === type && e.ts < ts && (!r || e.ts > r.ts)) {
      r = e;
    }
  }
  return r;
}

export function build(
  type: LogType,
  f: Record<string, any>,
  ts: number,
  items: LogRow[] = []
): string {
  if (type === 'ts') {
    return `Transfer Started: Prep Tank ➔ FPT (Volume: ${fmt(f.vol)} L${f.tds != null ? `, ${f.tds} ppm TDS` : ''}).`;
  }
  if (type === 'te') {
    const s = lastBefore(items, 'ts', ts);
    const d = s ? Math.round((ts - s.ts) / 60000) : null;
    return `Transfer Completed: Prep Tank ➔ FPT stopped${d != null ? ` (${d} min duration)` : ''}.`;
  }
  if (type === 'rs') {
    const t = (v: any) => (v != null ? ' (' + v + ' °C)' : '');
    return `RO System Started: HTDS at ${f.h} ppm${t(f.ht)}, LTDS at ${f.l} ppm${t(f.lt)}.`;
  }
  if (type === 'rp') {
    const s = lastBefore(items, 'rs', ts);
    const d = s ? Math.round((ts - s.ts) / 60000) : null;
    return `RO System Stopped${f.why ? `: ${f.why}` : ''}${d != null ? ` (${d} min runtime)` : ''}${roText(f)}.`;
  }
  if (type === 'pt') return `Preparation Tank measured at ${f.v} ppm TDS${blendText(f)}.`;
  if (type === 'ft') return `Feed Tank measured at ${f.v} ppm TDS.`;
  if (type === 'rt') return `RO Tank measured at ${f.v} ppm TDS.`;
  if (type === 'ls') return `Line sample measured at ${f.v} ppm TDS${f.sn ? ` (${f.sn})` : ''}.`;
  if (type === 'tl') return `${TNAME[f.t as keyof typeof TNAME] || 'Tank'} level set to ${fmt(f.l)} L.`;
  return f.txt || '';
}
