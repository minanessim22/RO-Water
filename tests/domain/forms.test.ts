import { describe, it, expect } from '../test-shim.ts';
import {
  CYCLE_GUIDE,
  DEPARTMENTS,
  FORMS,
  cyclesForDepartment,
  departmentFormCount,
  formsForDepartment,
  getDepartment,
  getForm,
} from '../../src/domain/formRegistry.ts';
import {
  NOTES_MAX,
  computeCell,
  createBlankData,
  dateDisplayToISO,
  dateDisplayValue,
  datetimeDisplayToLocalInput,
  datetimeDisplayValue,
  docMeta,
  fileBaseName,
  formatNumber,
  isoToDateDisplay,
  localInputToDatetimeDisplay,
  normalizeTime,
  nowHHMM,
  normalizeFormData,
  parseNumber,
  stampLabel,
  sumComputedColumn,
  todayDMY,
} from '../../src/domain/forms.ts';
import type { FormDef } from '../../src/domain/forms.ts';
import {
  clearAllFormDrafts,
  clearFormDraft,
  loadFormDraft,
  saveFormDraft,
} from '../../src/offline/formDrafts.ts';

const form = (code: string): FormDef => {
  const def = getForm(code);
  if (!def) throw new Error(`missing form ${code}`);
  return def;
};

const WIDTHS: Record<string, string[]> = {
  'F-01': ['13', '27', '9', '15', '14', '17'],
  'F-02': ['13', '25', '9', '13', '16', '19'],
  'F-03': ['14', '25', '9', '15', '15', '17'],
  'F-04': ['25', '25', '20', '24'],
  'F-05': ['13', '25', '9', '15', '15', '18'],
  'F-06': ['13', '24', '9', '13', '15', '21'],
  'F-07': ['13', '24', '9', '15', '15', '19'],
  'F-08': ['13', '24', '9', '14', '16', '19'],
  'F-09': ['13', '24', '9', '14', '15', '20'],
  'F-11': ['20', '16', '14', '22', '22'],
  'F-12': ['19', '13', '18', '18', '27'],
  'F-14': ['28', '14', '14', '18', '20'],
  'F-15': ['20', '26', '16', '14', '18'],
  'F-16': ['22', '18', '18', '36'],
  'F-17': ['12', '12', '11', '11', '12', '17', '20'],
  'F-18': ['12', '22', '8', '11', '11', '11', '20'],
};

