import { fmt } from "./tz.ts";

export const f2 = (n: number): string =>
  (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });

export interface BlendCalcResult {
  ratio: string;
  ratioSub: string;
  liters: string;
  litersSub: string;
  isError: boolean;
  errorMsg?: string;
}

export interface BlendSplit {
  feedL: number;
  roL: number;
}

const finite = (n: number): boolean => Number.isFinite(n);

/**
 * Exact split of `V` litres into feed and RO water so the mix lands on `t` ppm.
 * Mass balance: `roL * ro + feedL * fd === V * t` before rounding, and
 * `roL + feedL === V` always. Returns `null` for an impossible request.
 */
export function blendSplit(
  fd: number,
  ro: number,
  t: number,
  V: number
): BlendSplit | null {
  if (!finite(fd) || !finite(ro) || !finite(t) || !finite(V)) return null;
  if (fd <= ro || t < ro || t > fd) return null;
  const x = (t - ro) / (fd - ro); // feed fraction
  const feedL = Math.round(V * x);
  return { feedL, roL: V - feedL };
}

export function calcBlend(
  fd: number,
  ro: number,
  t: number,
  V?: number
): BlendCalcResult {
  if (!finite(fd) || !finite(ro) || !finite(t)) {
    return {
      ratio: '—',
      ratioSub: '',
      liters: '—',
      litersSub: '',
      isError: false,
    };
  }
  if (fd <= ro) {
    return {
      ratio: '—',
      ratioSub: 'Feed TDS must be higher than RO TDS',
      liters: '—',
      litersSub: '',
      isError: true,
      errorMsg: 'Feed TDS must be higher than RO TDS',
    };
  }
  if (t < ro || t > fd) {
    const msg = `Target must be between ${f2(ro)} and ${f2(fd)} ppm`;
    return {
      ratio: '—',
      ratioSub: msg,
      liters: '—',
      litersSub: '',
      isError: true,
      errorMsg: msg,
    };
  }

  const x = (t - ro) / (fd - ro);
  const ratio = x === 0 ? 'RO only' : x === 1 ? 'Feed only' : `${f2((1 - x) / x)} : 1`;
  const ratioSub = `RO ${f2((1 - x) * 100)}%  —  Feed ${f2(x * 100)}%`;

  if (V == null || !finite(V) || V <= 0) {
    return {
      ratio,
      ratioSub,
      liters: '—',
      litersSub: '',
      isError: false,
    };
  }

  const split = blendSplit(fd, ro, t, V);
  if (!split) {
    return { ratio, ratioSub, liters: '—', litersSub: '', isError: false };
  }
  const { feedL: fl, roL: rl } = split;
  const liters = `${fmt(rl)} L RO + ${fmt(fl)} L Feed`;
  const litersSub = `Expected mix ≈ ${f2((rl * ro + fl * fd) / V)} ppm TDS`;

  return {
    ratio,
    ratioSub,
    liters,
    litersSub,
    isError: false,
  };
}

/* ------------------------------------------------------------------------- */
/* "Top-up" calculator: how much water must be ADDED to reach a target TDS.   */
/* ------------------------------------------------------------------------- */

export type AddSource = 'feed' | 'ro';

export interface AddPlan {
  /** Inputs are complete and the request is physically possible. */
  ok: boolean;
  /** Either the caller's choice or the recommended source. */
  source: AddSource | null;
  /** Recommended source when the caller left it on auto. */
  suggested: AddSource | null;
  /** Exact litres of the source water to add (unrounded). */
  liters: number | null;
  litersText: string;
  volumeAfter: number | null;
  litersOverCapacity: number | null;
  message: string;
  isError: boolean;
}

export const suggestSource = (t0: number, target: number): AddSource | null => {
  if (!finite(t0) || !finite(target) || target === t0) return null;
  return target > t0 ? 'feed' : 'ro';
};

const emptyPlan = (message = ''): AddPlan => ({
  ok: false,
  source: null,
  suggested: null,
  liters: null,
  litersText: '—',
  volumeAfter: null,
  litersOverCapacity: null,
  message,
  isError: false,
});

/**
 * Litres of `source` water to add to `v0` litres currently at `t0` ppm so the
 * tank ends at `target` ppm.
 *
 * x = v0 · (t0 − target) / (target − tSource)
 *
 * `x > 0` only when the source sits on the far side of the target (feed above
 * it, RO below it); the denominator is therefore never zero on a valid request.
 */
export function planAdd(
  v0: number,
  t0: number,
  target: number,
  feedTds: number,
  roTds: number,
  cap = 5000,
  sourceChoice: AddSource | 'auto' = 'auto'
): AddPlan {
  const suggested = suggestSource(t0, target);
  const source = sourceChoice === 'auto' ? suggested : sourceChoice;
  const base = { ...emptyPlan(), suggested, source };

  if (!finite(v0) || !finite(t0) || !finite(target)) {
    return { ...base, message: 'Enter the volume already in the tank and its current TDS.' };
  }
  if (v0 <= 0) return { ...base, message: 'Enter how many litres are already in the tank.' };
  if (t0 <= 0 || target <= 0) return { ...base, message: 'TDS values must be greater than zero.' };
  if (target === t0) {
    return {
      ...base,
      ok: true,
      liters: 0,
      litersText: '0 L',
      volumeAfter: v0,
      message: 'No addition needed — the tank is already at the target TDS.',
    };
  }
  if (!source) {
    return { ...base, message: 'Choose Feed or RO water to add.' };
  }

  const tSource = source === 'feed' ? feedTds : roTds;
  const label = source === 'feed' ? 'Feed' : 'RO';
  if (!finite(tSource) || tSource <= 0) {
    return { ...base, message: `Enter the ${label} tank TDS first.` };
  }

  const raising = target > t0;
  if (raising && tSource <= target) {
    return {
      ...base,
      isError: true,
      message: `${label} water at ${f2(tSource)} ppm cannot raise the tank to ${f2(target)} ppm.`,
    };
  }
  if (!raising && tSource >= target) {
    return {
      ...base,
      isError: true,
      message: `${label} water at ${f2(tSource)} ppm cannot dilute the tank to ${f2(target)} ppm.`,
    };
  }

  const liters = (v0 * (t0 - target)) / (target - tSource);
  if (!finite(liters) || liters <= 0) {
    return { ...base, isError: true, message: 'This combination cannot reach the target TDS.' };
  }

  const volumeAfter = v0 + liters;
  const over = volumeAfter > cap ? volumeAfter - cap : null;
  const litersText = `${fmt(Math.round(liters))} L`;
  const parts = [
    `Add ${label} water (${f2(tSource)} ppm): ${litersText}`,
    `Tank becomes ${fmt(Math.round(volumeAfter))} L at ${f2(target)} ppm.`,
  ];
  if (over != null) {
    parts.push(
      `That is ${fmt(Math.round(over))} L more than the ${fmt(cap)} L tank capacity — drain or split the batch.`
    );
  }

  return {
    ok: true,
    source,
    suggested,
    liters,
    litersText,
    volumeAfter,
    litersOverCapacity: over,
    message: parts.join(' '),
    isError: false,
  };
}
