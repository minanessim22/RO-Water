export type LogType = 'ts' | 'te' | 'rs' | 'rp' | 'pt' | 'ft' | 'rt' | 'ls' | 'tl' | 'nt';

export type TankKey = 'ft' | 'ro' | 'pt' | 'fp';

export interface LogRow {
  id: string;
  ts: number;
  type: LogType;
  f: Record<string, any>;
  msg: string;
  created_by?: string;
  edited_by?: string;
  pending?: boolean;
}

export interface TankLevelInfo {
  l: number;
  since: number;
}

export type TankLevelsResult = Record<TankKey, TankLevelInfo | null>;

export interface LimitRange {
  min: number | null;
  max: number | null;
}

export type AppLimits = Record<string, LimitRange>;

export interface TimesheetRow {
  user_id: string;
  day: string; // YYYY-MM-DD
  check_in: string | null;
  check_out: string | null;
  sched_from: string | null;
  sched_to: string | null;
  bonus: number | null;
  bonus_note: string | null;
  note: string | null;
  pending?: boolean;
}

export interface TimesheetCalcResult {
  w: number | null; // worked minutes
  s: number | null; // scheduled minutes
  diff: number | null; // extra or short
  late: number | null; // minutes late arriving (>0 late, <0 early)
  early: number | null; // minutes left early (>0 left early, <0 stayed late)
}
