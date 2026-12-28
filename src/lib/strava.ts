import type {
  HeartRateProfile,
  RpeSource,
  SessionSource,
  StravaActivityPayload,
  StravaStatusResponse,
  StravaSyncSettings,
  TrainingSession,
} from '../types';
import { DEFAULT_HR_PROFILE, estimateRpeFromHeartRate } from './heartRate';
import { addDays, getTodayDateString } from './metrics';
import { generateId } from './storage';

export const DEFAULT_STRAVA_SETTINGS: StravaSyncSettings = {
  autoSyncEnabled: true,
  intervalMinutes: 15,
  lookbackDays: 35,
  maxHeartRate: 190,
  sportFilter: 'all',
  demoMode: false,
  lastSyncedAt: null,
};

const RUN_SPORTS = new Set(['run', 'trailrun', 'virtualrun', 'trackrun']);
const ENDURANCE_SPORTS = new Set([
  'run',
  'trailrun',
  'virtualrun',
  'trackrun',
  'ride',
  'virtualride',
  'gravelride',
  'mountainbikeride',
  'swim',
  'walk',
  'hike',
  'rowing',
  'elliptical',
  'nordicski',
]);

export function matchesSportFilter(
  sportType: string,
  filter: StravaSyncSettings['sportFilter'],
): boolean {
  if (filter === 'all') return true;
  const key = sportType.toLowerCase().replace(/\s+/g, '');
  if (filter === 'run') return RUN_SPORTS.has(key);
  return ENDURANCE_SPORTS.has(key);
}

export function formatSportTypeJa(sportType?: string): string {
  if (!sportType) return 'トレーニング';
  const map: Record<string, string> = {
    Run: 'ラン',
    TrailRun: 'トレイルラン',
    VirtualRun: 'トレッドミル',
    Ride: 'バイク',
    VirtualRide: 'インドアバイク',
    Swim: 'スイム',
    Walk: 'ウォーク',
    Hike: 'ハイク',
    WeightTraining: 'ウエイト',
    Workout: 'ワークアウト',
    Yoga: 'ヨガ',
  };
  return map[sportType] ?? sportType;
}

/**
 * Determines RPE for a Strava activity:
 * 1. If Strava's own perceived_exertion (1-10) is set, use it directly.
 * 2. Else estimate provisionally from average heart rate using %HRR (Karvonen) via HeartRateProfile.
 * 3. Else estimate from Strava Relative Effort (suffer_score / hour).
 * 4. Else estimate from sport type, running pace, or duration.
 */
