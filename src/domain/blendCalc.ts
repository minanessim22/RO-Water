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

export function calcBlend(
  fd: number,
  ro: number,
  t: number,
  V?: number
): BlendCalcResult {
  if (isNaN(fd) || isNaN(ro) || isNaN(t)) {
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

  if (V == null || isNaN(V) || V <= 0) {
    return {
      ratio,
      ratioSub,
      liters: '—',
      litersSub: '',
      isError: false,
    };
  }

  const fl = Math.round(V * x);
  const rl = V - fl;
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
