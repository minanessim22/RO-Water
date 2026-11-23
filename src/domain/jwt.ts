export interface JwtPayload {
  sub?: string;
  email?: string;
  exp?: number;
  [key: string]: unknown;
}

/**
 * Decode a JWT payload (base64url) without verifying the signature.
 * Base64 payload lengths that are not a multiple of 4 must be padded before
 * `atob`, otherwise it throws — that bug silently aborted timesheet saves in
 * the migrated app, so padding lives here, in one place, and both the store and
 * the timesheet view use this function.
 */
export function decodeJwt(token: string | null | undefined): JwtPayload {
  try {
    const part = String(token || '').split('.')[1];
    if (!part) return {};
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const raw =
      typeof atob === 'function'
        ? atob(padded)
        : Buffer.from(padded, 'base64').toString('binary');
    return JSON.parse(raw) as JwtPayload;
  } catch {
    return {};
  }
}

export function emailFromSession(session: { access: string } | null | undefined): string {
  if (!session) return '';
  const e = decodeJwt(session.access).email;
  return typeof e === 'string' ? e : '';
}

export function userIdFromSession(session: { access: string } | null | undefined): string {
  if (!session) return '';
  const sub = decodeJwt(session.access).sub;
  return typeof sub === 'string' ? sub : '';
}
