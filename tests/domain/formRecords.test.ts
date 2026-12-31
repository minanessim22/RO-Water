import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createBlankData, type FormData } from '../../src/domain/forms.ts';
import { getForm } from '../../src/domain/formRegistry.ts';
import {
  describeFormRecord,
  filterFormRecords,
  formRecordDateISO,
  matchesFormRecord,
  normalizeArabicSearch,
  type FormRecordRow,
} from '../../src/domain/formRecords.ts';

const NOW = Date.UTC(2026, 11, 28, 12, 0, 0);

function makeRow(
  code: string,
  overrides: Partial<FormRecordRow> = {},
  fill?: (data: FormData) => void
): FormRecordRow {
  const def = getForm(code);
  assert.ok(def, 'form exists: ' + code);
  const data = createBlankData(def, NOW);
  fill?.(data);
  return {
    id: 'row-' + code,
    form_code: code,
    department: def.owner,
    title: def.ar,
    doc_number: data.fields[def.docNumberKey ?? ''] || null,
    doc_date: data.fields[def.docDateKey ?? ''] || null,
    data,
    rev: 1,
    updated_by: 'sara.qa@panorama.test',
    updated_at: '2026-12-28T12:00:00.000Z',
    ...overrides,
  };
}

describe('formRecords - complete detail description', () => {
  test('F-04 detail includes every field label/value, filled table rows, choices, notes and signatures', () => {
    const def = getForm('F-04');
    assert.ok(def);
    const row = makeRow('F-04', {}, (data) => {
      data.fields.reportNo = 'QC-2026-014';
      data.fields.item = 'سكر أبيض';
      data.fields.supplier = 'شركة النيل للسكر';
      data.fields.date = '28/12/2026';
      // Fill just two table rows so the register can omit empty rows.
      const colKeys = (def.columns ?? []).filter((c) => !c.compute).map((c) => c.key);
      const rowValues: Record<string, string> = {};
      for (const key of colKeys) rowValues[key] = 'قيمة ' + key;
      data.rows[0] = rowValues;
      data.rows[1] = { ...rowValues, item: 'قيمة ثانية' };
      const group = def.choices?.find((g) => g.key === 'decision');
      const accepted = group?.options.find((o) => o.value === 'accepted');
      if (accepted) data.choices.decision = accepted.value;
      data.notes = 'تم فحص الشحنة بالكامل.';
      data.sigs[0] = { name: 'م. سارة عادل', sign: 'سارة عادل', date: '28/12/2026' };
    });

    const detail = describeFormRecord(row);
    assert.equal(detail.formCode, 'F-04');
    assert.equal(detail.formTitle, def.ar);
    assert.equal(detail.fields.length, def.fields.length);
    assert.ok(detail.fields.some((e) => e.label === def.fields[0].label && e.value === 'QC-2026-014'));
    assert.equal(detail.fields.find((e) => e.label === 'المورد')?.value, 'شركة النيل للسكر');

    assert.ok(detail.table);
    assert.equal(detail.table.columns.length, (def.columns?.length ?? 0) + 1);
    assert.equal(detail.table.columns[0], 'م');
    assert.equal(detail.table.rows.length, 2);
    assert.equal(detail.table.rows[0][0], '1');
    assert.equal(detail.table.rows[1][0], '2');

    const decisionLabel = def.choices?.find((g) => g.key === 'decision')?.label;
    assert.ok(detail.choices.some((e) => e.label === decisionLabel && e.value === 'مقبول'));

    assert.equal(detail.notes, 'تم فحص الشحنة بالكامل.');
    assert.equal(detail.signatures.length, def.signatures?.length);
    assert.equal(detail.signatures[0].role, def.signatures?.[0]?.role);
    assert.equal(detail.signatures[0].name, 'م. سارة عادل');

    assert.ok(detail.content.includes('شركة النيل للسكر'));
    assert.ok(detail.content.includes('سكر أبيض'));
    assert.ok(detail.content.includes('تم فحص الشحنة بالكامل.'));
    assert.ok(detail.content.includes('28/12/2026'));
  });

  test('F-13 tags expose all four cards with their fields in detail and search content', () => {
    const def = getForm('F-13');
    assert.ok(def);
    const row = makeRow('F-13', { id: 'row-tags', doc_number: null, doc_date: null }, (data) => {
      assert.ok(Array.isArray(data.tags));
      data.tags[0][def.fields[0].key] = 'مياه شرب 500 مل';
      data.tags[0][def.fields[1].key] = 'PLT-1042 / B-261228-A';
      data.notes = 'ملاحظة على البطاقات';
    });

    const detail = describeFormRecord(row);
    assert.equal(detail.fields.length, 0);
    assert.equal(detail.tags.length, 4);
    assert.equal(detail.tags[0].title, def.tags?.[0]?.ar);
    assert.ok(detail.tags[0].entries.some((e) => e.value === 'مياه شرب 500 مل'));
    assert.ok(detail.tags[0].entries.some((e) => e.value === 'PLT-1042 / B-261228-A'));
    assert.ok(detail.content.includes('مياه شرب 500 مل'));
    assert.ok(detail.content.includes('ملاحظة على البطاقات'));
  });
});