describe('department forms registry', () => {
  it('contains exactly F-01..F-18 with unique codes and bilingual titles', () => {
    expect(FORMS.length).toBe(18);
    const codes = FORMS.map((item) => item.code);
    expect(new Set(codes).size).toBe(18);
    const expected = Array.from({ length: 18 }, (_, i) => `F-${String(i + 1).padStart(2, '0')}`);
    expect(codes).toEqual(expected);
    for (const item of FORMS) {
      expect(item.ar.length > 2).toBe(true);
      expect(item.en.length > 2).toBe(true);
      expect(item.summary.length > 10).toBe(true);
      expect(getDepartment(item.owner) !== undefined).toBe(true);
    }
  });

  it('has six departments with unique ids, icons and descriptions', () => {
    expect(DEPARTMENTS.length).toBe(6);
    expect(DEPARTMENTS.map((d) => d.id)).toEqual([
      'quality',
      'warehouse',
      'purchasing',
      'production',
      'sales',
      'finance',
    ]);
    for (const d of DEPARTMENTS) {
      expect(d.ar.length > 2).toBe(true);
      expect(d.en.length > 2).toBe(true);
      expect(d.description.length > 10).toBe(true);
    }
  });

  it('keeps every form field, choice and signature well-formed', () => {
    for (const def of FORMS) {
      const fieldKeys = def.fields.map((f) => f.key);
      expect(new Set(fieldKeys).size).toBe(fieldKeys.length);
      if (def.docNumberKey) expect(fieldKeys.includes(def.docNumberKey)).toBe(true);
      if (def.docDateKey) expect(fieldKeys.includes(def.docDateKey)).toBe(true);

      for (const group of def.choices ?? []) {
        const values = group.options.map((o) => o.value);
        expect(new Set(values).size).toBe(values.length);
        if (group.defaults) {
          if (group.kind !== 'multi') expect(group.defaults.length).toBe(1);
          for (const d of group.defaults) expect(values.includes(d)).toBe(true);
        }
      }

      if (def.layout === 'tags') {
        expect(def.tags?.length).toBe(4);
        expect((def.signatures ?? []).length).toBe(0);
        expect(def.rowCount ?? 0).toBe(0);
      } else {
        expect((def.signatures ?? []).length > 0).toBe(true);
        expect((def.copies ?? '').length > 0).toBe(true);
        expect(def.rowCount === undefined || def.rowCount === 0 || (def.columns ?? []).length > 0).toBe(true);
      }
    }
  });

  it('uses the exact column widths that sum to 95 or 94 (serial column 5 or 6)', () => {
    for (const def of FORMS) {
      if (!def.columns) continue;
      const widths = def.columns.map((c) => c.width);
      expect(widths).toEqual(WIDTHS[def.code]);
      const sum = widths.reduce((a, w) => a + Number(w), 0);
      expect(sum).toBe(WIDTHS[def.code].reduce((a, w) => a + Number(w), 0));
      const serial = 100 - sum;
      expect(serial === 5 || serial === 6).toBe(true);
    }
  });

  it('pins the computed columns and totals', () => {
    const f02 = form('F-02');
    const total02 = f02.columns!.find((c) => c.key === 'total')!;
    expect(total02.compute).toBe('lineTotal');
    expect(total02.from).toEqual(['qty', 'price']);

    const f14 = form('F-14');
    const total14 = f14.columns!.find((c) => c.key === 'total')!;
    expect(total14.compute).toBe('lineTotal');
    expect(total14.from).toEqual(['qty', 'price']);

    const f18 = form('F-18');
    const diff = f18.columns!.find((c) => c.key === 'difference')!;
    expect(diff.compute).toBe('difference');
    expect(diff.from).toEqual(['actualBalance', 'bookBalance']);

    const f04 = form('F-04');
    expect(f04.columns!.find((c) => c.key === 'match')!.type).toBe('select');
    expect(f04.columns!.find((c) => c.key === 'match')!.options).toEqual(['مطابق', 'غير مطابق']);
  });

  it('maps ownership and shared sign-off forms per department', () => {
    const counts: Record<string, number> = {};
    for (const d of DEPARTMENTS) counts[d.id] = departmentFormCount(d.id);
    expect(counts).toEqual({
      quality: 9,
      warehouse: 16,
      purchasing: 4,
      production: 5,
      sales: 2,
      finance: 6,
    });

    expect(formsForDepartment('quality').owned.map((f) => f.code)).toEqual(['F-04', 'F-12', 'F-13']);
    expect(formsForDepartment('quality').shared.map((f) => f.code)).toEqual([
      'F-03',
      'F-06',
      'F-09',
      'F-10',
      'F-11',
      'F-16',
    ]);

    expect(formsForDepartment('warehouse').owned.map((f) => f.code)).toEqual([
      'F-01',
      'F-03',
      'F-05',
      'F-06',
      'F-08',
      'F-15',
      'F-17',
      'F-18',
    ]);
    expect(formsForDepartment('warehouse').shared.map((f) => f.code)).toEqual([
      'F-04',
      'F-07',
      'F-09',
      'F-10',
      'F-11',
      'F-12',
      'F-14',
      'F-16',
    ]);
    expect(formsForDepartment('purchasing').owned.map((f) => f.code)).toEqual(['F-02']);
    expect(formsForDepartment('production').owned.map((f) => f.code)).toEqual([
      'F-07',
      'F-09',
      'F-10',
      'F-11',
    ]);
    expect(formsForDepartment('sales').owned.map((f) => f.code)).toEqual(['F-14', 'F-16']);
    expect(formsForDepartment('finance').owned.length).toBe(0);
    expect(formsForDepartment('finance').shared.map((f) => f.code)).toEqual([
      'F-01',
      'F-02',
      'F-05',
      'F-14',
      'F-16',
      'F-18',
    ]);
  });

  it('transcribes the F-00 cover: four cycles, five fixed rules and valid links', () => {
    expect(CYCLE_GUIDE.code).toBe('F-00');
    expect(CYCLE_GUIDE.cycles.length).toBe(4);
    expect(CYCLE_GUIDE.rules.length).toBe(5);
    expect(CYCLE_GUIDE.cycles.map((c) => c.id)).toEqual([
      'purchase',
      'issue',
      'production',
      'sales',
    ]);
    for (const cycle of CYCLE_GUIDE.cycles) {
      expect(cycle.steps.length).toBe(5);
      for (const step of cycle.steps) {
        if (step.code && step.code !== 'FEFO') {
          expect(getForm(step.code) !== undefined).toBe(true);
        }
      }
    }
    expect(CYCLE_GUIDE.rules[2]).toBe('قرار الإفراج والحجز والرفض من الجودة فقط.');
    expect(CYCLE_GUIDE.cycles[0].note).toContain('F-06');
  });

  it('keeps the original signature roles for key forms', () => {
    const roles = (code: string) => (form(code).signatures ?? []).map((sig) => sig.role);
    expect(roles('F-01')).toEqual(['أمين المخزن', 'مدير المخازن', 'مدير المشتريات', 'الاعتماد']);
    expect(roles('F-04')).toEqual(['فاحص الجودة', 'مدير الجودة', 'علم أمين المخزن']);
    expect(roles('F-09')).toEqual(['مشرف الإنتاج', 'أمين المخزن', 'الجودة']);
    expect(roles('F-10')).toEqual(['مشرف الإنتاج', 'الجودة', 'أمين المخزن']);
    expect(roles('F-12')).toEqual(['فاحص الجودة', 'مدير الجودة', 'علم أمين المخزن']);
    expect(roles('F-15')).toEqual(['أمين المخزن', 'السائق', 'أمن البوابة', 'استلام العميل']);
    expect(roles('F-18')).toEqual(['لجنة الجرد', 'أمين المخزن', 'الحسابات', 'اعتماد الإدارة']);
  });

  it('maps each F-00 cycle to the departments that take part in it', () => {
    expect(cyclesForDepartment('quality').map((c) => c.id)).toEqual([
      'purchase',
      'issue',
      'production',
    ]);
    expect(cyclesForDepartment('warehouse').map((c) => c.id)).toEqual([
      'purchase',
      'issue',
      'production',
      'sales',
    ]);
    expect(cyclesForDepartment('purchasing').map((c) => c.id)).toEqual(['purchase']);
    expect(cyclesForDepartment('production').map((c) => c.id)).toEqual(['issue', 'production']);
    expect(cyclesForDepartment('sales').map((c) => c.id)).toEqual(['sales']);
    expect(cyclesForDepartment('finance')).toEqual([]);
    for (const cycle of CYCLE_GUIDE.cycles) {
      for (const step of cycle.steps) {
        if (step.dept === 'العميل') expect((step.depts ?? []).length).toBe(0);
        else expect((step.depts ?? []).length > 0).toBe(true);
      }
    }
  });
});

