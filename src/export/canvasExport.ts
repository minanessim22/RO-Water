import type { LogRow, AppLimits } from '../domain/types.ts';
import { dateISO, tOf, dlabel, mlabel } from '../domain/tz.ts';
import { sampStatus } from '../domain/limits.ts';
import { saveFile } from './xlsxExport.ts';

export function exportSampPng(
  rows: LogRow[],
  hasStatus: boolean,
  summary: { n: number; avg: number; out?: number } | null,
  month: string,
  limits: AppLimits
): void {
  const W = 600;
  const pad = 24;
  const titleH = 92;
  const headH = 42;
  const rowH = 40;
  const sumH = 70;
  const H = titleH + headH + Math.max(rows.length, 1) * rowH + sumH + pad;
  const sc = 2;

  const cv = document.createElement('canvas');
  cv.width = W * sc;
  cv.height = H * sc;
  const c = cv.getContext('2d');
  if (!c) return;

  c.scale(sc, sc);
  c.textBaseline = 'middle';
  const F = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, W, H);

  c.textAlign = 'left';
  c.fillStyle = '#0B1E2E';
  c.font = '700 22px ' + F;
  c.fillText('Line Sample TDS', pad, 34);

  c.fillStyle = '#5B7185';
  c.font = '500 14px ' + F;
  c.fillText('Panorama Factory Station · ' + mlabel(month), pad, 62);

  const cols: [string, number, CanvasTextAlign][] = hasStatus
    ? [
        ['Date', pad + 10, 'left'],
        ['Time', 215, 'left'],
        ['TDS (ppm)', 395, 'right'],
        ['Status', 430, 'left'],
      ]
    : [
        ['Date', pad + 10, 'left'],
        ['Time', 260, 'left'],
        ['TDS (ppm)', W - pad - 14, 'right'],
      ];

  let y = titleH;
  c.fillStyle = '#00B8B0';
  c.fillRect(pad, y, W - 2 * pad, headH);
  c.fillStyle = '#04202C';
  c.font = '700 14px ' + F;
  cols.forEach(([h, x, al]) => {
    c.textAlign = al;
    c.fillText(h, x, y + headH / 2);
  });
  y += headH;

  if (!rows.length) {
    c.fillStyle = '#5B7185';
    c.textAlign = 'center';
    c.font = '500 14px ' + F;
    c.fillText('No samples in this month', W / 2, y + rowH / 2);
    y += rowH;
  }

  rows.forEach((e, i) => {
    if (i % 2 === 0) {
      c.fillStyle = '#F2F7FA';
      c.fillRect(pad, y, W - 2 * pad, rowH);
    }
    const my = y + rowH / 2;
    c.fillStyle = '#0B1E2E';
    c.font = '500 14px ' + F;
    c.textAlign = cols[0][2];
    c.fillText(dlabel(dateISO(e.ts)), cols[0][1], my);
    c.textAlign = cols[1][2];
    c.fillText(tOf(e.ts), cols[1][1], my);
    c.textAlign = cols[2][2];
    c.font = '700 14px ' + F;
    c.fillText(String(e.f.v), cols[2][1], my);

    if (hasStatus) {
      const st = sampStatus(limits, e.f.v);
      c.textAlign = 'left';
      c.font = '700 13px ' + F;
      c.fillStyle = st[1] === 'ok' ? '#12936B' : '#D6455A';
      c.fillText(st[0], cols[3][1], my);
    }
    y += rowH;
  });

  c.strokeStyle = '#D5E1EA';
  c.lineWidth = 1;
  c.strokeRect(pad, titleH, W - 2 * pad, y - titleH);

  c.textAlign = 'left';
  c.fillStyle = '#0B1E2E';
  c.font = '600 14px ' + F;
  if (summary) {
    c.fillText(
      summary.n + (summary.n === 1 ? ' sample' : ' samples') + '   ·   Average: ' + summary.avg + ' ppm',
      pad,
      y + 26
    );
  }
  if (summary && summary.out) {
    c.fillStyle = '#D6455A';
    c.fillText('Out of limits: ' + summary.out, pad, y + 50);
  }

  cv.toBlob(b => {
    if (b) saveFile('line-samples-' + month + '.png', b);
  }, 'image/png');
}
