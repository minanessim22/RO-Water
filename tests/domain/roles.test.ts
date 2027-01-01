import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROLE_META,
  STORED_ROLES,
  canEditRole,
  isAdminRole,
  normalizeAppRole,
  normalizeStoredRole,
  roleAccessLabel,
  roleBadgeLabel,
} from '../../src/domain/roles.ts';

describe('roles - normalization and permissions', () => {
  test('normalizeAppRole accepts only viewer, editor and admin', () => {
    assert.equal(normalizeAppRole('viewer'), 'viewer');
    assert.equal(normalizeAppRole('editor'), 'editor');
    assert.equal(normalizeAppRole('admin'), 'admin');
    assert.equal(normalizeAppRole('pending'), null);
    assert.equal(normalizeAppRole('Administrator'), null);
    assert.equal(normalizeAppRole(null), null);
    assert.equal(normalizeAppRole(undefined), null);
    assert.equal(normalizeAppRole(42), null);
  });

  test('normalizeStoredRole keeps admin and falls back to pending for unknown values', () => {
    for (const role of STORED_ROLES) assert.equal(normalizeStoredRole(role), role);
    assert.equal(normalizeStoredRole('owner'), 'pending');
    assert.equal(normalizeStoredRole(null), 'pending');
    assert.equal(normalizeStoredRole(''), 'pending');
  });

  test('canEditRole grants editor workflow rights to editor and admin only', () => {
    assert.equal(canEditRole('admin'), true);
    assert.equal(canEditRole('editor'), true);
    assert.equal(canEditRole('viewer'), false);
    assert.equal(canEditRole(null), false);
    assert.equal(canEditRole(undefined), false);
  });

  test('isAdminRole is true only for admin', () => {
    assert.equal(isAdminRole('admin'), true);
    assert.equal(isAdminRole('editor'), false);
    assert.equal(isAdminRole('viewer'), false);
    assert.equal(isAdminRole(null), false);
  });

  test('badge and access labels cover the three signed-in roles', () => {
    assert.equal(roleBadgeLabel('admin'), 'Admin');
    assert.equal(roleBadgeLabel('editor'), 'Editor');
    assert.equal(roleBadgeLabel('viewer'), 'Viewer');
    assert.equal(roleBadgeLabel(null), 'Viewer');
    assert.equal(roleAccessLabel('admin'), 'Administrator access');
    assert.equal(roleAccessLabel('editor'), 'Editor access');
    assert.equal(roleAccessLabel('viewer'), 'Viewer access');
    assert.equal(roleAccessLabel(null), 'Viewer access');
  });

  test('every stored role has a label, description and tone', () => {
    const tones = new Set(['gray', 'blue', 'teal', 'amber']);
    for (const role of STORED_ROLES) {
      const meta = ROLE_META[role];
      assert.ok(meta.label.length > 0, role + ' label');
      assert.ok(meta.description.length > 0, role + ' description');
      assert.ok(tones.has(meta.tone), role + ' tone');
    }
    assert.equal(ROLE_META.editor.description.toLowerCase().includes('stock'), true);
    assert.equal(ROLE_META.admin.description.includes('users & access'), true);
  });
});
