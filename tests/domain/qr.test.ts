import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { qrMatrix, safeQrMatrix } from '../../src/domain/qr.ts';
import { batchTraceUrl, publicTraceUrl } from '../../src/domain/inventory.ts';

const TRACE = batchTraceUrl('19adcab5-0fb0-4063-8040-d4cad63e084b', 'https://panorama.qd.je/');

function finderIsValid(modules: boolean[][], originX: number, originY: number): boolean {
  for (let dy = 0; dy < 7; dy += 1) {
    for (let dx = 0; dx < 7; dx += 1) {
      const border = dx === 0 || dx === 6 || dy === 0 || dy === 6;
      const center = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
      const expected = border || center;
      if (modules[originY + dy][originX + dx] !== expected) return false;
    }
  }
  return true;
}

describe('qr - matrix', () => {
  test('encodes the batch trace URL into a square QR with the three finder patterns', () => {
    const qr = qrMatrix(TRACE);
    assert.equal(qr.modules.length, qr.size);
    assert.ok(qr.modules.every((row) => row.length === qr.size));
    assert.equal(qr.size, 21 + 4 * (qr.version - 1));
    assert.ok(qr.version >= 1 && qr.version <= 40);
    assert.ok(qr.size >= 21);
    assert.equal(finderIsValid(qr.modules, 0, 0), true, 'top-left finder');
    assert.equal(finderIsValid(qr.modules, qr.size - 7, 0), true, 'top-right finder');
    assert.equal(finderIsValid(qr.modules, 0, qr.size - 7), true, 'bottom-left finder');
  });

  test('the SVG path contains one square per dark module and nothing else', () => {
    const qr = qrMatrix(TRACE);
    const dark = qr.modules.flat().filter(Boolean).length;
    const squares = (qr.path.match(/M/g) || []).length;
    assert.equal(squares, dark);
    assert.ok(dark > 0);
    assert.match(qr.path, /^(M\d+ \d+h1v1h-1z)+$/);
  });

  test('is deterministic and changes with the payload or error-correction level', () => {
    const a = qrMatrix(TRACE);
    const b = qrMatrix(TRACE);
    const c = qrMatrix(TRACE + 'x');
    assert.equal(a.path, b.path);
    assert.equal(a.size, b.size);
    assert.notEqual(a.path, c.path);

    for (const level of ['L', 'M', 'Q', 'H'] as const) {
      const qr = qrMatrix(TRACE, level);
      assert.equal(qr.size, 21 + 4 * (qr.version - 1));
      assert.equal(finderIsValid(qr.modules, 0, 0), true, `finder at ECC ${level}`);
    }
    // Higher error correction never needs a smaller symbol for the same text.
    assert.ok(qrMatrix(TRACE, 'H').version >= qrMatrix(TRACE, 'L').version);
  });

  test('safeQrMatrix returns null for empty or oversized payloads instead of throwing', () => {
    assert.equal(safeQrMatrix(''), null);
    assert.equal(safeQrMatrix('x'.repeat(5000)), null);
    assert.ok(safeQrMatrix(TRACE));
  });
});

describe('qr - batch trace link', () => {
  test('builds the /?batch= deep link from the production base', () => {
    assert.equal(
      batchTraceUrl('19adcab5-0fb0-4063-8040-d4cad63e084b', 'https://panorama.qd.je/'),
      'https://panorama.qd.je/?batch=19adcab5-0fb0-4063-8040-d4cad63e084b'
    );
    assert.equal(batchTraceUrl('b-1', 'https://panorama.qd.je'), 'https://panorama.qd.je/?batch=b-1');
  });

  test('drops an existing query/hash and keeps a sub-path trailing slash', () => {
    assert.equal(
      batchTraceUrl('b-1', 'https://panorama.qd.je/?theme=dark#top'),
      'https://panorama.qd.je/?batch=b-1'
    );
    assert.equal(
      batchTraceUrl('b-1', 'https://example.test/app/'),
      'https://example.test/app/?batch=b-1'
    );
    assert.equal(
      batchTraceUrl('b-1', 'https://example.test/index.html'),
      'https://example.test/?batch=b-1'
    );
  });

  test('percent-encodes the id and returns an empty link for missing input', () => {
    assert.equal(batchTraceUrl('a b&c', 'https://panorama.qd.je/'), 'https://panorama.qd.je/?batch=a%20b%26c');
    assert.equal(batchTraceUrl('', 'https://panorama.qd.je/'), '');
    assert.equal(batchTraceUrl('b-1', ''), '');
  });
});

describe('qr - public trace link', () => {
  test('builds the /?trace= link for the dedicated trace page and uppercases the code', () => {
    assert.equal(
      publicTraceUrl('rw-46426da8051201b0', 'https://panorama.qd.je/'),
      'https://panorama.qd.je/?trace=RW-46426DA8051201B0'
    );
    assert.equal(
      publicTraceUrl('RW-46426DA8051201B0', 'https://panorama.qd.je'),
      'https://panorama.qd.je/?trace=RW-46426DA8051201B0'
    );
  });

  test('drops existing query/hash, keeps a sub-path and percent-encodes the code', () => {
    assert.equal(
      publicTraceUrl('rw-abc123', 'https://panorama.qd.je/?theme=dark#top'),
      'https://panorama.qd.je/?trace=RW-ABC123'
    );
    assert.equal(
      publicTraceUrl('rw-abc123', 'https://example.test/app/'),
      'https://example.test/app/?trace=RW-ABC123'
    );
    assert.equal(
      publicTraceUrl('rw-a b&c', 'https://panorama.qd.je/'),
      'https://panorama.qd.je/?trace=RW-A%20B%26C'
    );
  });

  test('returns an empty link for a missing code or base', () => {
    assert.equal(publicTraceUrl('', 'https://panorama.qd.je/'), '');
    assert.equal(publicTraceUrl('   ', 'https://panorama.qd.je/'), '');
    assert.equal(publicTraceUrl('RW-ABC123', ''), '');
  });
});
