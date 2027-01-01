import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { LogRow, LogType, AppLimits, TankKey } from '../domain/types.ts';
import { supabase, type AuthSession } from '../api/supabase.ts';
import { OfflineStorage } from '../offline/storage.ts';
import { clearAllFormDrafts } from '../offline/formDrafts.ts';
import { SyncEngine } from '../offline/syncEngine.ts';
import { syncTimesheetQueue } from '../offline/timesheetSync.ts';
import { dateISO } from '../domain/tz.ts';
import { emailFromSession, userIdFromSession } from '../domain/jwt.ts';
import { build } from '../domain/buildMsg.ts';
import {
  canEditRole,
  isAdminRole,
  normalizeAppRole,
  type AppRole,
} from '../domain/roles.ts';
import {
  ALL_PAGES,
  canUsePage,
  normalizePages,
  type PageKey,
} from '../domain/pages.ts';

export type ViewType =
  | 'home'
  | 'main'
  | 'calc'
  | 'samp'
  | 'time'
  | 'stats'
  | 'prod'
  | 'forms'
  | 'inventory'
  | 'admin'
  | 'login';

export type ActiveModal = 'none' | 'history' | 'excel' | 'limits' | 'tank' | 'confirm';

export interface ConfirmState {
  title: string;
  body: string;
  extra?: string;
  kindClass?: string;
  onConfirm: () => void;
}

export interface AppContextType {
  session: AuthSession | null;
  role: AppRole | null;
  isAdmin: boolean;
  /** Pages the signed-in account may use (administrators always have all). */
  pages: PageKey[];
  canAccessPage: (page: PageKey) => boolean;
  hasTs: boolean;
  canWrite: boolean;
  userEmail: string;
  userName: string;
  userInitials: string;
  items: LogRow[];
  limits: AppLimits;
  currentView: ViewType;
  /** Incremented whenever the Forms destination is chosen; remounts FormsView at the hub. */
  formsEpoch: number;
  selectedDay: string;
  viewToday: boolean;
  isOnline: boolean;
  connStatus: string;
  editingItem: LogRow | null;
  isBooting: boolean;
  loginError: string;
  loginRequired: boolean;
  pendingCount: number;

  // Modals
  activeModal: ActiveModal;
  activeTankKey: TankKey | null;
  confirmState: ConfirmState | null;
  openHistoryModal: () => void;
  openExcelModal: () => void;
  openLimitsModal: () => void;
  openTankModal: (tank: TankKey) => void;
  openConfirmModal: (data: ConfirmState) => void;
  closeModal: () => void;

  // Actions
  setView: (v: ViewType) => void;
  setSelectedDay: (d: string) => void;
  signIn: (email: string, pass: string) => Promise<boolean>;
  signOut: (msg?: string) => Promise<void>;
  discardQueue: () => void;
  addEntry: (type: LogType, f: Record<string, any>, ts: number) => Promise<'synced' | 'queued'>;
  updateEntry: (id: string, type: LogType, f: Record<string, any>, ts: number) => Promise<void>;
  deleteEntry: (id: string) => Promise<void>;
  startEditing: (item: LogRow) => void;
  cancelEditing: () => void;
  saveTankLevel: (tank: TankKey, level: number) => Promise<void>;
  saveLimits: (newLimits: AppLimits) => Promise<void>;
  recalc: () => Promise<void>;
  reload: () => Promise<void>;
}

const AppContext = createContext<AppContextType | null>(null);

function who(s: string): string {
  return String(s).split('@')[0];
}

function userInitials(email: string): string {
  if (!email) return 'U';
  const name = String(email).split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '');
  const parts = name.split(/[._-]/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (name.slice(0, 2) || 'U').toUpperCase();
}