describe('blank documents (createBlankData)', () => {
  const NOW = Date.UTC(2026, 11, 28, 12, 0, 0);

  it('builds F-04 with eight rows, prefilled date, choice groups and three signatures', () => {
    const def = form('F-04');
    const data = createBlankData(def, NOW);
    expect(data.fields.date).toBe('28/12/2026');
    expect(data.fields.reportNo).toBe('');
    expect(data.fields.receivedQty).toBe('');
    expect(data.rows.length).toBe(8);
    expect(data.rows[0]).toEqual({ item: '', spec: '', result: '', match: '' });
    expect(data.choices.decision).toBe('');
    expect(data.choices.acceptedQty).toBe('');
    expect(data.choices.holdQty).toBe('');
    expect(data.choices.rejectedQty).toBe('');
    expect(data.notes).toBe('');
    expect(data.sigs.length).toBe(3);
    expect(data.sigs[0]).toEqual({ name: '', sign: '', date: '' });
    expect(data.tags).toBe(undefined);
  });

  it('applies default single choices for under-inspection forms', () => {
    expect(createBlankData(form('F-03'), NOW).choices.packaging).toBe('');
    expect(createBlankData(form('F-03'), NOW).choices.status).toBe('under_inspection');
    expect(createBlankData(form('F-05'), NOW).choices.receiptStatus).toBe('under_inspection');
    expect(createBlankData(form('F-11'), NOW).choices.receiptStatus).toBe('under_inspection');
    expect(createBlankData(form('F-02'), NOW).choices.attachments).toEqual([]);
    expect(createBlankData(form('F-02'), NOW).choices.receiptStatus).toBe(undefined);
  });

  it('prefills document dates with today and time fields with the current Cairo time', () => {
    expect(createBlankData(form('F-11'), NOW).fields.productionDate).toBe('28/12/2026');
    expect(createBlankData(form('F-02'), NOW).fields.date).toBe('28/12/2026');
    expect(createBlankData(form('F-02'), NOW).fields.deliveryDate).toBe('');
    expect(createBlankData(form('F-14'), NOW).fields.deliveryDate).toBe('');

    const f10 = createBlankData(form('F-10'), NOW);
    expect(f10.fields.productionDate).toBe('28/12/2026');
    expect(f10.fields.expiryDate).toBe('');
    expect(f10.fields.palletTime).toBe('14:00');

    expect(createBlankData(form('F-15'), NOW).fields.exitTime).toBe('14:00');
    expect(createBlankData(form('F-03'), NOW).fields.dateTime).toBe('28/12/2026 14:00');

    const f13 = createBlankData(form('F-13'), NOW);
    expect(f13.tags?.map((tag) => tag.date)).toEqual([
      '28/12/2026',
      '28/12/2026',
      '28/12/2026',
      '28/12/2026',
    ]);
    expect(f13.tags?.[0].item).toBe('');
  });

  it('builds F-13 as four tags of six fields and no table rows or signatures', () => {
    const data = createBlankData(form('F-13'), NOW);
    expect(data.rows.length).toBe(0);
    expect(data.sigs.length).toBe(0);
    expect(data.tags?.length).toBe(4);
    expect(Object.keys(data.tags![0])).toEqual(['item', 'palletBatch', 'qty', 'reason', 'date', 'qc']);
    expect(data.fields).toEqual({});
  });

  it('builds F-10 pallet card without table or notes', () => {
    const data = createBlankData(form('F-10'), NOW);
    expect(data.rows.length).toBe(0);
    expect(data.fields.palletNo).toBe('');
    expect(data.choices.qualityStatus).toBe('');
    expect(data.notes).toBe('');
    expect(data.sigs.length).toBe(3);
  });
});

