export interface AuthSession {
  access: string;
  refresh: string;
}

const DEFAULT_URL = 'https://vzammutcdmznmbmpguxt.supabase.co';
const DEFAULT_KEY = 'sb_publishable_8Hyhyge9UVkPByP6tD_Xcg_UL7DPVTZ';

export const SUPABASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_SUPABASE_URL) ||
  DEFAULT_URL;

export const SUPABASE_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_SUPABASE_KEY) ||
  DEFAULT_KEY;

export class SupabaseClient {
  private session: AuthSession | null = null;
  private refreshPromise: Promise<boolean | null> | null = null;

  constructor() {
    this.session = this.loadSession();
  }

  public getSession(): AuthSession | null {
    return this.session;
  }

  public setSession(session: AuthSession | null): void {
    this.session = session;
    try {
      if (session) {
        localStorage.setItem('plantlog_sess', JSON.stringify(session));
      } else {
        localStorage.removeItem('plantlog_sess');
      }
    } catch {}
  }

  public loadSession(): AuthSession | null {
    try {
      const raw = localStorage.getItem('plantlog_sess');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  public clearSession(): void {
    this.setSession(null);
  }

  public async authCall(grantType: 'password' | 'refresh_token', body: Record<string, any>): Promise<Response> {
    return fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=${grantType}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  }

  /**
   * Refresh the access token.
   * - `true`  → refreshed
   * - `false` → the refresh token was rejected (session cleared, must log in)
   * - `null`  → the network/storage failed; the session is kept for a later retry
   */
  public async refresh(): Promise<boolean | null> {
    if (!this.session) return false;
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = (async (): Promise<boolean | null> => {
      try {
        const r = await this.authCall('refresh_token', { refresh_token: this.session!.refresh });
        if (!r.ok) {
          this.clearSession();
          return false;
        }
        const j = await r.json();
        if (!j || !j.access_token) {
          this.clearSession();
          return false;
        }
        this.setSession({ access: j.access_token, refresh: j.refresh_token });
        return true;
      } catch {
        // Network (or DNS) failure — never drop the stored session here.
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  public async api<T = any>(
    method: string,
    path: string,
    body?: any,
    retry = true,
    prefer?: string
  ): Promise<T> {
    const h: Record<string, string> = {
      apikey: SUPABASE_KEY,
      'Content-Type': 'application/json',
    };

    if (this.session) {
      h.Authorization = 'Bearer ' + this.session.access;
    } else if (SUPABASE_KEY.startsWith('eyJ')) {
      h.Authorization = 'Bearer ' + SUPABASE_KEY;
    }

    const preferHeader = prefer || 'return=minimal';
    if (method !== 'GET') {
      h.Prefer = preferHeader;
    }

    let r: Response;
    try {
      r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        method,
        headers: h,
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e: any) {
      const er: any = new Error('network');
      er.net = true;
      throw er;
    }

    if (r.status === 401 && this.session && retry) {
      const refreshed = await this.refresh();
      if (refreshed === true) {
        return this.api<T>(method, path, body, false, prefer);
      }
    }

    if (!r.ok) {
      const text = await r.text();
      const er: any = new Error(text);
      er.status = r.status;
      throw er;
    }

    if (method === 'GET') return r.json();
    // Mutations normally use return=minimal (204 / empty body); callers that
    // need the stored row (e.g. form documents with server-side audit stamps)
    // opt in with return=representation.
    if (preferHeader.includes('return=representation')) return r.json();
    return null as any;
  }

  public async signOut(): Promise<void> {
    if (this.session) {
      try {
        await fetch(`${SUPABASE_URL}/auth/v1/logout?scope=local`, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: 'Bearer ' + this.session.access,
          },
        });
      } catch {}
    }
    this.clearSession();
  }
}

export const supabase = new SupabaseClient();