export function estimateRpeFromActivity(
  activity: StravaActivityPayload,
  profileOrMaxHr: HeartRateProfile | number = DEFAULT_HR_PROFILE,
): {
  rpe: number;
  rpeSource: RpeSource;
  rpeNeedsConfirm: boolean;
  rpeEstimateReason?: string;
} {
  if (
    activity.perceivedExertion !== null &&
    Number.isFinite(activity.perceivedExertion) &&
    activity.perceivedExertion >= 1 &&
    activity.perceivedExertion <= 10
  ) {
    return {
      rpe: Math.round(activity.perceivedExertion * 2) / 2,
      rpeSource: 'strava',
      rpeNeedsConfirm: false,
    };
  }

  const profile: HeartRateProfile =
    typeof profileOrMaxHr === 'number'
      ? { ...DEFAULT_HR_PROFILE, maxHr: Math.max(140, profileOrMaxHr) }
      : profileOrMaxHr;

  // Heart rate based provisional estimation using %HRR (consistent with TRIMP engine)
  if (activity.avgHeartRate !== null && activity.avgHeartRate > 50) {
    const effectiveProfile: HeartRateProfile = {
      ...profile,
      maxHr: Math.max(profile.maxHr, activity.maxHeartRate ?? 0),
    };
    const est = estimateRpeFromHeartRate({ avgHr: activity.avgHeartRate }, effectiveProfile);
    if (est) {
      return {
        rpe: est.rpe,
        rpeSource: 'hr_estimated',
        rpeNeedsConfirm: true,
        rpeEstimateReason: `平均心拍 ${activity.avgHeartRate}bpm（%HRR ${est.hrrPercent ?? 0}%）から仮推定`,
      };
    }
  }

  // Relative Effort (suffer_score) based provisional estimation
  if (activity.sufferScore !== null && activity.sufferScore > 0 && activity.durationMin > 0) {
    const perHour = activity.sufferScore / (activity.durationMin / 60);
    let rpe = 5;
    if (perHour < 25) rpe = 3;
    else if (perHour < 45) rpe = 4;
    else if (perHour < 70) rpe = 5;
    else if (perHour < 95) rpe = 6;
    else if (perHour < 130) rpe = 7;
    else rpe = 8;

    return {
      rpe,
      rpeSource: 'hr_estimated',
      rpeNeedsConfirm: true,
      rpeEstimateReason: `Strava Relative Effort (${activity.sufferScore}) から仮推定`,
    };
  }

  // Fallback by sport type & running pace
  const sportKey = activity.sportType.toLowerCase();
  if (RUN_SPORTS.has(sportKey) && activity.distanceKm > 0.5 && activity.durationMin > 0) {
    const paceMinPerKm = activity.durationMin / activity.distanceKm;
    let rpe = 4;
    if (paceMinPerKm < 3.9) rpe = 8;
    else if (paceMinPerKm < 4.4) rpe = 7;
    else if (paceMinPerKm < 4.9) rpe = 6;
    else if (paceMinPerKm < 5.5) rpe = 5;
    else if (paceMinPerKm < 6.3) rpe = 4;
    else rpe = 3;

    const mins = Math.floor(paceMinPerKm);
    const secs = String(Math.round((paceMinPerKm - mins) * 60)).padStart(2, '0');
    return {
      rpe,
      rpeSource: 'hr_estimated',
      rpeNeedsConfirm: true,
      rpeEstimateReason: `平均ペース ${mins}:${secs}/km から仮推定`,
    };
  }

  if (sportKey.includes('walk') || sportKey.includes('yoga')) {
    return {
      rpe: 2,
      rpeSource: 'hr_estimated',
      rpeNeedsConfirm: true,
      rpeEstimateReason: `${formatSportTypeJa(activity.sportType)}（低強度種目）から仮推定`,
    };
  }

  return {
    rpe: 5,
    rpeSource: 'hr_estimated',
    rpeNeedsConfirm: true,
    rpeEstimateReason: `${formatSportTypeJa(activity.sportType)}・${activity.durationMin}分から仮推定`,
  };
}

export interface MergeStravaResult {
  sessions: TrainingSession[];
  addedCount: number;
  updatedCount: number;
  pendingEstimateCount: number;
}

/**
 * Merges incoming Strava activities into existing sessions without creating duplicates,
 * without resurrecting user-deleted Strava activities, and without overwriting user-confirmed RPE.
 */