describe('number parsing and computed cells', () => {
  it('parses Latin and Arabic-Indic numbers, grouping and decimal comma', () => {
    expect(parseNumber('1,250.5')).toBe(1250.5);
    expect(parseNumber('١٢٣٤')).toBe(1234);
    expect(parseNumber('١٬٢٥٠٫٥')).toBe(1250.5);
    expect(parseNumber('12,5')).toBe(12.5);
    expect(parseNumber('1,234')).toBe(1234);
    expect(parseNumber('1 250')).toBe(1250);
    expect(parseNumber('  -3.5 ')).toBe(-3.5);
    expect(parseNumber('.5')).toBe(0.5);
    expect(parseNumber('0005')).toBe(5);
    expect(parseNumber(12)).toBe(12);
    expect(parseNumber(Number.NaN)).toBeNull();
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('   ')).toBeNull();
    expect(parseNumber('5 كجم')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('1,23,4')).toBeNull();
    expect(parseNumber('1,234,567.89')).toBe(1234567.89);
  });

  it('formats numbers with grouping, rounding and optional sign', () => {
    expect(formatNumber(1250.5)).toBe('1,250.5');
    expect(formatNumber(0.1 + 0.2)).toBe('0.3');
    expect(formatNumber(1 / 3)).toBe('0.33');
    expect(formatNumber(3, { signed: true })).toBe('+3');
    expect(formatNumber(-2, { signed: true })).toBe('-2');
    expect(formatNumber(0, { signed: true })).toBe('0');
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe('');
  });

  it('computes line totals for F-02 and F-14 and sums them', () => {
    const def = form('F-02');
    const totalCol = def.columns!.find((c) => c.key === 'total')!;
    expect(computeCell(totalCol, { qty: '3', price: '12.5' })).toBe('37.5');
    expect(computeCell(totalCol, { qty: '٣', price: '١٢٫٥' })).toBe('37.5');
    expect(computeCell(totalCol, { qty: '3', price: '' })).toBe('');
    expect(computeCell(totalCol, { qty: 'abc', price: '12' })).toBe('');

    const data = createBlankData(def, Date.UTC(2026, 11, 28, 12));
    data.rows[0].qty = '2';
    data.rows[0].price = '10.5';
    data.rows[1].qty = '3';
    data.rows[1].price = '4';
    data.rows[2].qty = '1';
    expect(sumComputedColumn(def, data, 'total')).toBe(33);
    expect(sumComputedColumn(def, data, 'qty')).toBeNull();

    const f14 = form('F-14');
    const data14 = createBlankData(f14, Date.UTC(2026, 11, 28, 12));
    data14.rows[0].qty = '10';
    data14.rows[0].price = '25';
    expect(sumComputedColumn(f14, data14, 'total')).toBe(250);
  });

  it('computes signed stock-count differences for F-18', () => {
    const def = form('F-18');
    const diff = def.columns!.find((c) => c.key === 'difference')!;
    expect(computeCell(diff, { bookBalance: '100', actualBalance: '105' })).toBe('+5');
    expect(computeCell(diff, { bookBalance: '100', actualBalance: '95' })).toBe('-5');
    expect(computeCell(diff, { bookBalance: '100', actualBalance: '100' })).toBe('0');
    expect(computeCell(diff, { bookBalance: '100', actualBalance: '' })).toBe('');
    expect(computeCell(diff, { bookBalance: '١٠٠', actualBalance: '١٢٠' })).toBe('+20');
  });
});

