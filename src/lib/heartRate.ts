import type {
  CorosActivityRecord,
  CorosSyncFile,
  HeartRateProfile,
  HrZoneMinutes,
  TrainingSession,
} from '../types';

export const DEFAULT_HR_PROFILE: HeartRateProfile = {
  maxHr: 190,
  restingHr: 55,
  sex: 'male',
};

/** Representative Borg CR-10 anchors for HR Zones 1-5 */
const ZONE_RPE_ANCHORS: [number, number, number, number, number] = [2.5, 4.0, 5.5, 7.5, 9.2];

/** Representative %HRR midpoints for HR Zones 1-5 (used for zone-weighted Banister TRIMP) */
const ZONE_HRR_MIDPOINTS: [number, number, number, number, number] = [0.55, 0.68, 0.78, 0.87, 0.95];

function roundHalf(val: number): number {
  return Math.round(val * 2) / 2;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

/**
 * Computes Heart Rate Reserve fraction (%HRR = (HR - HRrest) / (HRmax - HRrest)), clamped to [0, 1].
 */
export function calcHrr(avgHr: number, profile: HeartRateProfile): number {
  const reserve = Math.max(20, profile.maxHr - profile.restingHr);
  return clamp((avgHr - profile.restingHr) / reserve, 0, 1);
}

/**
 * Estimates Borg CR-10 RPE (0.5 step) from average heart rate using %HRR (Karvonen method).
 */
export function estimateRpeFromAvgHr(avgHr: number, profile: HeartRateProfile): number {
  const hrr = calcHrr(avgHr, profile);
  const breakpoints: Array<[number, number]> = [
    [0.0, 0.5],
    [0.3, 1.0],
    [0.5, 3.0],
    [0.65, 4.5],
    [0.78, 6.5],
    [0.88, 8.0],
    [0.96, 9.5],
    [1.0, 10.0],
  ];

  for (let i = 1; i < breakpoints.length; i++) {
    const [x0, y0] = breakpoints[i - 1];
    const [x1, y1] = breakpoints[i];
    if (hrr <= x1) {
      const ratio = (hrr - x0) / (x1 - x0);
      const raw = y0 + ratio * (y1 - y0);
      return clamp(roundHalf(raw), 0.5, 10);
    }
  }
  return 10;
}

/**
 * Estimates Borg CR-10 RPE (0.5 step) from time spent in HR Zones 1-5.
 * Captures high-intensity interval workouts much more accurately than mean HR alone.
 */
export function estimateRpeFromHrZones(zones: HrZoneMinutes): number | null {
  const total = zones.reduce((sum, m) => sum + (Number.isFinite(m) && m > 0 ? m : 0), 0);
  if (total <= 0) return null;

  let weighted = 0;
  for (let i = 0; i < 5; i++) {
    const mins = Number.isFinite(zones[i]) && zones[i] > 0 ? zones[i] : 0;
    weighted += mins * ZONE_RPE_ANCHORS[i];
  }
  return clamp(roundHalf(weighted / total), 0.5, 10);
}

export interface HrRpeEstimateResult {
  rpe: number;
  method: 'zones' | 'hrr';
  hrrPercent: number | null;
}

/**
 * Estimates RPE from heart rate data. Prefers HR zone durations when available,
 * otherwise uses average heart rate (%HRR).
 */
export function estimateRpeFromHeartRate(
  input: { avgHr?: number; hrZoneMinutes?: HrZoneMinutes },
  profile: HeartRateProfile,
): HrRpeEstimateResult | null {
  const hrrPercent =
    input.avgHr !== undefined && Number.isFinite(input.avgHr) && input.avgHr > 0
      ? Math.round(calcHrr(input.avgHr, profile) * 100)
      : null;

  if (input.hrZoneMinutes) {
    const zoneRpe = estimateRpeFromHrZones(input.hrZoneMinutes);
    if (zoneRpe !== null) {
      return { rpe: zoneRpe, method: 'zones', hrrPercent };
    }
  }

  if (input.avgHr !== undefined && Number.isFinite(input.avgHr) && input.avgHr > 0) {
    return {
      rpe: estimateRpeFromAvgHr(input.avgHr, profile),
      method: 'hrr',
      hrrPercent,
    };
  }

  return null;
}

function banisterFactor(hrr: number, sex: 'male' | 'female'): number {
  return sex === 'female' ? 0.86 * Math.exp(1.67 * hrr) : 0.64 * Math.exp(1.92 * hrr);
}

/**
 * Computes Banister TRIMP from duration (min) and average HR.
 */
export function calcBanisterTrimp(
  durationMin: number,
  avgHr: number,
  profile: HeartRateProfile,
): number {
  if (!Number.isFinite(durationMin) || durationMin <= 0) return 0;
  if (!Number.isFinite(avgHr) || avgHr <= 0) return 0;
  const hrr = calcHrr(avgHr, profile);
  if (hrr <= 0) return 0;
  return round1(durationMin * hrr * banisterFactor(hrr, profile.sex));
}

/**
 * Computes session TRIMP:
 * - If HR Zone minutes (Z1-Z5) are available, sums exponential Banister TRIMP per zone.
 * - Else if avgHr is available, computes standard Banister TRIMP from avgHr.
 * - Else returns 0.
 */
export function calcSessionTrimp(
  session: Pick<TrainingSession, 'durationMin' | 'avgHr' | 'hrZoneMinutes'>,
  profile: HeartRateProfile,
): number {
  if (session.hrZoneMinutes) {
    const zoneTotal = session.hrZoneMinutes.reduce(
      (sum, m) => sum + (Number.isFinite(m) && m > 0 ? m : 0),
      0,
    );
    if (zoneTotal > 0) {
      let trimp = 0;
      for (let i = 0; i < 5; i++) {
        const mins = Number.isFinite(session.hrZoneMinutes[i]) && session.hrZoneMinutes[i] > 0
          ? session.hrZoneMinutes[i]
          : 0;
        const hrr = ZONE_HRR_MIDPOINTS[i];
        trimp += mins * hrr * banisterFactor(hrr, profile.sex);
      }
      return round1(trimp);
    }
  }

  if (session.avgHr !== undefined && session.avgHr > 0) {
    return calcBanisterTrimp(session.durationMin, session.avgHr, profile);
  }

  return 0;
}

/**
 * Converts a COROS activity record into a TrainingSession payload,
 * estimating RPE from HR zones or average HR when RPE is absent.
 */
export function convertCorosActivityToSession(
  activity: CorosActivityRecord,
  profile: HeartRateProfile,
): Omit<TrainingSession, 'id' | 'createdAt'> {
  const hasExplicitRpe =
    activity.rpe !== undefined && Number.isFinite(activity.rpe) && activity.rpe >= 0 && activity.rpe <= 10;

  let rpe = 3;
  let rpeSource: 'manual' | 'hr_estimated' = 'hr_estimated';

  if (hasExplicitRpe) {
    rpe = activity.rpe!;
    rpeSource = 'manual';
  } else {
    const est = estimateRpeFromHeartRate(
      { avgHr: activity.avgHr, hrZoneMinutes: activity.hrZoneMinutes },
      profile,
    );
    if (est) {
      rpe = est.rpe;
      rpeSource = 'hr_estimated';
    }
  }

  return {
    date: activity.date,
    time: activity.time ?? '07:00',
    rpe,
    durationMin: round1(Math.max(0, activity.durationMin)),
    distanceKm: Math.round(Math.max(0, activity.distanceKm) * 100) / 100,
    memo: activity.name ? `[COROS] ${activity.name}` : '[COROS] アクティビティ',
    avgHr: activity.avgHr ? Math.round(activity.avgHr) : undefined,
    maxHr: activity.maxHr ? Math.round(activity.maxHr) : undefined,
    hrZoneMinutes: activity.hrZoneMinutes,
    rpeSource,
    source: 'coros_mcp',
    externalId: `coros:${activity.id}`,
  };
}

/**
 * Recalculates RPE for all sessions whose RPE was estimated from heart rate.
 */
export function recalculateHrEstimatedSessions(
  sessions: TrainingSession[],
  profile: HeartRateProfile,
): TrainingSession[] {
  return sessions.map((s) => {
    if (s.rpeSource !== 'hr_estimated') return s;
    const est = estimateRpeFromHeartRate(
      { avgHr: s.avgHr, hrZoneMinutes: s.hrZoneMinutes },
      profile,
    );
    if (!est) return s;
    return { ...s, rpe: est.rpe };
  });
}

function normalizeDateString(raw: unknown): { date: string; time: string } | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Unix timestamp (seconds or ms)
    const ms = raw > 1e12 ? raw : raw * 1000;
    const dt = new Date(ms);
    if (Number.isNaN(dt.getTime())) return null;
    const date = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const time = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    return { date, time };
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();

  // YYYYMMDD integer-like string (common in COROS payloads, e.g., "20261227")
  const ymd = trimmed.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (ymd) {
    return { date: `${ymd[1]}-${ymd[2]}-${ymd[3]}`, time: '07:00' };
  }

  // ISO or YYYY-MM-DD HH:mm
  const iso = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2}))?/);
  if (iso) {
    const date = `${iso[1]}-${String(Number(iso[2])).padStart(2, '0')}-${String(Number(iso[3])).padStart(2, '0')}`;
    const time =
      iso[4] !== undefined && iso[5] !== undefined
        ? `${String(Number(iso[4])).padStart(2, '0')}:${iso[5]}`
        : '07:00';
    return { date, time };
  }
  return null;
}

