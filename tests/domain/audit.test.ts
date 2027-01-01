import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIT_FILTERS,
  auditActionMeta,
  auditCategory,
  auditChangeLines,
  filterAuditEntries,
} from '../../src/domain/audit.ts';

describe('audit - action metadata', () => {
  test('known actions map to a label, tone and category', () => {
    assert.deepEqual(auditActionMeta('movement.update'), {
      label: 'Movement edited',
      tone: 'amber',
      category: 'movements',
    });
    assert.equal(auditCategory('movement.delete'), 'movements');
    assert.equal(auditCategory('batch.identity'), 'batches');
    assert.equal(auditCategory('batch.details'), 'batches');
    assert.equal(auditCategory('access.update'), 'access');
    assert.equal(auditCategory('user.create'), 'access');
    assert.equal(auditCategory('user.delete'), 'access');
  });

  test('unknown actions fall back safely and are only visible under All', () => {
    const meta = auditActionMeta('something.custom');
    assert.equal(meta.category, 'other');
    assert.equal(meta.tone, 'gray');
    assert.equal(meta.label, 'something custom');
    assert.equal(auditCategory(''), 'other');
    assert.equal(auditCategory('access.delete'), 'access');
    assert.deepEqual(
      AUDIT_FILTERS.map((f) => f.value),
      ['all', 'movements', 'batches', 'access']
    );
  });
});

describe('audit - change lines', () => {
  test('movement edit shows only changed fields with before → after', () => {
    const lines = auditChangeLines('movement.update', {
      before: { kind: 'receipt', qty: 150, ref_no: 'GRN-1', note: '' },
      after: { kind: 'issue', qty: 50, ref_no: 'GRN-2', note: '' },
    });
    assert.deepEqual(lines, [
      { label: 'Type', before: 'Receipt', after: 'Issue / sale' },
      { label: 'Quantity', before: '150', after: '50' },
      { label: 'Reference', before: 'GRN-1', after: 'GRN-2' },
    ]);
  });

  test('movement delete lists the recorded values without an after value', () => {
    const lines = auditChangeLines('movement.delete', {
      before: { kind: 'production', qty: 100, ref_no: 'WO-100', note: 'إنتاج خط 1' },
    });
    assert.deepEqual(lines, [
      { label: 'Type', before: 'Production' },
      { label: 'Quantity', before: '100' },
      { label: 'Reference', before: 'WO-100' },
      { label: 'Note', before: 'إنتاج خط 1' },
    ]);
  });

  test('batch identity shows changed identity fields only', () => {
    const before = {
      batch_no: 'B-1', item: 'FG-500 · مياه', warehouse: 'FG · مخزن التام', status: 'available',
      production_date: '2027-01-01', expiry_date: '2027-12-31', qc_ref: 'QC-1', notes: '',
    };
    const after = { ...before, batch_no: 'B-2', warehouse: 'RAW · مخزن الخامات' };
    assert.deepEqual(auditChangeLines('batch.identity', { before, after }), [
      { label: 'Batch number', before: 'B-1', after: 'B-2' },
      { label: 'Warehouse', before: 'FG · مخزن التام', after: 'RAW · مخزن الخامات' },
    ]);
  });

  test('batch details shows status, dates, QC and notes changes', () => {
    const before = { status: 'available', qc_ref: 'QC-118', notes: '', expiry_date: '2027-12-31' };
    const after = { status: 'quarantine', qc_ref: null, notes: 'held by QA', expiry_date: '2028-01-01' };
    assert.deepEqual(auditChangeLines('batch.details', { before, after }), [
      { label: 'Status', before: 'available', after: 'quarantine' },
      { label: 'Expiry date', before: '2027-12-31', after: '2028-01-01' },
      { label: 'QC reference', before: 'QC-118', after: '—' },
      { label: 'Notes', before: '—', after: 'held by QA' },
    ]);
  });

  test('access update shows role and timesheet changes with friendly labels', () => {
    const lines = auditChangeLines('access.update', {
      before: { role: 'viewer', timesheet: false },
      after: { role: 'admin', timesheet: true },
    });
    assert.deepEqual(lines, [
      { label: 'Role', before: 'Viewer', after: 'Administrator' },
      { label: 'Timesheet', before: 'Disabled', after: 'Enabled' },
    ]);
  });

  test('user create and delete entries show the account fields', () => {
    assert.deepEqual(
      auditChangeLines('user.create', { email: 'new@panorama.test', role: 'editor', timesheet: true }),
      [
        { label: 'E-mail', before: 'new@panorama.test' },
        { label: 'Role', before: 'Editor' },
        { label: 'Timesheet', before: 'Enabled' },
      ]
    );
    assert.deepEqual(
      auditChangeLines('user.delete', {
        email: 'old@panorama.test', role: 'viewer', timesheet: false,
      }),
      [
        { label: 'E-mail', before: 'old@panorama.test' },
        { label: 'Role', before: 'Viewer' },
        { label: 'Timesheet', before: 'Disabled' },
      ]
    );
    assert.deepEqual(
      auditChangeLines('access.delete', {
        before: { email: 'old@panorama.test', role: 'editor', timesheet: true },
      }),
      [
        { label: 'E-mail', before: 'old@panorama.test' },
        { label: 'Role', before: 'Editor' },
        { label: 'Timesheet', before: 'Enabled' },
      ]
    );
  });

  test('malformed or unknown details produce no change lines', () => {
    assert.deepEqual(auditChangeLines('movement.update', null), []);
    assert.deepEqual(auditChangeLines('movement.update', 'not-an-object'), []);
    assert.deepEqual(auditChangeLines('made.up', { before: { x: 1 }, after: { x: 2 } }), []);
  });

  test('access update lists page access changes with friendly page labels', () => {
    const lines = auditChangeLines('access.update', {
      before: {
        role: 'viewer',
        timesheet: false,
        pages: ['water', 'inventory', 'production', 'analysis', 'forms', 'timesheet'],
      },
      after: { role: 'viewer', timesheet: false, pages: ['inventory', 'forms'] },
    });
    assert.deepEqual(lines, [
      {
        label: 'Pages',
        before: 'All pages',
        after: 'Inventory & Traceability, Forms & Documents',
      },
    ]);

    const cleared = auditChangeLines('access.update', {
      before: { role: 'viewer', timesheet: false, pages: ['forms'] },
      after: { role: 'viewer', timesheet: false, pages: [] },
    });
    assert.deepEqual(cleared, [{ label: 'Pages', before: 'Forms & Documents', after: 'None' }]);
  });

  test('removed access keeps the recorded pages, and legacy entries without pages stay quiet', () => {
    const removed = auditChangeLines('access.delete', {
      before: { email: 'old@x.test', role: 'viewer', timesheet: false, pages: ['water', 'forms'] },
    });
    assert.deepEqual(removed, [
      { label: 'E-mail', before: 'old@x.test' },
      { label: 'Role', before: 'Viewer' },
      { label: 'Timesheet', before: 'Disabled' },
      { label: 'Pages', before: 'Water Station, Forms & Documents' },
    ]);
    // Older audit entries had no pages field: normalising both sides to "all"
    // keeps them from showing a misleading pages change.
    const legacy = auditChangeLines('access.update', {
      before: { role: 'viewer', timesheet: false },
      after: { role: 'editor', timesheet: true },
    });
    assert.deepEqual(legacy, [
      { label: 'Role', before: 'Viewer', after: 'Editor' },
      { label: 'Timesheet', before: 'Disabled', after: 'Enabled' },
    ]);
  });
});

