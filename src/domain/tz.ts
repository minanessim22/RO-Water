export const TZ = 'Africa/Cairo';

const dtfParts = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

const dtfTime = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
});

const dtfDay = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  weekday: 'long',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const dtfInput = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

const _tOfC = new Map<number, string>();
const _dayOfC = new Map<number, string>();
const _isoC = new Map<number, string>();

export function parts(ts: number, opt?: Intl.DateTimeFormatOptions): Record<string, string> {
  const o: Record<string, string> = {};
  const formatter = opt
    ? new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', ...opt })
    : dtfParts;
  formatter.formatToParts(new Date(ts)).forEach(p => {
    o[p.type] = p.value;
  });
  return o;
}

export function tOf(ts: number): string {
  let v = _tOfC.get(ts);
  if (!v) {
    v = dtfTime.format(new Date(ts));
    if (_tOfC.size < 800) _tOfC.set(ts, v);
  }
  return v;
}

export function dayOf(ts: number): string {
  let v = _dayOfC.get(ts);
  if (!v) {
    v = dtfDay.format(new Date(ts));
    if (_dayOfC.size < 800) _dayOfC.set(ts, v);
  }
  return v;
}

export function inputVal(ts: number): string {
  const p: Record<string, string> = {};
  dtfInput.formatToParts(new Date(ts)).forEach(x => {
    p[x.type] = x.value;
  });
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function dateISO(ts: number): string {
  let v = _isoC.get(ts);
  if (!v) {
    v = inputVal(ts).slice(0, 10);
    if (_isoC.size < 800) _isoC.set(ts, v);
  }
  return v;
}

export function fromInput(s: string): number {
  const g = Date.parse(s + ':00Z');
  const p: Record<string, string> = {};
  dtfParts.formatToParts(new Date(g)).forEach(x => {
    p[x.type] = x.value;
  });
  const loc = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
  const off = loc - g;
  return g - off;
}

export const fmt = (n: number | string): string => Number(n).toLocaleString('en-US');

export function nowHM(): string {
  return inputVal(Date.now()).slice(11);
}

export function curMonth(): string {
  return dateISO(Date.now()).slice(0, 7);
}

export function nextMonth(m: string): string {
  const a = m.split('-').map(Number);
  let y = a[0];
  let mo = a[1] + 1;
  if (mo > 12) {
    mo = 1;
    y++;
  }
  return y + '-' + String(mo).padStart(2, '0');
}

export function prevMonth(m: string): string {
  const a = m.split('-').map(Number);
  let y = a[0];
  let mo = a[1] - 1;
  if (mo < 1) {
    mo = 12;
    y--;
  }
  return y + '-' + String(mo).padStart(2, '0');
}

export function mlabel(m: string): string {
  return new Date(m + '-15T12:00:00Z').toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function dlabel(d: string): string {
  return new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