function parseHrZonesField(raw: unknown): HrZoneMinutes | undefined {
  if (!raw) return undefined;
  if (Array.isArray(raw) && raw.length >= 5) {
    const nums = raw.slice(0, 5).map((v) => {
      if (typeof v === 'number') return v;
      if (v && typeof v === 'object') {
        const rec = v as Record<string, unknown>;
        const sec = Number(rec.seconds ?? rec.durationSec ?? rec.timeSec ?? rec.time ?? NaN);
        if (Number.isFinite(sec)) return round1(sec / 60);
        const min = Number(rec.minutes ?? rec.durationMin ?? NaN);
        if (Number.isFinite(min)) return round1(min);
      }
      return 0;
    });
    // If values look like seconds (total > 360 and largest > 180), convert to minutes
    const sum = nums.reduce((a, b) => a + b, 0);
    const normalized = sum > 600 ? nums.map((n) => round1(n / 60)) : nums.map((n) => round1(n));
    if (normalized.some((n) => n > 0)) {
      return normalized as HrZoneMinutes;
    }
  }
  return undefined;
}

/**
 * Flexibly parses COROS sync payloads or raw COROS MCP JSON responses into CorosSyncFile.
 */
export function parseFlexibleCorosJson(rawText: string): CorosSyncFile {
  const parsed = JSON.parse(rawText);

  let rawList: unknown[] = [];
  let syncedAt: string | null = null;
  let restingHr: number | undefined;
  let maxHr: number | undefined;
  let thresholdHr: number | undefined;
  let sex: 'male' | 'female' | undefined;
  let source = 'coros_mcp';

  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    syncedAt = typeof obj.syncedAt === 'string' ? obj.syncedAt : new Date().toISOString();
    source = typeof obj.source === 'string' ? obj.source : 'coros_mcp';
    if (typeof obj.restingHr === 'number' && obj.restingHr > 25 && obj.restingHr < 120) {
      restingHr = obj.restingHr;
    }
    if (typeof obj.maxHr === 'number' && obj.maxHr >= 120 && obj.maxHr <= 230) {
      maxHr = obj.maxHr;
    }
    if (typeof obj.thresholdHr === 'number' && obj.thresholdHr >= 120 && obj.thresholdHr <= 215) {
      thresholdHr = obj.thresholdHr;
    }
    if (obj.sex === 'male' || obj.sex === 'female') {
      sex = obj.sex;
    }
    const candidates = [
      obj.activities,
      obj.workouts,
      obj.records,
      obj.dataList,
      obj.data,
      obj.items,
    ];
    for (const c of candidates) {
      if (Array.isArray(c)) {
        rawList = c;
        break;
      }
      if (c && typeof c === 'object' && Array.isArray((c as Record<string, unknown>).dataList)) {
        rawList = (c as Record<string, unknown>).dataList as unknown[];
        break;
      }
    }
  }

  const activities: CorosActivityRecord[] = [];
  rawList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const r = item as Record<string, unknown>;

    const dt = normalizeDateString(
      r.date ?? r.startTime ?? r.start_time ?? r.startDate ?? r.timestamp ?? r.labelDate,
    );
    if (!dt) return;

    const time =
      typeof r.time === 'string' && /^\d{1,2}:\d{2}/.test(r.time)
        ? r.time.slice(0, 5)
        : dt.time;

    // Duration: support durationMin, minutes, or seconds (totalTime / duration / movingTime)
    let durationMin = Number(r.durationMin ?? r.minutes ?? NaN);
    if (!Number.isFinite(durationMin)) {
      const sec = Number(
        r.durationSec ?? r.totalTime ?? r.workoutTime ?? r.movingTime ?? r.duration ?? NaN,
      );
      if (Number.isFinite(sec)) {
        // Heuristic: if field name was generic "duration" and value > 300, treat as seconds
        durationMin =
          r.durationSec !== undefined ||
          r.totalTime !== undefined ||
          r.workoutTime !== undefined ||
          r.movingTime !== undefined ||
          sec > 300
            ? round1(sec / 60)
            : round1(sec);
      }
    }
    if (!Number.isFinite(durationMin) || durationMin <= 0) return;

    // Distance: support distanceKm or meters (distance > 150 heuristic for meters)
    let distanceKm = Number(r.distanceKm ?? NaN);
    if (!Number.isFinite(distanceKm)) {
      const rawDist = Number(r.distance ?? r.totalDistance ?? 0);
      if (Number.isFinite(rawDist)) {
        distanceKm =
          r.totalDistance !== undefined || rawDist > 150
            ? Math.round((rawDist / 1000) * 100) / 100
            : Math.round(rawDist * 100) / 100;
      } else {
        distanceKm = 0;
      }
    }

    const avgHrRaw = Number(
      r.avgHr ?? r.avgHeartRate ?? r.averageHeartRate ?? r.average_heartrate ?? r.avg_hr ?? NaN,
    );
    const maxHrRaw = Number(
      r.maxHr ?? r.maxHeartRate ?? r.max_heartrate ?? r.max_hr ?? NaN,
    );

    const id = String(
      r.id ?? r.labelId ?? r.activityId ?? r.workoutId ?? `${dt.date}-${time}-${idx}`,
    );

    const name =
      typeof r.name === 'string'
        ? r.name
        : typeof r.title === 'string'
          ? r.title
          : typeof r.sportName === 'string'
            ? r.sportName
            : typeof r.sportType === 'string'
              ? r.sportType
              : undefined;

    const hrZoneMinutes = parseHrZonesField(
      r.hrZoneMinutes ?? r.hrZones ?? r.heartRateZones ?? r.zones,
    );

    activities.push({
      id,
      date: dt.date,
      time,
      name,
      durationMin,
      distanceKm,
      avgHr: Number.isFinite(avgHrRaw) && avgHrRaw > 25 ? Math.round(avgHrRaw) : undefined,
      maxHr: Number.isFinite(maxHrRaw) && maxHrRaw > 30 ? Math.round(maxHrRaw) : undefined,
      hrZoneMinutes,
      rpe: typeof r.rpe === 'number' ? r.rpe : undefined,
    });
  });

  return { syncedAt, source, restingHr, maxHr, thresholdHr, sex, activities };
}
