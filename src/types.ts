export interface TrainingSession {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm */
  time: string;
  /** Borg CR-10 (0 - 10, 0.5 increments supported) */
  rpe: number;
  /** Duration in minutes */
  durationMin: number;
  /** Distance in kilometers */
  distanceKm: number;
  /** Optional workout note */
  memo?: string;
  /** ISO timestamp of creation */
  createdAt: string;
}

export type AcwrMethod = 'ra' | 'ewma';
export type LoadMetric = 'srpe' | 'distance';
export type AcwrZone = 'nodata' | 'underload' | 'optimal' | 'caution' | 'danger';
export type ChartRange = 14 | 30 | 60 | 90 | 'all';
export type AppTab = 'dashboard' | 'input' | 'data';

export interface DailyMetrics {
  date: string;
  sessions: TrainingSession[];
  totalSrpe: number;
  totalDurationMin: number;
  totalDistanceKm: number;
  avgRpe: number | null;

  // sRPE-based Rolling Average (7d / 28d)
  acuteSrpeRa: number;
  chronicSrpeRa: number;
  acwrSrpeRa: number | null;

  // sRPE-based EWMA (7d / 28d)
  acuteSrpeEwma: number;
  chronicSrpeEwma: number;
  acwrSrpeEwma: number | null;

  // Distance-based Rolling Average (7d / 28d)
  acuteDistRa: number;
  chronicDistRa: number;
  acwrDistRa: number | null;

  // Distance-based EWMA (7d / 28d)
  acuteDistEwma: number;
  chronicDistEwma: number;
  acwrDistEwma: number | null;

  // 7-day rolling totals
  sum7dSrpe: number;
  sum7dDistanceKm: number;
  sum7dDurationMin: number;

  /** Number of calendar days elapsed since earliest recorded session (inclusive) */
  historyDays: number;
  /** True once at least 28 days of history exist */
  isSufficientHistory: boolean;
}

export interface ParsedImportRow {
  rowNumber: number;
  raw: string;
  session: Omit<TrainingSession, 'id' | 'createdAt'> | null;
  error?: string;
  isDuplicate?: boolean;
}