function uuid(): string {
  const webCrypto = typeof crypto !== 'undefined' ? crypto : undefined;
  // Prefer the platform generator; the manual v4 fallback below uses the Web
  // Crypto CSPRNG instead of the old predictable PRNG and keeps the exact
  // UUID v4 shape.
  if (webCrypto && typeof webCrypto.randomUUID === 'function') {
    return webCrypto.randomUUID();
  }
  if (!webCrypto || typeof webCrypto.getRandomValues !== 'function') {
    // Every supported browser and Node >= 22 exposes Web Crypto; throw rather
    // than silently generating predictable ids.
    throw new Error('Secure UUID generation is unavailable');
  }
  const bytes = new Uint8Array(16);
  webCrypto.getRandomValues(bytes);
  let i = 0;
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const nibble = i % 2 === 0 ? bytes[i >> 1] >> 4 : bytes[i >> 1] & 0x0f;
    i += 1;
    return (c === 'x' ? nibble : (nibble & 0x3) | 0x8).toString(16);
  });
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSessionState] = useState<AuthSession | null>(() => supabase.loadSession());
  const [role, setRole] = useState<AppRole | null>(null);
  const [pages, setPages] = useState<PageKey[]>([...ALL_PAGES]);
  const pagesRef = useRef<PageKey[]>([...ALL_PAGES]);
  const applyPages = useCallback((next: PageKey[]) => {
    pagesRef.current = next;
    setPages(next);
  }, []);
  const [hasTs, setHasTs] = useState(false);
  const [currentView, setViewRaw] = useState<ViewType>('home');
  const [formsEpoch, setFormsEpoch] = useState(0);
  const [serverRows, setServerRows] = useState<LogRow[]>([]);
  const [queue, setQueue] = useState<LogRow[]>(() => OfflineStorage.loadQueue());
  const [limits, setLimits] = useState<AppLimits>({});
  const [selectedDay, setSelectedDayState] = useState<string>(() => dateISO(Date.now()));
  const [viewToday, setViewToday] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [editingItem, setEditingItem] = useState<LogRow | null>(null);
  const [isBooting, setIsBooting] = useState(true);
  const [loginError, setLoginError] = useState('');
  // Set when the session is still valid but the app must show the login screen
  // (e.g. a cold start with no network and no cached state). The stored session
  // is deliberately kept so the user is not forced to type a password.
  const [loginRequired, setLoginRequired] = useState(false);

  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [activeTankKey, setActiveTankKey] = useState<TankKey | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  const openHistoryModal = useCallback(() => setActiveModal('history'), []);
  const openExcelModal = useCallback(() => setActiveModal('excel'), []);
  const openLimitsModal = useCallback(() => setActiveModal('limits'), []);
  const openTankModal = useCallback((tank: TankKey) => {
    setActiveTankKey(tank);
    setActiveModal('tank');
  }, []);
  const openConfirmModal = useCallback((data: ConfirmState) => {
    setConfirmState(data);
    setActiveModal('confirm');
  }, []);
  const closeModal = useCallback(() => {
    setActiveModal('none');
    setActiveTankKey(null);
    setConfirmState(null);
  }, []);

  const pollIntervalRef = useRef<any>(null);

  const canWrite = canEditRole(role);
  const isAdmin = isAdminRole(role);
  const canAccessPage = useCallback(
    (page: PageKey) => canUsePage(role, pages, page),
    [role, pages]
  );

  const userEmail = useMemo(() => emailFromSession(session), [session]);

  const userName = useMemo(() => (userEmail ? who(userEmail) : 'User'), [userEmail]);
  const userInitialsVal = useMemo(() => userInitials(userEmail), [userEmail]);

  const items = useMemo(() => SyncEngine.merge(serverRows, queue), [serverRows, queue]);

  const connStatus = useMemo(
    () => SyncEngine.connText(isOnline, queue.length),
    [isOnline, queue.length]
  );

  const setView = useCallback(
    (v: ViewType) => {
      if (v === 'main' && !canAccessPage('water')) v = 'home';
      if (v === 'samp' && !canAccessPage('water')) v = 'home';
      if (v === 'calc' && (!canWrite || !canAccessPage('water'))) v = 'home';
      if (v === 'time' && (!(session && hasTs) || !canAccessPage('timesheet'))) v = 'home';
      if (v === 'stats' && (!session || !canAccessPage('analysis'))) v = 'home';
      if (v === 'prod' && (!session || !canAccessPage('production'))) v = 'home';
      if (v === 'forms' && (!session || !canAccessPage('forms'))) v = 'home';
      if (v === 'inventory' && (!session || !canAccessPage('inventory'))) v = 'home';
      if (v === 'admin' && !isAdmin) v = 'home';
      setViewRaw(v);
  // Choosing "Forms & Documents" again (even while already there) returns
      // to the documents hub instead of leaving a form editor open.
      if (v === 'forms') setFormsEpoch((n) => n + 1);
    },
    [canAccessPage, canWrite, session, hasTs, isAdmin]
  );

  const setSelectedDay = useCallback((d: string) => {
    setViewToday(d === dateISO(Date.now()));
    setSelectedDayState(d);
  }, []);

  const loadRole = useCallback(
    async (): Promise<{ r: AppRole | null; ts: boolean; p: PageKey[] }> => {
    try {
      // Always filter to the signed-in user's own row. RLS lets administrators
      // read every user_roles row, so an unfiltered query would otherwise
      // return somebody else's role first.
      const current = supabase.getSession();
      const uid = current ? userIdFromSession(current) : '';
      if (!uid) return { r: null, ts: false, p: [...ALL_PAGES] };
      const filter = `&user_id=eq.${encodeURIComponent(uid)}`;
      let r: any;
      try {
        r = await supabase.api('GET', `user_roles?select=role,timesheet,pages${filter}`);
      } catch (e: any) {
        if (e.net) throw e;
        try {
          r = await supabase.api('GET', `user_roles?select=role,timesheet${filter}`);
        } catch (e2: any) {
          if (e2.net) throw e2;
          r = await supabase.api('GET', `user_roles?select=role${filter}`);
        }
      }
      const fetchedRole = r && r[0] ? normalizeAppRole(r[0].role) : null;
      const fetchedTs = !!(r && r[0] && r[0].timesheet);
      const fetchedPages = normalizePages(r && r[0] ? r[0].pages : undefined);
      return { r: fetchedRole, ts: fetchedTs, p: fetchedPages };
    } catch {
      return { r: null, ts: false, p: [...ALL_PAGES] };
    }
  }, []);

  const reload = useCallback(async () => {
    try {
      const syncRes = await SyncEngine.syncQueue();
      setQueue(syncRes.remaining);

      const [logRows, settingsRes] = await Promise.all([
        supabase.api<LogRow[]>('GET', 'log?select=*&order=ts.asc'),
        supabase.api<{ value: AppLimits }[]>('GET', 'app_settings?select=value&key=eq.limits').catch(() => null),
      ]);

      // T7: legacy flush of the private timesheet queue on every 10 s cycle.
      if (hasTs) {
        try {
          await syncTimesheetQueue();
        } catch {
          // never let the timesheet queue break the log refresh
        }
      }

      const newRows = logRows || [];
      const newLimits = (settingsRes && settingsRes[0] && settingsRes[0].value) || {};

      setServerRows(newRows);
      setLimits(newLimits);
      setIsOnline(true);

      OfflineStorage.saveCache({
        role,
        pages: pagesRef.current,
        rows: newRows,
        limits: newLimits,
        ts: hasTs,
      });
    } catch (e: any) {
      setIsOnline(false);
    }
  }, [role, hasTs]);

  const stopPoll = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }, []);

  // The poll must always call the latest reload() (it closes over role/hasTs,
  // and the timesheet flush only runs when hasTs is true).
  const reloadRef = useRef(reload);

  // Legacy behaviour: the 10 s poll runs in every "app is visible" state,
  // including the offline/cached boot path (app.js started it in both branches).
  const startPoll = useCallback(() => {
    stopPoll();
    pollIntervalRef.current = setInterval(() => {
      void reloadRef.current();
    }, 10000);
  }, [stopPoll]);

  const discardQueue = useCallback(() => {
    OfflineStorage.saveQueue([]);
    setQueue([]);
  }, []);

  const signOut = useCallback(
    async (msg?: string) => {
      await supabase.signOut();
      setSessionState(null);
      setRole(null);
      applyPages([...ALL_PAGES]);
      setHasTs(false);
      setServerRows([]);
      setLimits({});
      setEditingItem(null);
      setLoginRequired(false);
      setViewRaw('home');
      // A shared device must not hand the next account this user's caches,
      // pending writes (logs, production reports, timesheet, schedule) or
      // unsaved in-memory form drafts.
      OfflineStorage.clearUserData();
      clearAllFormDrafts();
      setQueue([]);
      stopPoll();
      setLoginError(msg || '');
    },
    [applyPages, stopPoll]
  );

  const enterApp = useCallback(
    async (sess: AuthSession) => {
      const uid = userIdFromSession(sess);
      if (await OfflineStorage.reconcileOwner(uid)) {
        setQueue([]);
        setServerRows([]);
        clearAllFormDrafts();
      }
      setSessionState(sess);
      setLoginRequired(false);
      setViewRaw('home');
      const roleInfo = await loadRole();
      if (!roleInfo.r) {
        await signOut(
          roleInfo.r
            ? 'Your account has not been approved yet. Please contact the administrator.'
            : 'Could not verify your access. Check your connection and try again.'
        );
        return;
      }
      setRole(roleInfo.r);
      applyPages(roleInfo.p);
      // Administrators can read/write every timesheet row, so the personal
      // timesheet module is always available to them.
      setHasTs(roleInfo.ts || roleInfo.r === 'admin');
      await reload();
      startPoll();
    },
    [applyPages, loadRole, reload, signOut, startPoll]
  );

  const signIn = useCallback(
    async (email: string, pass: string): Promise<boolean> => {
      setLoginError('');
      try {
        const r = await supabase.authCall('password', { email: email.trim(), password: pass });
        if (!r.ok) {
          setLoginError('Wrong email or password');
          return false;
        }
        const j = await r.json();
        const sess: AuthSession = { access: j.access_token, refresh: j.refresh_token };
        supabase.setSession(sess);
        await enterApp(sess);
        return true;
      } catch {
        setLoginError('No connection. Try again.');
        return false;
      }
    },
    [enterApp]
  );

  const recalc = useCallback(async () => {
    const currentItems = SyncEngine.merge(serverRows, queue);
    for (const e of currentItems) {
      if (e.type !== 'te' && e.type !== 'rp') continue;
      const m = build(e.type, e.f || {}, e.ts, currentItems);
      if (m === e.msg) continue;
      e.msg = m;
      if (e.pending) {
        const q = queue.find(x => x.id === e.id);
        if (q) {
          q.msg = m;
          OfflineStorage.saveQueue(queue);
          setQueue([...queue]);
        }
      } else {
        try {
          await supabase.api('PATCH', `log?id=eq.${encodeURIComponent(e.id)}`, { msg: m });
        } catch (er: any) {
          if (er.net) break;
        }
      }
    }
  }, [serverRows, queue]);

  const addEntry = useCallback(
    async (type: LogType, f: Record<string, any>, ts: number): Promise<'synced' | 'queued'> => {
      const entry: LogRow = {
        id: uuid(),
        ts,
        type,
        f,
        msg: build(type, f, ts, items),
      };

      // Legacy parity (app.js:250): goDay(dateISO(ts)) before writing, so the
      // list switches to the day the entry belongs to.
      setSelectedDay(dateISO(ts));

      try {
        await supabase.api('POST', 'log', entry);
        await reload();
        return 'synced';
      } catch (e: any) {
        if (e.net) {
          const newQueue = [...queue, entry];
          OfflineStorage.saveQueue(newQueue);
          setQueue(newQueue);
          setIsOnline(false);
          return 'queued';
        } else {
          throw e;
        }
      }
    },
    [items, queue, reload, setSelectedDay]
  );

  const updateEntry = useCallback(
    async (id: string, type: LogType, f: Record<string, any>, ts: number) => {
      const msg = build(type, f, ts, items);
      // Legacy app.js:250 runs goDay() for edits too.
      setSelectedDay(dateISO(ts));
      const isPending = queue.some(x => x.id === id);

      if (isPending) {
        const newQueue = queue.map(q => (q.id === id ? { ...q, ts, type, f, msg } : q));
        OfflineStorage.saveQueue(newQueue);
        setQueue(newQueue);
      } else {
        await supabase.api('PATCH', `log?id=eq.${encodeURIComponent(id)}`, { ts, type, f, msg });
        setServerRows(prev => prev.map(e => (e.id === id ? { ...e, ts, type, f, msg } : e)));
      }

      await recalc();
      if (!isPending) await reload();
      setEditingItem(null);
    },
    [items, queue, recalc, reload, setSelectedDay]
  );

  const deleteEntry = useCallback(
    async (id: string) => {
      const isPending = queue.some(x => x.id === id);
      if (isPending) {
        const newQueue = queue.filter(x => x.id !== id);
        OfflineStorage.saveQueue(newQueue);
        setQueue(newQueue);
        return;
      }
      await supabase.api('DELETE', `log?id=eq.${encodeURIComponent(id)}`);
      await reload();
    },
    [queue, reload]
  );

  const saveTankLevel = useCallback(
    async (tank: TankKey, level: number) => {
      const ts = Date.now();
      const f = { t: tank, l: level };
      await addEntry('tl', f, ts);
    },
    [addEntry]
  );

  const saveLimits = useCallback(
    async (newLimits: AppLimits) => {
      await supabase.api(
        'POST',
        'app_settings?on_conflict=key',
        { key: 'limits', value: newLimits },
        true,
        'resolution=merge-duplicates,return=minimal'
      );
      setLimits(newLimits);
      await reload();
    },
    [reload]
  );

  const startEditing = useCallback((item: LogRow) => {
    setEditingItem(item);
  }, []);

  const cancelEditing = useCallback(() => {
    setEditingItem(null);
  }, []);

  // Initialization: check session and cache (runs exactly once — legacy init()).
  // The latest callbacks are read through refs: the boot effect itself must not
  // re-run when they change (re-running it used to strand the skeleton and kill
  // the 10 s poll as soon as the role was set).
  const bootRanRef = useRef(false);
  const aliveRef = useRef(true);
  const enterAppRef = useRef(enterApp);
  const startPollRef = useRef(startPoll);

  useEffect(() => {
    enterAppRef.current = enterApp;
    startPollRef.current = startPoll;
    reloadRef.current = reload;
  });

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    async function init() {
      try {
        const sess = supabase.loadSession();
        if (!sess) return;

        const refreshed = await supabase.refresh();
        if (!aliveRef.current) return;

        if (refreshed === true) {
          await enterAppRef.current(supabase.getSession()!);
          return;
        }

        if (refreshed === null) {
          // Network failure: never drop the stored session. Warm start from cache
          // and resume polling so the app recovers as soon as the network returns;
          // a cold start without cache shows the login screen with a message.
          if (await OfflineStorage.reconcileOwner(userIdFromSession(sess))) {
            setQueue([]);
            clearAllFormDrafts();
          }
          const cached = OfflineStorage.loadCache();
          if (cached && cached.role) {
            const cachedRole = normalizeAppRole(cached.role);
            setRole(cachedRole);
            applyPages(normalizePages(cached.pages));
            setHasTs(!!cached.ts || cachedRole === 'admin');
            setServerRows(cached.rows || []);
            setLimits(cached.limits || {});
            setIsOnline(false);
            startPollRef.current();
            return;
          }
          setLoginRequired(true);
          setLoginError('No connection. Try again when you are online.');
          return;
        }

        // refreshed === false → the refresh token was rejected; the client has
        // already cleared plantlog_sess, so fall back to the login screen.
        setSessionState(null);
        setLoginRequired(false);
      } catch (e) {
        // A boot failure must never leave the skeleton on screen forever.
        console.error('Boot failed', e);
        setIsOnline(false);
      } finally {
        if (aliveRef.current) setIsBooting(false);
      }
    }

    if (!bootRanRef.current) {
      bootRanRef.current = true;
      void init();
    }
  }, []);

  // Online/offline transitions (legacy window "online" handler → load()).
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (supabase.getSession()) void reloadRef.current();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Stop the poll only when the provider unmounts.
  useEffect(() => stopPoll, [stopPoll]);

  // Keep viewToday in sync with date changes
  useEffect(() => {
    const timer = setInterval(() => {
      if (viewToday) {
        setSelectedDayState(dateISO(Date.now()));
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [viewToday]);

  const pendingCount = queue.length;

  const value = useMemo(
    () => ({
      session,
      role,
      isAdmin,
      pages,
      canAccessPage,
      hasTs,
      canWrite,
      userEmail,
      userName,
      userInitials: userInitialsVal,
      items,
      limits,
      currentView,
      formsEpoch,
      selectedDay,
      viewToday,
      isOnline,
      connStatus,
      editingItem,
      isBooting,
      loginError,
      loginRequired,
      pendingCount,
      activeModal,
      activeTankKey,
      confirmState,
      openHistoryModal,
      openExcelModal,
      openLimitsModal,
      openTankModal,
      openConfirmModal,
      closeModal,
      setView,
      setSelectedDay,
      signIn,
      signOut,
      discardQueue,
      addEntry,
      updateEntry,
      deleteEntry,
      startEditing,
      cancelEditing,
      saveTankLevel,
      saveLimits,
      recalc,
      reload,
    }),
    [
      session,
      role,
      isAdmin,
      pages,
      canAccessPage,
      hasTs,
      canWrite,
      userEmail,
      userName,
      userInitialsVal,
      items,
      limits,
      currentView,
      formsEpoch,
      selectedDay,
      viewToday,
      isOnline,
      connStatus,
      editingItem,
      isBooting,
      loginError,
      loginRequired,
      pendingCount,
      activeModal,
      activeTankKey,
      confirmState,
      openHistoryModal,
      openExcelModal,
      openLimitsModal,
      openTankModal,
      openConfirmModal,
      closeModal,
      setView,
      setSelectedDay,
      signIn,
      signOut,
      discardQueue,
      addEntry,
      updateEntry,
      deleteEntry,
      startEditing,
      cancelEditing,
      saveTankLevel,
      saveLimits,
      recalc,
      reload,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = (): AppContextType => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within an AppProvider');
  return ctx;
};