const FIXED_NOW = Date.UTC(2026, 11, 28, 12, 0, 0);

describe('normalizeFormData', () => {
  it('returns a blank form for null, arrays, strings and numbers', () => {
    const def = form('F-04');
    const blank = createBlankData(def, Date.UTC(2026, 11, 28, 12));
    for (const bad of [null, undefined, 'x', 42, [], true]) {
      const out = normalizeFormData(def, bad, FIXED_NOW);
      expect(out.fields).toEqual(blank.fields);
      expect(out.rows).toEqual(blank.rows);
      expect(out.choices).toEqual(blank.choices);
      expect(out.sigs).toEqual(blank.sigs);
    }
  });

  it('keeps known fields and drops unknown keys and wrong types', () => {
    const def = form('F-05');
    const out = normalizeFormData(def, {
      fields: {
        voucherNo: 'V-100',
        date: '29/12/2026',
        store: 123,
        unknown: 'nope',
        supplier: { evil: true },
      },
      rows: [],
      choices: {},
      notes: 'ok',
      sigs: [],
    });
    expect(out.fields.voucherNo).toBe('V-100');
    expect(out.fields.date).toBe('29/12/2026');
    expect(out.fields.store).toBe('123');
    expect(out.fields.supplier).toBe('');
    expect('unknown' in out.fields).toBe(false);
    expect(out.rows.length).toBe(10);
    expect(out.choices.receiptStatus).toBe('under_inspection');
  });

  it('normalizes rows, strips computed keys, clamps lengths and pads missing rows', () => {
    const def = form('F-02');
    const longNote = 'x'.repeat(NOTES_MAX + 250);
    const longCell = 'y'.repeat(900);
    const out = normalizeFormData(def, {
      fields: { poNo: 'PO-1' },
      rows: [
        { code: 'A1', name: longCell, unit: 'كرتونة', qty: '2', price: '5', total: '999', extra: 'drop' },
        { code: 77, qty: 3, price: 4 },
      ],
      choices: { attachments: ['invoice', 'bogus', 'invoice', 7], bogus: 'x' },
      notes: longNote,
      sigs: [{ name: 'Ali', sign: 'Ali', date: '28/12/2026' }, 'bad'],
    });
    expect(out.rows.length).toBe(10);
    expect(out.rows[0].code).toBe('A1');
    expect(out.rows[0].name.length).toBe(400);
    expect(out.rows[0].qty).toBe('2');
    expect(out.rows[0].price).toBe('5');
    expect('total' in out.rows[0]).toBe(false);
    expect('extra' in out.rows[0]).toBe(false);
    expect(out.rows[1].code).toBe('77');
    expect(out.rows[1].qty).toBe('3');
    expect(out.rows[2].code).toBe('');
    expect(out.choices.attachments).toEqual(['invoice']);
    expect('bogus' in out.choices).toBe(false);
    expect(out.notes.length).toBe(NOTES_MAX);
    expect(out.sigs.length).toBe(4);
    expect(out.sigs[0]).toEqual({ name: 'Ali', sign: 'Ali', date: '28/12/2026' });
    expect(out.sigs[1]).toEqual({ name: '', sign: '', date: '' });
  });

  it('rejects out-of-range single options and keeps valid ones', () => {
    const def = form('F-04');
    expect(normalizeFormData(def, { choices: { decision: 'accepted' } }).choices.decision).toBe('accepted');
    expect(normalizeFormData(def, { choices: { decision: 'hacked' } }).choices.decision).toBe('');
    const amounts = normalizeFormData(def, { choices: { acceptedQty: 5, holdQty: '٢', rejectedQty: null } }).choices;
    expect(amounts.acceptedQty).toBe('5');
    expect(amounts.holdQty).toBe('٢');
    expect(amounts.rejectedQty).toBe('');
  });

  it('normalizes F-13 tags to four complete cards', () => {
    const def = form('F-13');
    const out = normalizeFormData(def, {
      tags: [
        { item: 'مياه 500 مل', palletBatch: 'P-1 / B-1', qty: '20 كرتونة', reason: 'فحص', date: '28/12/2026', qc: 'سارة', extra: 'x' },
        { item: 'مياه 1.5 لتر' },
        'bad',
      ],
    });
    expect(out.tags?.length).toBe(4);
    expect(out.tags![0]).toEqual({
      item: 'مياه 500 مل',
      palletBatch: 'P-1 / B-1',
      qty: '20 كرتونة',
      reason: 'فحص',
      date: '28/12/2026',
      qc: 'سارة',
    });
    expect(out.tags![1].item).toBe('مياه 1.5 لتر');
    expect(out.tags![1].qc).toBe('');
    expect(out.tags![2].item).toBe('');
    expect(out.fields).toEqual({});
    expect(out.rows).toEqual([]);
  });

  it('round-trips a filled document through JSON', () => {
    const def = form('F-14');
    const data = createBlankData(def, Date.UTC(2026, 11, 28, 12));
    data.fields.salesOrderNo = 'SO-77';
    data.fields.customer = 'شركة النيل';
    data.rows[0] = { item: 'مياه 500 مل', qty: '10', price: '25', notes: 'تسليم صباحي' };
    data.notes = 'سطر أول\nسطر ثانٍ';
    data.sigs[0] = { name: 'محمد', sign: 'محمد', date: '28/12/2026' };
    const out = normalizeFormData(def, JSON.parse(JSON.stringify(data)));
    expect(out).toEqual(data);
  });

  it('canonicalises legacy ISO dates, times and datetimes into the displayed format', () => {
    const f04 = form('F-04');
    const out04 = normalizeFormData(f04, { fields: { date: '2026-12-28' } }, FIXED_NOW);
    expect(out04.fields.date).toBe('28/12/2026');

    const f03 = form('F-03');
    expect(
      normalizeFormData(f03, { fields: { dateTime: '2026-12-28T14:05' } }, FIXED_NOW).fields.dateTime
    ).toBe('28/12/2026 14:05');

    const f11 = form('F-11');
    expect(
      normalizeFormData(f11, { rows: [{ productionDate: '2026-12-27' }] }, FIXED_NOW).rows[0]
        .productionDate
    ).toBe('27/12/2026');

    const f13 = form('F-13');
    expect(
      normalizeFormData(f13, { tags: [{ date: '2026-12-26' }] }, FIXED_NOW).tags![0].date
    ).toBe('26/12/2026');

    const f10 = form('F-10');
    expect(
      normalizeFormData(f10, { fields: { palletTime: '2:30 PM' } }, FIXED_NOW).fields.palletTime
    ).toBe('14:30');
  });
});