describe('formRecords - search, date parsing and multi-filter', () => {
  const f04 = makeRow(
    'F-04',
    { id: 'f04', doc_number: 'QC-2026-014', doc_date: '28/12/2026', updated_at: '2026-12-28T12:30:00Z' },
    (data) => {
      data.fields.reportNo = 'QC-2026-014';
      data.fields.date = '28/12/2026';
      data.fields.item = 'سكر أبيض';
      data.fields.supplier = 'شركة النيل للسكر';
      data.notes = 'الشحنة مطابقة للمواصفات';
      data.sigs[0] = { name: 'م. أحمد فؤاد', sign: 'أحمد فؤاد', date: '28/12/2026' };
    }
  );
  const f10Early = makeRow(
    'F-10',
    { id: 'f10a', doc_number: 'PLT-1001', doc_date: '27/12/2026', updated_by: 'production@panorama.test' },
    (data) => {
      data.fields.palletNo = 'PLT-1001';
      data.fields.productionDate = '27/12/2026';
      data.fields.product = 'مياه شرب 1.5 لتر';
    }
  );
  const f10Late = makeRow(
    'F-10',
    { id: 'f10b', doc_number: 'PLT-1002', doc_date: '29/12/2026', updated_by: 'production@panorama.test' },
    (data) => {
      data.fields.palletNo = 'PLT-1002';
      data.fields.productionDate = '29/12/2026';
      data.fields.product = 'مياه شرب 500 مل';
    }
  );
  const rows = [f04, f10Early, f10Late];

  test('search requires every token and matches Arabic variants, notes and signatures', () => {
    assert.equal(normalizeArabicSearch('  أَحْمَد  '), 'احمد');
    assert.equal(filterFormRecords(rows, { query: 'سكر أبيض' }).map((r) => r.id).join(','), 'f04');
    assert.equal(filterFormRecords(rows, { query: 'احمد' }).map((r) => r.id).join(','), 'f04');
    assert.equal(filterFormRecords(rows, { query: 'سكر مطابقة' }).map((r) => r.id).join(','), 'f04');
    assert.equal(filterFormRecords(rows, { query: 'سكر غير-موجود' }).length, 0);
    // Document metadata is searchable even when it is not a form field.
    assert.equal(filterFormRecords(rows, { query: 'qc-2026-014' }).map((r) => r.id).join(','), 'f04');
    assert.equal(filterFormRecords(rows, { query: 'production' }).length, 2);
  });

  test('multi-select form and department filters combine with an inclusive document-date range', () => {
    assert.equal(filterFormRecords(rows, { formCodes: ['F-10', 'F-04'] }).length, 3);
    assert.equal(filterFormRecords(rows, { formCodes: ['F-10'], departments: ['production'] }).map((r) => r.id).join(','), 'f10a,f10b');
    assert.equal(filterFormRecords(rows, { fromDate: '2026-12-28', toDate: '2026-12-29' }).map((r) => r.id).join(','), 'f04,f10b');
    assert.equal(filterFormRecords(rows, { formCodes: ['F-10'], fromDate: '2026-12-28', query: '500' }).map((r) => r.id).join(','), 'f10b');
    assert.equal(filterFormRecords(rows, { departments: ['sales'] }).length, 0);
  });

  test('dates parse DD/MM/YYYY and ISO; rows without a document date are excluded by date filters', () => {
    assert.equal(formRecordDateISO('28/12/2026'), '2026-12-28');
    assert.equal(formRecordDateISO('2026-12-28T10:15:00Z'), '2026-12-28');
    assert.equal(formRecordDateISO(''), null);
    assert.equal(formRecordDateISO('not-a-date'), null);
    const noDate = makeRow('F-13', { id: 'nodate', doc_number: null, doc_date: null });
    assert.equal(matchesFormRecord(noDate, describeFormRecord(noDate), { fromDate: '2026-01-01' }), false);
    assert.equal(matchesFormRecord(noDate, describeFormRecord(noDate), {}), true);
  });
});