export function mergeStravaActivities(
  existingSessions: TrainingSession[],
  incoming: StravaActivityPayload[],
  dismissedStravaIds: number[],
  settings: StravaSyncSettings,
  source: Extract<SessionSource, 'strava' | 'strava_demo'> = 'strava',
  hrProfile: HeartRateProfile = DEFAULT_HR_PROFILE,
): MergeStravaResult {
  const dismissed = new Set(dismissedStravaIds);
  const byStravaId = new Map<number, number>();
  const next = [...existingSessions];

  next.forEach((s, idx) => {
    if (typeof s.stravaId === 'number') {
      byStravaId.set(s.stravaId, idx);
    }
  });

  const effectiveProfile: HeartRateProfile = {
    ...hrProfile,
    maxHr: settings.maxHeartRate || hrProfile.maxHr,
  };

  let addedCount = 0;
  let updatedCount = 0;

  for (const act of incoming) {
    if (dismissed.has(act.stravaId)) continue;
    if (!matchesSportFilter(act.sportType, settings.sportFilter)) continue;

    const rpeInfo = estimateRpeFromActivity(act, effectiveProfile);
    const existingIdx = byStravaId.get(act.stravaId);

    if (existingIdx !== undefined) {
      const current = next[existingIdx];
      // Never overwrite user-confirmed RPE!
      const keepUserRpe = current.rpeSource === 'manual' && !current.rpeNeedsConfirm;
      const updated: TrainingSession = {
        ...current,
        date: act.date,
        time: act.time,
        durationMin: act.durationMin,
        distanceKm: act.distanceKm,
        sportType: act.sportType,
        avgHr: act.avgHeartRate ?? current.avgHr,
        maxHr: act.maxHeartRate ?? current.maxHr,
        sufferScore: act.sufferScore ?? current.sufferScore,
        memo: current.memo || act.name,
        rpe: keepUserRpe ? current.rpe : rpeInfo.rpe,
        rpeSource: keepUserRpe ? 'manual' : rpeInfo.rpeSource,
        rpeNeedsConfirm: keepUserRpe ? false : rpeInfo.rpeNeedsConfirm,
        rpeEstimateReason: keepUserRpe ? undefined : rpeInfo.rpeEstimateReason,
      };
      const changed =
        updated.durationMin !== current.durationMin ||
        updated.distanceKm !== current.distanceKm ||
        updated.rpe !== current.rpe ||
        updated.avgHr !== current.avgHr;
      if (changed) {
        next[existingIdx] = updated;
        updatedCount++;
      }
    } else {
      const created: TrainingSession = {
        id: generateId(),
        date: act.date,
        time: act.time,
        rpe: rpeInfo.rpe,
        durationMin: act.durationMin,
        distanceKm: act.distanceKm,
        memo: act.name,
        createdAt: new Date().toISOString(),
        source,
        externalId: `strava:${act.stravaId}`,
        stravaId: act.stravaId,
        sportType: act.sportType,
        avgHr: act.avgHeartRate ?? undefined,
        maxHr: act.maxHeartRate ?? undefined,
        sufferScore: act.sufferScore ?? undefined,
        rpeSource: rpeInfo.rpeSource,
        rpeNeedsConfirm: rpeInfo.rpeNeedsConfirm,
        rpeEstimateReason: rpeInfo.rpeEstimateReason,
      };
      next.push(created);
      byStravaId.set(act.stravaId, next.length - 1);
      addedCount++;
    }
  }

  const pendingEstimateCount = next.filter((s) => s.rpeNeedsConfirm).length;

  return {
    sessions: next,
    addedCount,
    updatedCount,
    pendingEstimateCount,
  };
}

export async function fetchStravaStatus(): Promise<StravaStatusResponse> {
  const resp = await fetch('/api/strava/status', { credentials: 'include' });
  const ct = resp.headers.get('content-type') || '';
  if (!resp.ok || !ct.includes('json')) {
    return {
      configured: false,
      connected: false,
      athlete: null,
      callbackUrl: `${window.location.origin}/api/strava/callback`,
    };
  }
  return (await resp.json()) as StravaStatusResponse;
}

export async function fetchStravaActivities(days: number): Promise<{
  activities: StravaActivityPayload[];
  syncedAt: string;
}> {
  const resp = await fetch(`/api/strava/activities?days=${encodeURIComponent(days)}`, {
    credentials: 'include',
  });
  const body = (await resp.json().catch(() => ({}))) as {
    activities?: StravaActivityPayload[];
    syncedAt?: string;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(body.error || `Strava同期エラー (HTTP ${resp.status})`);
  }
  return {
    activities: body.activities ?? [],
    syncedAt: body.syncedAt ?? new Date().toISOString(),
  };
}

export async function disconnectStravaApi(): Promise<void> {
  await fetch('/api/strava/disconnect', {
    method: 'POST',
    credentials: 'include',
  }).catch(() => {});
}

/**
 * Generates 35 days of realistic Strava-like activities for testing auto-sync & HR-based RPE estimation
 * before obtaining real Strava API credentials.
 */
