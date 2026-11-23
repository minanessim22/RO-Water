import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeJwt, emailFromSession, userIdFromSession } from '../../src/domain/jwt.ts';

const b64url = (s: string): string =>
  Buffer.from(s, 'binary').toString('base64url');

// A payload whose base64 length is ≡ 1 (mod 4) is the case that throws in a
// naive `atob(part)` implementation (T10). Build one deterministically.
function tokenWithPayload(payload: object): string {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  return `${header}.${body}.sig`;
}

test('decodeJwt reads a normal payload', () => {
  const payload = { sub: 'user-123', email: 'op@example.com', exp: 1999999999 };
  const out = decodeJwt(tokenWithPayload(payload));
  assert.equal(out.sub, 'user-123');
  assert.equal(out.email, 'op@example.com');
  assert.equal(out.exp, 1999999999);
});

test('decodeJwt survives every base64 payload length', () => {
  // Sweep string lengths so all `len % 4` remainders that a real base64url
  // payload can produce (0, 2, 3) are exercised.
  const remainders = new Set<number>();
  for (let extra = 0; extra < 8; extra++) {
    const email = 'a'.repeat(extra) + '@x.io';
    const token = tokenWithPayload({ sub: 'u-' + extra, email });
    const raw = token.split('.')[1];
    remainders.add(raw.length % 4);
    const decoded = decodeJwt(token);
    assert.equal(decoded.email, email, `failed for padded-length ${raw.length % 4}`);
    assert.equal(decoded.sub, 'u-' + extra);
  }
  assert.ok(remainders.size >= 2, 'sweep must cover more than one remainder');
});

test('a truncated payload (len % 4 === 1) is rejected without throwing', () => {
  // Real base64 output never has remainder 1; a corrupted/stripped token can.
  // A naive atob() throws on it, decodeJwt must degrade to {} instead.
  const fiveChars = 'AAAAA';
  assert.equal(fiveChars.length % 4, 1);
  assert.throws(() => atob(fiveChars), 'sanity check: atob really throws here');
  assert.deepEqual(decodeJwt(`h.${fiveChars}.sig`), {});
});

test('decodeJwt never throws on malformed input', () => {
  for (const bad of ['', 'x', 'a.b', 'a.b.c', '...', null, undefined]) {
    assert.deepEqual(decodeJwt(bad as any), {});
  }
});

test('session helpers expose the email and the user id', () => {
  const session = { access: tokenWithPayload({ sub: 'user-123', email: 'op@example.com' }), refresh: 'r' };
  assert.equal(emailFromSession(session), 'op@example.com');
  assert.equal(userIdFromSession(session), 'user-123');
  assert.equal(emailFromSession(null), '');
  assert.equal(userIdFromSession(null), '');
});
