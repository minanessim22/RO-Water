import type { LogRow, TankKey, TankLevelsResult } from "./types.ts";
import { fmt } from "./tz.ts";

export const RO_RECOVERY = 0.25;
export const TCAP = 5000;
export const TCAPS: Record<TankKey, number> = {
  ft: 5000,
  ro: 5000,
  pt: 5000,
  fp: 6500,
};

export const TANKS: readonly [TankKey, string][] = [
  ['ft', 'Feed'],
  ['ro', 'RO'],
  ['pt', 'Prep'],
  ['fp', 'Final'],
];

export const TNAME: Record<TankKey, string> = {
  ft: 'Feed tank',
  ro: 'RO tank',
  pt: 'Prep tank',
  fp: 'Final product tank',
};

export function roProd(f: Record<string, any>): number {
  return f.rp != null && isFinite(+f.rp) ? +f.rp : Math.round(RO_RECOVERY * (+f.fu || 0));
}

export function roText(f: Record<string, any>): string {
  const fu = +f.fu || 0;
  const pr = roProd(f);
  const p: string[] = [];
  if (fu > 0) p.push('Feed used ' + fmt(fu) + ' L');
  if (pr > 0) p.push('RO +' + fmt(pr) + ' L');
  return p.length ? ' — ' + p.join(', ') : '';
}

export function blendText(f: Record<string, any>): string {
  const p: string[] = [];
  if (f.fd > 0) p.push('Feed ' + fmt(f.fd) + ' L');
  if (f.ro > 0) p.push('RO ' + fmt(f.ro) + ' L');
  return p.length ? ' (added: ' + p.join(', ') + ')' : '';
}

export function prepTdsAt(items: LogRow[], ts: number): number | null {
  let b: LogRow | undefined;
  for (const e of items) {
    if (e.type === 'pt' && e.f != null && typeof e.f.v === 'number' && e.ts <= ts && (!b || e.ts > b.ts)) {
      b = e as LogRow;
    }
  }
  return b && b.f ? (b.f.v as number) : null;
}

export function tankLevels(items: LogRow[], now: number = Date.now()): TankLevelsResult {
  const res: Partial<TankLevelsResult> = {};
  const bases: Partial<Record<TankKey, LogRow>> = {};

  for (let i = items.length - 1; i >= 0; i--) {
    const e = items[i];
    if (e.type === 'tl' && e.f && e.f.t && typeof e.f.l === 'number' && e.ts <= now && !bases[e.f.t as TankKey]) {
      bases[e.f.t as TankKey] = e;
    }
  }

  TANKS.forEach(([k]) => {
    const base = bases[k];
    if (!base) {
      res[k] = null;
      return;
    }
    let lv = base.f.l;
    const bm = Math.floor(base.ts / 60000) * 60000;
    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      if (!e.f || e.ts > now || e.ts < bm) continue;
      if (e.ts === bm && !((e.f.at || 0) > base.ts)) continue;
      if (e.type === 'ts' && typeof e.f.vol === 'number') {
        if (k === 'pt') lv -= e.f.vol;
        if (k === 'fp') lv += e.f.vol;
      }
      if (e.type === 'pt') {
        const fd = +e.f.fd || 0;
        const ro = +e.f.ro || 0;
        if (k === 'pt') lv += fd + ro;
        if (k === 'ft') lv -= fd;
        if (k === 'ro') lv -= ro;
      }
      if (e.type === 'rp') {
        const fu = +e.f.fu || 0;
        if (k === 'ft') lv -= fu;
        if (k === 'ro') lv += roProd(e.f);
      }
    }
    res[k] = { l: lv, since: base.ts };
  });

  return res as TankLevelsResult;
}

export function roNote(items: LogRow[], f: Record<string, any>): string {
  const fu = +f.fu || 0;
  const pr = roProd(f);
  if (!(fu > 0) && !(pr > 0)) return '';
  const L = tankLevels(items);
  const out: string[] = [];
  const w: string[] = [];
  if (f.rp == null && fu > 0) {
    out.push('RO produced ≈ ' + Math.round(RO_RECOVERY * 100) + '% of Feed used = ' + fmt(pr) + ' L');
  }
  if (fu > 0 && L.ft) {
    out.push('Feed tank: ' + fmt(L.ft.l) + ' L → ' + fmt(L.ft.l - fu) + ' L');
    if (fu > L.ft.l) w.push('⚠ Feed tank only has ' + fmt(L.ft.l) + ' L');
  }
  if (pr > 0 && L.ro) {
    out.push('RO tank: ' + fmt(L.ro.l) + ' L → ' + fmt(L.ro.l + pr) + ' L');
    if (L.ro.l + pr > TCAPS.ro) w.push('⚠ RO tank would exceed ' + fmt(TCAPS.ro) + ' L (full)');
  }
  return out.concat(w).join('\n');
}

export function blendWarn(items: LogRow[], f: Record<string, any>): string {
  const L = tankLevels(items);
  const fd = f.fd || 0;
  const ro = f.ro || 0;
  const w: string[] = [];
  const eff: string[] = [];
  if (L.ft) {
    eff.push('Feed tank: ' + fmt(L.ft.l) + ' L → ' + fmt(L.ft.l - fd) + ' L');
    if (fd > L.ft.l) w.push('⚠ Feed tank only has ' + fmt(L.ft.l) + ' L');
  }
  if (L.ro) {
    eff.push('RO tank: ' + fmt(L.ro.l) + ' L → ' + fmt(L.ro.l - ro) + ' L');
    if (ro > L.ro.l) w.push('⚠ RO tank only has ' + fmt(L.ro.l) + ' L');
  }
  if (L.pt) {
    eff.push('Prep tank: ' + fmt(L.pt.l) + ' L → ' + fmt(L.pt.l + fd + ro) + ' L');
    if (L.pt.l + fd + ro > TCAPS.pt) w.push('⚠ Prep tank would exceed ' + fmt(TCAPS.pt) + ' L');
  }
  return w.length ? eff.concat(w).join('\n') : '';
}

export function transferNote(items: LogRow[], vol: number): string {
  const L = tankLevels(items);
  const a = L.pt;
  const b = L.fp;
  const out: string[] = [];
  if (a) {
    out.push('Prep tank: ' + fmt(a.l) + ' L → ' + fmt(a.l - vol) + ' L');
    if (vol > a.l) out.push('⚠ Prep tank only has ' + fmt(a.l) + ' L');
  }
  if (b) {
    out.push('Final product tank: ' + fmt(b.l) + ' L → ' + fmt(b.l + vol) + ' L');
    if (b.l + vol > TCAPS.fp) out.push('⚠ Final tank would exceed ' + fmt(TCAPS.fp) + ' L');
  }
  return out.join('\n');
}