export function generateDemoStravaActivities(
  today: string = getTodayDateString(),
): StravaActivityPayload[] {
  const specs: Array<{
    id: number;
    offset: number;
    time: string;
    name: string;
    sportType: string;
    durationMin: number;
    distanceKm: number;
    perceivedExertion: number | null;
    avgHeartRate: number | null;
    maxHeartRate: number | null;
    sufferScore: number | null;
  }> = [
    { id: 900101, offset: -34, time: '06:50', name: 'Morning Easy Run', sportType: 'Run', durationMin: 46, distanceKm: 8.4, perceivedExertion: 4, avgHeartRate: 138, maxHeartRate: 152, sufferScore: 34 },
    { id: 900102, offset: -33, time: '17:40', name: 'Threshold Tempo 8km', sportType: 'Run', durationMin: 52, distanceKm: 11.2, perceivedExertion: 7, avgHeartRate: 168, maxHeartRate: 181, sufferScore: 86 },
    { id: 900103, offset: -32, time: '07:10', name: 'Recovery Jog', sportType: 'Run', durationMin: 38, distanceKm: 6.8, perceivedExertion: 3, avgHeartRate: 129, maxHeartRate: 141, sufferScore: 22 },
    { id: 900104, offset: -30, time: '18:05', name: 'Track 1000m × 5', sportType: 'Run', durationMin: 55, distanceKm: 10.6, perceivedExertion: 8, avgHeartRate: 173, maxHeartRate: 189, sufferScore: 102 },
    { id: 900105, offset: -29, time: '07:15', name: 'Easy Jog + Strides', sportType: 'Run', durationMin: 48, distanceKm: 9.1, perceivedExertion: 4, avgHeartRate: 140, maxHeartRate: 164, sufferScore: 39 },
    { id: 900106, offset: -28, time: '08:00', name: 'Sunday Long Run', sportType: 'Run', durationMin: 88, distanceKm: 17.4, perceivedExertion: 6, avgHeartRate: 155, maxHeartRate: 171, sufferScore: 95 },

    { id: 900107, offset: -26, time: '07:00', name: 'Recovery Run', sportType: 'Run', durationMin: 40, distanceKm: 7.4, perceivedExertion: 3, avgHeartRate: 131, maxHeartRate: 143, sufferScore: 25 },
    { id: 900108, offset: -25, time: '17:50', name: 'Progression Run 10km', sportType: 'Run', durationMin: 58, distanceKm: 12.1, perceivedExertion: 7, avgHeartRate: 166, maxHeartRate: 182, sufferScore: 89 },
    { id: 900109, offset: -24, time: '07:05', name: 'Morning Aerobic Run', sportType: 'Run', durationMin: 45, distanceKm: 8.6, perceivedExertion: 4, avgHeartRate: 139, maxHeartRate: 151, sufferScore: 36 },
    { id: 900110, offset: -22, time: '18:10', name: 'Track 400m × 12', sportType: 'Run', durationMin: 54, distanceKm: 10.8, perceivedExertion: 8, avgHeartRate: 171, maxHeartRate: 188, sufferScore: 98 },
    { id: 900111, offset: -21, time: '08:00', name: 'Long Aerobic Run', sportType: 'Run', durationMin: 92, distanceKm: 18.2, perceivedExertion: 6, avgHeartRate: 157, maxHeartRate: 172, sufferScore: 104 },

    { id: 900112, offset: -19, time: '07:00', name: 'Easy Shakeout', sportType: 'Run', durationMin: 36, distanceKm: 6.7, perceivedExertion: 3, avgHeartRate: 128, maxHeartRate: 139, sufferScore: 21 },
    { id: 900113, offset: -18, time: '17:35', name: 'Fartlek 40min', sportType: 'Run', durationMin: 55, distanceKm: 11.4, perceivedExertion: 7, avgHeartRate: 165, maxHeartRate: 183, sufferScore: 84 },
    { id: 900114, offset: -17, time: '07:20', name: 'Core & Strength', sportType: 'WeightTraining', durationMin: 40, distanceKm: 0, perceivedExertion: 5, avgHeartRate: 118, maxHeartRate: 138, sufferScore: 28 },
    { id: 900115, offset: -15, time: '18:00', name: '2000m × 3 Cruise Intervals', sportType: 'Run', durationMin: 52, distanceKm: 10.5, perceivedExertion: 8, avgHeartRate: 172, maxHeartRate: 186, sufferScore: 96 },
    { id: 900116, offset: -14, time: '08:15', name: 'Trail Long Run', sportType: 'TrailRun', durationMin: 82, distanceKm: 14.8, perceivedExertion: 6, avgHeartRate: 154, maxHeartRate: 175, sufferScore: 92 },

    { id: 900117, offset: -12, time: '06:50', name: 'AM Easy Jog', sportType: 'Run', durationMin: 32, distanceKm: 6.0, perceivedExertion: 3, avgHeartRate: 130, maxHeartRate: 141, sufferScore: 19 },
    { id: 900118, offset: -12, time: '17:45', name: 'PM 1000m × 6 Track', sportType: 'Run', durationMin: 60, distanceKm: 12.4, perceivedExertion: 8, avgHeartRate: 174, maxHeartRate: 190, sufferScore: 112 },
    { id: 900119, offset: -10, time: '07:15', name: 'Recovery Jog', sportType: 'Run', durationMin: 42, distanceKm: 7.8, perceivedExertion: 3, avgHeartRate: 132, maxHeartRate: 144, sufferScore: 26 },
    { id: 900120, offset: -9, time: '18:00', name: 'Tempo Run 12km', sportType: 'Run', durationMin: 64, distanceKm: 13.6, perceivedExertion: 7, avgHeartRate: 167, maxHeartRate: 181, sufferScore: 97 },
    { id: 900121, offset: -7, time: '08:00', name: 'Weekend Long Run 19km', sportType: 'Run', durationMin: 95, distanceKm: 19.2, perceivedExertion: 7, avgHeartRate: 160, maxHeartRate: 176, sufferScore: 118 },

    // Recent week — some without perceivedExertion so HR-based provisional estimation + 1-tap confirm is showcased!
    { id: 900122, offset: -5, time: '17:40', name: '1200m × 5 Intervals', sportType: 'Run', durationMin: 58, distanceKm: 11.8, perceivedExertion: 8, avgHeartRate: 173, maxHeartRate: 188, sufferScore: 106 },
    { id: 900123, offset: -4, time: '07:05', name: 'Morning Aerobic Jog', sportType: 'Run', durationMin: 48, distanceKm: 9.2, perceivedExertion: null, avgHeartRate: 141, maxHeartRate: 154, sufferScore: 38 },
    { id: 900124, offset: -2, time: '18:00', name: 'Threshold Run 10km', sportType: 'Run', durationMin: 62, distanceKm: 13.0, perceivedExertion: null, avgHeartRate: 166, maxHeartRate: 180, sufferScore: 91 },
    { id: 900125, offset: -1, time: '08:00', name: 'Steady Long Jog 16km', sportType: 'Run', durationMin: 78, distanceKm: 16.0, perceivedExertion: null, avgHeartRate: 154, maxHeartRate: 168, sufferScore: 84 },
    { id: 900126, offset: 0, time: '07:00', name: 'Morning Shakeout Run', sportType: 'Run', durationMin: 42, distanceKm: 8.2, perceivedExertion: null, avgHeartRate: 136, maxHeartRate: 149, sufferScore: 31 },
  ];

  return specs.map((s) => ({
    stravaId: s.id,
    name: s.name,
    sportType: s.sportType,
    date: addDays(today, s.offset),
    time: s.time,
    durationMin: s.durationMin,
    distanceKm: s.distanceKm,
    perceivedExertion: s.perceivedExertion,
    avgHeartRate: s.avgHeartRate,
    maxHeartRate: s.maxHeartRate,
    sufferScore: s.sufferScore,
  }));
}

export function createSimulatedNewActivity(
  today: string,
  seq: number,
): StravaActivityPayload {
  const templates = [
    { name: 'Evening Tempo 6km (自動同期)', sportType: 'Run', durationMin: 36, distanceKm: 7.8, avgHeartRate: 165, maxHeartRate: 179, sufferScore: 62 },
    { name: 'Afternoon Easy Jog (自動同期)', sportType: 'Run', durationMin: 40, distanceKm: 7.5, avgHeartRate: 139, maxHeartRate: 151, sufferScore: 31 },
    { name: 'Track 400m × 8 (自動同期)', sportType: 'Run', durationMin: 48, distanceKm: 9.4, avgHeartRate: 174, maxHeartRate: 189, sufferScore: 94 },
  ];
  const tpl = templates[seq % templates.length];
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return {
    stravaId: 950000 + (Date.now() % 100000) + seq,
    name: tpl.name,
    sportType: tpl.sportType,
    date: today,
    time: `${hh}:${mm}`,
    durationMin: tpl.durationMin,
    distanceKm: tpl.distanceKm,
    perceivedExertion: null,
    avgHeartRate: tpl.avgHeartRate,
    maxHeartRate: tpl.maxHeartRate,
    sufferScore: tpl.sufferScore,
  };
}