describe('date and time picker helpers', () => {
  it('converts displayed dates to ISO and back, rejecting impossible dates', () => {
    expect(dateDisplayToISO('28/12/2026')).toBe('2026-12-28');
    expect(dateDisplayToISO('2/3/2026')).toBe('2026-03-02');
    expect(dateDisplayToISO('2026-12-28')).toBe('2026-12-28');
    expect(dateDisplayToISO('٢٨/١٢/٢٠٢٦')).toBe('2026-12-28');
    expect(dateDisplayToISO('31/02/2026')).toBe('');
    expect(dateDisplayToISO('29/02/2026')).toBe('');
    expect(dateDisplayToISO('29/02/2028')).toBe('2028-02-29');
    expect(dateDisplayToISO('hello')).toBe('');
    expect(dateDisplayToISO('')).toBe('');
    expect(isoToDateDisplay('2026-12-28')).toBe('28/12/2026');
    expect(isoToDateDisplay('bad')).toBe('');
    expect(dateDisplayValue('2026-12-28')).toBe('28/12/2026');
    expect(dateDisplayValue('not a date')).toBe('not a date');
  });

  it('normalises times and datetime-local values for native pickers', () => {
    expect(normalizeTime('9:05')).toBe('09:05');
    expect(normalizeTime('09:05:30')).toBe('09:05');
    expect(normalizeTime('2:30 PM')).toBe('14:30');
    expect(normalizeTime('12:05 AM')).toBe('00:05');
    expect(normalizeTime('12:05 PM')).toBe('12:05');
    expect(normalizeTime('٢:٣٠ م')).toBe('14:30');
    expect(normalizeTime('25:00')).toBe('');
    expect(normalizeTime('9:60')).toBe('');
    expect(normalizeTime('abc')).toBe('');
    expect(nowHHMM(Date.UTC(2026, 11, 28, 12, 0, 0))).toBe('14:00');
    expect(nowHHMM(Date.UTC(2026, 11, 28, 22, 30, 0))).toBe('00:30');
    expect(datetimeDisplayToLocalInput('28/12/2026 14:05')).toBe('2026-12-28T14:05');
    expect(datetimeDisplayToLocalInput('2026-12-28T14:05')).toBe('2026-12-28T14:05');
    expect(datetimeDisplayToLocalInput('28/12/2026')).toBe('');
    expect(localInputToDatetimeDisplay('2026-12-28T14:05')).toBe('28/12/2026 14:05');
    expect(localInputToDatetimeDisplay('bad')).toBe('');
    expect(datetimeDisplayValue('2026-12-28T09:05')).toBe('28/12/2026 09:05');
    expect(datetimeDisplayValue('نص قديم')).toBe('نص قديم');
  });
});

