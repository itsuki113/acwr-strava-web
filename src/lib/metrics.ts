import type {
  AcwrMethod,
  AcwrZone,
  DailyMetrics,
  HeartRateProfile,
  LoadMetric,
  TrainingSession,
} from '../types';
import { calcSessionTrimp, DEFAULT_HR_PROFILE } from './heartRate';

export interface RpeLevelInfo {
  value: number;
  label: string;
  shortLabel: string;
  colorClass: string;
  badgeClass: string;
}

export const RPE_SCALE: RpeLevelInfo[] = [
  { value: 0, label: '0 - 安静', shortLabel: '安静', colorClass: 'bg-slate-200 text-slate-700', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  { value: 1, label: '1 - 非常に楽', shortLabel: '非常に楽', colorClass: 'bg-sky-100 text-sky-800', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  { value: 2, label: '2 - 楽', shortLabel: '楽', colorClass: 'bg-cyan-100 text-cyan-800', badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
  { value: 3, label: '3 - やや楽（中強度）', shortLabel: 'やや楽', colorClass: 'bg-teal-100 text-teal-800', badgeClass: 'bg-teal-50 text-teal-700 border-teal-200' },
  { value: 4, label: '4 - ややきつい', shortLabel: 'ややきつい', colorClass: 'bg-emerald-100 text-emerald-800', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 5, label: '5 - きつい', shortLabel: 'きつい', colorClass: 'bg-lime-100 text-lime-800', badgeClass: 'bg-lime-50 text-lime-700 border-lime-200' },
  { value: 6, label: '6 - かなりきつい', shortLabel: 'かなりきつい', colorClass: 'bg-yellow-100 text-yellow-800', badgeClass: 'bg-yellow-50 text-yellow-700 border-yellow-200' },
  { value: 7, label: '7 - とてもきつい', shortLabel: 'とてもきつい', colorClass: 'bg-amber-100 text-amber-900', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  { value: 8, label: '8 - 非常にきつい', shortLabel: '非常にきつい', colorClass: 'bg-orange-100 text-orange-900', badgeClass: 'bg-orange-50 text-orange-800 border-orange-200' },
  { value: 9, label: '9 - 極めてきつい', shortLabel: '極めてきつい', colorClass: 'bg-rose-100 text-rose-900', badgeClass: 'bg-rose-50 text-rose-800 border-rose-200' },
  { value: 10, label: '10 - 最大努力', shortLabel: '最大努力', colorClass: 'bg-red-600 text-white', badgeClass: 'bg-red-50 text-red-700 border-red-200' },
];

export function getRpeInfo(rpe: number): RpeLevelInfo {
  const clamped = Math.max(0, Math.min(10, Math.round(rpe)));
  return RPE_SCALE[clamped];
}

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function calcSessionSrpe(rpe: number, durationMin: number): number {
  if (!Number.isFinite(rpe) || !Number.isFinite(durationMin)) return 0;
  return round1(Math.max(0, rpe) * Math.max(0, durationMin));
}

export function getTodayDateString(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentTimeString(now: Date = new Date()): string {
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function parseDateToUtcMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(dateStr: string, deltaDays: number): string {
  const ms = parseDateToUtcMs(dateStr) + deltaDays * 86_400_000;
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDays(fromDate: string, toDate: string): number {
  return Math.round((parseDateToUtcMs(toDate) - parseDateToUtcMs(fromDate)) / 86_400_000);
}

export function formatShortDate(dateStr: string): string {
  const [, m, d] = dateStr.split('-');
  return `${Number(m)}/${Number(d)}`;
}

export function formatJapaneseDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  return `${y}年${m}月${d}日 (${weekdays[dt.getUTCDay()]})`;
}

export function getAcwrZone(acwr: number | null): AcwrZone {
  if (acwr === null || !Number.isFinite(acwr)) return 'nodata';
  if (acwr < 0.8) return 'underload';
  if (acwr <= 1.3) return 'optimal';
  if (acwr <= 1.5) return 'caution';
  return 'danger';
}

export interface AcwrZoneMeta {
  zone: AcwrZone;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  textClass: string;
  pointColor: string;
}

export function getAcwrZoneMeta(acwr: number | null): AcwrZoneMeta {
  const zone = getAcwrZone(acwr);
  switch (zone) {
    case 'underload':
      return {
        zone,
        label: '低負荷（アンダーロード）',
        shortLabel: '低負荷',
        description: '直近の負荷が慢性負荷より低めです。回復期・テーパリング期でなければ体力低下に注意。',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
        textClass: 'text-sky-600',
        pointColor: '#0284c7',
      };
    case 'optimal':
      return {
        zone,
        label: '最適ゾーン（スイートスポット）',
        shortLabel: '最適',
        description: '理想的な負荷バランス（0.80〜1.30）です。障害リスクを抑えながら競技力向上を狙えます。',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        textClass: 'text-emerald-600',
        pointColor: '#059669',
      };
    case 'caution':
      return {
        zone,
        label: '注意ゾーン（高負荷警戒）',
        shortLabel: '注意',
        description: '負荷がやや急増しています（1.31〜1.50）。睡眠・栄養・リカバリーを優先して様子を見てください。',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        textClass: 'text-amber-600',
        pointColor: '#d97706',
      };
    case 'danger':
      return {
        zone,
        label: '危険ゾーン（障害リスク高）',
        shortLabel: '危険',
        description: '急性負荷が慢性負荷を大きく超過しています（>1.50）。故障・オーバートレーニングに強く警戒してください。',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        textClass: 'text-rose-600',
        pointColor: '#e11d48',
      };
    default:
      return {
        zone: 'nodata',
        label: 'データ不足',
        shortLabel: '算出不可',
        description: '慢性負荷が0のため算出できません。トレーニング記録（TRIMP表示の場合は心拍数データ）を入力してください。',
        badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
        textClass: 'text-slate-500',
        pointColor: '#64748b',
      };
  }
}

export function getAcwrValue(
  day: DailyMetrics | undefined,
  method: AcwrMethod,
  metric: LoadMetric,
): number | null {
  if (!day) return null;
  if (metric === 'srpe') {
    return method === 'ra' ? day.acwrSrpeRa : day.acwrSrpeEwma;
  }
  if (metric === 'trimp') {
    return method === 'ra' ? day.acwrTrimpRa : day.acwrTrimpEwma;
  }
  return method === 'ra' ? day.acwrDistRa : day.acwrDistEwma;
}

export function getAcuteChronic(
  day: DailyMetrics | undefined,
  method: AcwrMethod,
  metric: LoadMetric,
): { acute: number; chronic: number } {
  if (!day) return { acute: 0, chronic: 0 };
  if (metric === 'srpe') {
    return method === 'ra'
      ? { acute: day.acuteSrpeRa, chronic: day.chronicSrpeRa }
      : { acute: day.acuteSrpeEwma, chronic: day.chronicSrpeEwma };
  }
  if (metric === 'trimp') {
    return method === 'ra'
      ? { acute: day.acuteTrimpRa, chronic: day.chronicTrimpRa }
      : { acute: day.acuteTrimpEwma, chronic: day.chronicTrimpEwma };
  }
  return method === 'ra'
    ? { acute: day.acuteDistRa, chronic: day.chronicDistRa }
    : { acute: day.acuteDistEwma, chronic: day.chronicDistEwma };
}

/**
 * Computes contiguous daily metrics (sRPE, TRIMP, Distance, Duration, 7d/28d RA ACWR, and 7d/28d EWMA ACWR)
 * from the earliest session date through max(latestSessionDate, today, endDate).
 * Missing calendar days are treated as rest days (0 load).
 */
export function computeDailySeries(
  sessions: TrainingSession[],
  endDate?: string,
  todayStr: string = getTodayDateString(),
  hrProfile: HeartRateProfile = DEFAULT_HR_PROFILE,
): DailyMetrics[] {
  if (sessions.length === 0) return [];

  const byDate = new Map<string, TrainingSession[]>();
  let minDate = sessions[0].date;
  let maxSessionDate = sessions[0].date;

  for (const s of sessions) {
    if (s.date < minDate) minDate = s.date;
    if (s.date > maxSessionDate) maxSessionDate = s.date;
    const list = byDate.get(s.date);
    if (list) {
      list.push(s);
    } else {
      byDate.set(s.date, [s]);
    }
  }

  for (const list of byDate.values()) {
    list.sort((a, b) => a.time.localeCompare(b.time));
  }

  let finalEndDate = maxSessionDate > todayStr ? maxSessionDate : todayStr;
  if (endDate && endDate > finalEndDate) {
    finalEndDate = endDate;
  }

  const totalDays = diffDays(minDate, finalEndDate) + 1;
  const dailySrpe: number[] = new Array(totalDays);
  const dailyTrimp: number[] = new Array(totalDays);
  const dailyDist: number[] = new Array(totalDays);
  const dailyDur: number[] = new Array(totalDays);

  const lambdaA = 2 / (7 + 1);
  const lambdaC = 2 / (28 + 1);

  let ewmaSrpeA = 0;
  let ewmaSrpeC = 0;
  let ewmaTrimpA = 0;
  let ewmaTrimpC = 0;
  let ewmaDistA = 0;
  let ewmaDistC = 0;

  const result: DailyMetrics[] = [];

  for (let i = 0; i < totalDays; i++) {
    const date = addDays(minDate, i);
    const daySessions = byDate.get(date) ?? [];

    let totalSrpe = 0;
    let totalTrimp = 0;
    let totalDurationMin = 0;
    let totalDistanceKm = 0;
    let rpeSum = 0;
    let hrWeightedSum = 0;
    let hrDurationSum = 0;

    for (const s of daySessions) {
      totalSrpe += calcSessionSrpe(s.rpe, s.durationMin);
      totalTrimp += calcSessionTrimp(s, hrProfile);
      totalDurationMin += s.durationMin;
      totalDistanceKm += s.distanceKm;
      rpeSum += s.rpe;
      if (s.avgHr && s.avgHr > 0) {
        const weight = s.durationMin > 0 ? s.durationMin : 1;
        hrWeightedSum += s.avgHr * weight;
        hrDurationSum += weight;
      }
    }

    totalSrpe = round1(totalSrpe);
    totalTrimp = round1(totalTrimp);
    totalDurationMin = round1(totalDurationMin);
    totalDistanceKm = round2(totalDistanceKm);

    const avgRpe =
      daySessions.length === 0
        ? null
        : totalDurationMin > 0
          ? round1(totalSrpe / totalDurationMin)
          : round1(rpeSum / daySessions.length);

    const avgHr = hrDurationSum > 0 ? Math.round(hrWeightedSum / hrDurationSum) : null;

    dailySrpe[i] = totalSrpe;
    dailyTrimp[i] = totalTrimp;
    dailyDist[i] = totalDistanceKm;
    dailyDur[i] = totalDurationMin;

    const historyDays = i + 1;
    const isSufficientHistory = historyDays >= 28;

    const start7 = Math.max(0, i - 6);
    const start28 = Math.max(0, i - 27);

    let sum7Srpe = 0;
    let sum7Trimp = 0;
    let sum7Dist = 0;
    let sum7Dur = 0;
    for (let j = start7; j <= i; j++) {
      sum7Srpe += dailySrpe[j];
      sum7Trimp += dailyTrimp[j];
      sum7Dist += dailyDist[j];
      sum7Dur += dailyDur[j];
    }

    let sum28Srpe = 0;
    let sum28Trimp = 0;
    let sum28Dist = 0;
    for (let j = start28; j <= i; j++) {
      sum28Srpe += dailySrpe[j];
      sum28Trimp += dailyTrimp[j];
      sum28Dist += dailyDist[j];
    }

    const acuteWindow = Math.min(historyDays, 7);
    const chronicWindow = Math.min(historyDays, 28);

    const acuteSrpeRa = round1(sum7Srpe / acuteWindow);
    const chronicSrpeRa = round1(sum28Srpe / chronicWindow);
    const acwrSrpeRa = chronicSrpeRa > 0 ? round2(acuteSrpeRa / chronicSrpeRa) : null;

    const acuteTrimpRa = round1(sum7Trimp / acuteWindow);
    const chronicTrimpRa = round1(sum28Trimp / chronicWindow);
    const acwrTrimpRa = chronicTrimpRa > 0 ? round2(acuteTrimpRa / chronicTrimpRa) : null;

    const acuteDistRa = round2(sum7Dist / acuteWindow);
    const chronicDistRa = round2(sum28Dist / chronicWindow);
    const acwrDistRa = chronicDistRa > 0 ? round2(acuteDistRa / chronicDistRa) : null;

    if (i === 0) {
      ewmaSrpeA = totalSrpe;
      ewmaSrpeC = totalSrpe;
      ewmaTrimpA = totalTrimp;
      ewmaTrimpC = totalTrimp;
      ewmaDistA = totalDistanceKm;
      ewmaDistC = totalDistanceKm;
    } else {
      ewmaSrpeA = totalSrpe * lambdaA + (1 - lambdaA) * ewmaSrpeA;
      ewmaSrpeC = totalSrpe * lambdaC + (1 - lambdaC) * ewmaSrpeC;
      ewmaTrimpA = totalTrimp * lambdaA + (1 - lambdaA) * ewmaTrimpA;
      ewmaTrimpC = totalTrimp * lambdaC + (1 - lambdaC) * ewmaTrimpC;
      ewmaDistA = totalDistanceKm * lambdaA + (1 - lambdaA) * ewmaDistA;
      ewmaDistC = totalDistanceKm * lambdaC + (1 - lambdaC) * ewmaDistC;
    }

    const acwrSrpeEwma = ewmaSrpeC > 0 ? round2(ewmaSrpeA / ewmaSrpeC) : null;
    const acwrTrimpEwma = ewmaTrimpC > 0 ? round2(ewmaTrimpA / ewmaTrimpC) : null;
    const acwrDistEwma = ewmaDistC > 0 ? round2(ewmaDistA / ewmaDistC) : null;

    result.push({
      date,
      sessions: daySessions,
      totalSrpe,
      totalTrimp,
      totalDurationMin,
      totalDistanceKm,
      avgRpe,
      avgHr,
      acuteSrpeRa,
      chronicSrpeRa,
      acwrSrpeRa,
      acuteSrpeEwma: round1(ewmaSrpeA),
      chronicSrpeEwma: round1(ewmaSrpeC),
      acwrSrpeEwma,
      acuteTrimpRa,
      chronicTrimpRa,
      acwrTrimpRa,
      acuteTrimpEwma: round1(ewmaTrimpA),
      chronicTrimpEwma: round1(ewmaTrimpC),
      acwrTrimpEwma,
      acuteDistRa,
      chronicDistRa,
      acwrDistRa,
      acuteDistEwma: round2(ewmaDistA),
      chronicDistEwma: round2(ewmaDistC),
      acwrDistEwma,
      sum7dSrpe: round1(sum7Srpe),
      sum7dTrimp: round1(sum7Trimp),
      sum7dDistanceKm: round2(sum7Dist),
      sum7dDurationMin: round1(sum7Dur),
      historyDays,
      isSufficientHistory,
    });
  }

  return result;
}