describe('audit - filtering', () => {
  const entries = [
    { action: 'movement.update', actor_email: 'admin@x.test', summary: 'Movement on batch B-1 changed' },
    { action: 'movement.delete', actor_email: 'admin@x.test', summary: 'Movement deleted from batch B-1' },
    { action: 'batch.identity', actor_email: 'admin@x.test', summary: 'Batch B-1 identity corrected to B-2' },
    { action: 'access.update', actor_email: 'admin@x.test', summary: 'Access for editor@x.test changed' },
    { action: 'user.create', actor_email: 'owner@x.test', summary: 'Account created: new@x.test (viewer)' },
  ];

  test('category filters split movements, batches and access', () => {
    assert.equal(filterAuditEntries(entries, 'all', '').length, 5);
    assert.deepEqual(filterAuditEntries(entries, 'movements', '').map((e) => e.action), ['movement.update', 'movement.delete']);
    assert.deepEqual(filterAuditEntries(entries, 'batches', '').map((e) => e.action), ['batch.identity']);
    assert.deepEqual(filterAuditEntries(entries, 'access', '').map((e) => e.action), ['access.update', 'user.create']);
  });

  test('search tokens match action, actor and summary, and combine with category', () => {
    assert.equal(filterAuditEntries(entries, 'all', 'deleted').length, 1);
    assert.equal(filterAuditEntries(entries, 'access', 'owner').length, 1);
    assert.equal(filterAuditEntries(entries, 'movements', 'editor').length, 0);
    assert.equal(filterAuditEntries(entries, 'all', 'B-1 admin').length, 3);
    assert.equal(filterAuditEntries(entries, 'all', 'MOVEMENT EDITED').length, 1);
  });
});