describe('document metadata and file names', () => {
  const NOW = Date.UTC(2026, 11, 28, 12, 0, 0);

  it('uses the factory timezone for todayDMY and stamp labels', () => {
    expect(todayDMY(NOW)).toBe('28/12/2026');
    // 22:30 UTC = 00:30 next day in Cairo (UTC+2 in December).
    expect(todayDMY(Date.UTC(2026, 11, 28, 22, 30, 0))).toBe('29/12/2026');
    expect(stampLabel('2026-12-28T12:05:00Z')).toBe('28/12 14:05');
    expect(stampLabel('not-a-date')).toBe('');
  });

  it('extracts doc number and date per form', () => {
    const f04 = form('F-04');
    const d04 = createBlankData(f04, NOW);
    d04.fields.reportNo = '  QC-123 / 2026 ';
    d04.fields.date = '28/12/2026';
    expect(docMeta(f04, d04)).toEqual({ docNumber: 'QC-123 / 2026', docDate: '28/12/2026' });

    const f13 = form('F-13');
    expect(docMeta(f13, createBlankData(f13, NOW))).toEqual({ docNumber: null, docDate: null });

    const f17 = form('F-17');
    const d17 = createBlankData(f17, NOW);
    d17.fields.itemCode = 'RM-001';
    expect(docMeta(f17, d17)).toEqual({ docNumber: 'RM-001', docDate: null });

    const f02 = form('F-02');
    const d02 = createBlankData(f02, NOW);
    d02.fields.poNo = '';
    expect(docMeta(f02, d02).docNumber).toBeNull();
  });

  it('builds a clean PDF file name with code, Arabic title and reference', () => {
    const f04 = form('F-04');
    const d = createBlankData(f04, NOW);
    d.fields.reportNo = 'QC/123:2026?';
    const name = fileBaseName(f04, d, NOW);
    expect(name).toContain('F-04');
    expect(name).toContain('تقرير فحص الخامات وقرار الجودة');
    expect(name.includes('/')).toBe(false);
    expect(name.includes(':')).toBe(false);
    expect(name.includes('?')).toBe(false);

    const f13 = form('F-13');
    expect(fileBaseName(f13, createBlankData(f13, NOW), NOW)).toContain('28-12-2026');
    const f02 = form('F-02');
    expect(fileBaseName(f02, createBlankData(f02, NOW), NOW).length <= 120).toBe(true);
  });
});

