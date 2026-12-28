export interface HeartRateProfile {
  /** Maximum Heart Rate (bpm) */
  maxHr: number;
  /** Resting Heart Rate (bpm) */
  restingHr: number;
  /** Used for Banister TRIMP exponential coefficients */
  sex: 'male' | 'female';
}

export type HrZoneMinutes = [number, number, number, number, number];

export type SessionSource = 'manual' | 'csv' | 'coros_mcp' | 'strava' | 'strava_demo';
export type RpeSource = 'manual' | 'hr_estimated' | 'strava';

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
  /** Average heart rate (bpm), e.g., from COROS or Strava */
  avgHr?: number;
  /** Max heart rate (bpm) */
  maxHr?: number;
  /** Optional time spent in HR Zones 1-5 (minutes) */
  hrZoneMinutes?: HrZoneMinutes;
  /** How RPE was determined */
  rpeSource?: RpeSource;
  /** True when RPE was provisionally estimated from Strava and awaits 1-tap user confirmation */
  rpeNeedsConfirm?: boolean;
  /** Human-readable basis for provisional RPE estimation */
  rpeEstimateReason?: string;
  /** Origin of this entry */
  source?: SessionSource;
  /** External unique ID (e.g., coros:<id> or strava:<id>) for deduplicated auto-sync */
  externalId?: string;
  /** Strava numeric activity ID */
  stravaId?: number;
  /** Strava sport type (Run, TrailRun, Ride, etc.) */
  sportType?: string;
  /** Strava Relative Effort / Suffer Score */
  sufferScore?: number;
  /** ISO timestamp of creation */
  createdAt: string;
}

export interface StravaAthlete {
  id: number;
  firstname: string;
  lastname: string;
  profile?: string;
}

export interface StravaActivityPayload {
  stravaId: number;
  name: string;
  sportType: string;
  date: string;
  time: string;
  durationMin: number;
  distanceKm: number;
  perceivedExertion: number | null;
  avgHeartRate: number | null;
  maxHeartRate: number | null;
  sufferScore: number | null;
}

export interface StravaStatusResponse {
  configured: boolean;
  connected: boolean;
  athlete: StravaAthlete | null;
  callbackUrl: string;
}

export interface StravaSyncSettings {
  autoSyncEnabled: boolean;
  intervalMinutes: 5 | 15 | 30 | 0;
  lookbackDays: 35 | 60 | 90;
  maxHeartRate: number;
  sportFilter: 'all' | 'run' | 'endurance';
  demoMode: boolean;
  lastSyncedAt: string | null;
}

export interface CorosActivityRecord {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm */
  time?: string;
  name?: string;
  durationMin: number;
  distanceKm: number;
  avgHr?: number;
  maxHr?: number;
  hrZoneMinutes?: HrZoneMinutes;
  rpe?: number;
}

export interface CorosSyncFile {
  syncedAt: string | null;
  source?: string;
  restingHr?: number;
  maxHr?: number;
  thresholdHr?: number;
  sex?: 'male' | 'female';
  activities: CorosActivityRecord[];
}

export type AcwrMethod = 'ra' | 'ewma';
export type LoadMetric = 'srpe' | 'trimp' | 'distance';
export type AcwrZone = 'nodata' | 'underload' | 'optimal' | 'caution' | 'danger';
export type ChartRange = 14 | 30 | 60 | 90 | 'all';
export type AppTab = 'dashboard' | 'input' | 'strava' | 'coros' | 'data';

export interface DailyMetrics {
  date: string;
  sessions: TrainingSession[];
  totalSrpe: number;
  totalTrimp: number;
  totalDurationMin: number;
  totalDistanceKm: number;
  avgRpe: number | null;
  avgHr: number | null;

  // sRPE-based Rolling Average (7d / 28d)
  acuteSrpeRa: number;
  chronicSrpeRa: number;
  acwrSrpeRa: number | null;

  // sRPE-based EWMA (7d / 28d)
  acuteSrpeEwma: number;
  chronicSrpeEwma: number;
  acwrSrpeEwma: number | null;

  // TRIMP-based Rolling Average (7d / 28d)
  acuteTrimpRa: number;
  chronicTrimpRa: number;
  acwrTrimpRa: number | null;

  // TRIMP-based EWMA (7d / 28d)
  acuteTrimpEwma: number;
  chronicTrimpEwma: number;
  acwrTrimpEwma: number | null;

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
  sum7dTrimp: number;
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
