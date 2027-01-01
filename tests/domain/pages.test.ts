import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_PAGES,
  PAGE_KEYS,
  PAGE_META,
  canUsePage,
  isPageKey,
  normalizePages,
  pageAccessLabel,
} from '../../src/domain/pages.ts';

describe('pages - normalization', () => {
  test('a missing value means every page (backward compatibility)', () => {
    assert.deepEqual(normalizePages(undefined), [...PAGE_KEYS]);
    assert.deepEqual(normalizePages(null), [...PAGE_KEYS]);
    assert.deepEqual(ALL_PAGES, [...PAGE_KEYS]);
  });

  test('an array keeps known keys in canonical order and drops unknown ones', () => {
    assert.deepEqual(normalizePages(['forms', 'inventory', 'nope', 'forms']), ['inventory', 'forms']);
    assert.deepEqual(normalizePages([]), []);
    assert.deepEqual(normalizePages(['water']), ['water']);
  });

  test('Postgres text array strings and JSON-ish values are accepted', () => {
    assert.deepEqual(normalizePages('{forms,inventory}'), ['inventory', 'forms']);
    assert.deepEqual(normalizePages('["water","timesheet"]'), ['water', 'timesheet']);
    assert.deepEqual(normalizePages('water'), ['water']);
  });

  test('isPageKey accepts only the six known pages', () => {
    for (const key of PAGE_KEYS) assert.equal(isPageKey(key), true);
    assert.equal(isPageKey('admin'), false);
    assert.equal(isPageKey('home'), false);
    assert.equal(isPageKey(null), false);
  });

  test('every page has a label and description', () => {
    assert.equal(Object.keys(PAGE_META).length, PAGE_KEYS.length);
    for (const key of PAGE_KEYS) {
      assert.ok(PAGE_META[key].label.length > 0);
      assert.ok(PAGE_META[key].description.length > 0);
      assert.equal(PAGE_META[key].key, key);
    }
  });
});

describe('pages - access rules', () => {
  test('viewers and editors can use only the selected pages', () => {
    assert.equal(canUsePage('viewer', ['inventory'], 'inventory'), true);
    assert.equal(canUsePage('viewer', ['inventory'], 'forms'), false);
    assert.equal(canUsePage('editor', ['forms', 'water'], 'forms'), true);
    assert.equal(canUsePage('editor', ['forms', 'water'], 'inventory'), false);
    assert.equal(canUsePage('editor', [], 'forms'), false);
  });

  test('a missing selection means all pages for viewer and editor', () => {
    for (const role of ['viewer', 'editor'] as const) {
      for (const page of PAGE_KEYS) assert.equal(canUsePage(role, undefined, page), true);
    }
  });

  test('administrators always have every page, even with an empty selection', () => {
    for (const page of PAGE_KEYS) {
      assert.equal(canUsePage('admin', [], page), true);
      assert.equal(canUsePage('admin', ['forms'], page), true);
    }
  });

  test('signed-out users get no pages', () => {
    for (const page of PAGE_KEYS) {
      assert.equal(canUsePage(null, [...PAGE_KEYS], page), false);
      assert.equal(canUsePage(undefined, [...PAGE_KEYS], page), false);
    }
  });

  test('pageAccessLabel summarises the selection', () => {
    assert.equal(pageAccessLabel(undefined), 'All pages');
    assert.equal(pageAccessLabel([...PAGE_KEYS]), 'All pages');
    assert.equal(pageAccessLabel(['inventory', 'forms']), '2 of 6 pages');
    assert.equal(pageAccessLabel([]), 'No pages');
    assert.equal(pageAccessLabel(['inventory']), '1 of 6 pages');
  });
});