describe('in-memory form drafts', () => {
  it('keeps unsaved form data in memory only and never touches localStorage', () => {
    clearAllFormDrafts();
    const g = globalThis as any;
    const previous = g.localStorage;
    const fail = (): never => {
      throw new Error('localStorage must not be used for form drafts');
    };
    g.localStorage = { getItem: fail, setItem: fail, removeItem: fail, clear: fail };
    try {
      const data = createBlankData(form('F-04'), Date.UTC(2026, 11, 28, 12));
      data.fields.reportNo = 'QC-DRAFT';
      saveFormDraft('F-04', { id: null, data, at: 123 });
      const loaded = loadFormDraft('F-04');
      expect(loaded !== null).toBe(true);
      expect(loaded!.id).toBeNull();
      expect(loaded!.rev).toBeNull();
      expect(loaded!.data.fields.reportNo).toBe('QC-DRAFT');
      expect(loaded!.at).toBe(123);
    } finally {
      clearAllFormDrafts();
      if (previous === undefined) delete g.localStorage;
      else g.localStorage = previous;
    }
  });

  it('isolates drafts per form, overwrites the same form and clears one or all', () => {
    clearAllFormDrafts();
    const a = createBlankData(form('F-04'), Date.UTC(2026, 11, 28, 12));
    a.fields.reportNo = 'A';
    const b = createBlankData(form('F-05'), Date.UTC(2026, 11, 28, 12));
    b.fields.voucherNo = 'B';
    saveFormDraft('F-04', { id: 'doc-4', rev: 2, data: a, at: 1 });
    saveFormDraft('F-05', { id: null, data: b, at: 2 });
    expect(loadFormDraft('F-04')!.data.fields.reportNo).toBe('A');
    expect(loadFormDraft('F-04')!.id).toBe('doc-4');
    expect(loadFormDraft('F-04')!.rev).toBe(2);
    expect(loadFormDraft('F-05')!.data.fields.voucherNo).toBe('B');
    expect(loadFormDraft('F-06')).toBeNull();

    const a2 = createBlankData(form('F-04'), Date.UTC(2026, 11, 28, 12));
    a2.fields.reportNo = 'A2';
    saveFormDraft('F-04', { id: 'doc-4', rev: 3, data: a2, at: 3 });
    expect(loadFormDraft('F-04')!.data.fields.reportNo).toBe('A2');
    expect(loadFormDraft('F-04')!.rev).toBe(3);

    clearFormDraft('F-04');
    expect(loadFormDraft('F-04')).toBeNull();
    expect(loadFormDraft('F-05')!.data.fields.voucherNo).toBe('B');

    // Sign-out / account switch wipes every form's draft.
    clearAllFormDrafts();
    expect(loadFormDraft('F-05')).toBeNull();
  });
});
