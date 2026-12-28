import type { TrainingSession } from '../types';
import { addDays, getTodayDateString } from './metrics';

/**
 * Generates 35 days of realistic distance-runner training sessions ending today,
 * including average HR and HR zone breakdowns so both sRPE and TRIMP ACWR work out of the box.
 */
export function generateSampleSessions(today: string = getTodayDateString()): TrainingSession[] {
  const plan: Array<{
    offset: number;
    time: string;
    rpe: number;
    durationMin: number;
    distanceKm: number;
    avgHr: number;
    maxHr: number;
    memo: string;
  }> = [
    // Week 1 (Base)
    { offset: -34, time: '07:00', rpe: 4, durationMin: 45, distanceKm: 8.5, avgHr: 140, maxHr: 154, memo: 'イージージョグ' },
    { offset: -33, time: '17:30', rpe: 7, durationMin: 55, distanceKm: 11.5, avgHr: 165, maxHr: 180, memo: '閾値ペース走 8km' },
    { offset: -32, time: '07:15', rpe: 3, durationMin: 40, distanceKm: 7.0, avgHr: 132, maxHr: 145, memo: 'リカバリージョグ' },
    { offset: -31, time: '18:00', rpe: 8, durationMin: 50, distanceKm: 10.5, avgHr: 168, maxHr: 187, memo: '1000m×5 インターバル' },
    { offset: -29, time: '07:30', rpe: 4, durationMin: 50, distanceKm: 9.5, avgHr: 142, maxHr: 160, memo: 'ジョグ + 流し5本' },
    { offset: -28, time: '08:00', rpe: 6, durationMin: 85, distanceKm: 17.0, avgHr: 154, maxHr: 169, memo: 'ロングジョグ' },

    // Week 2 (Steady build)
    { offset: -27, time: '07:00', rpe: 3, durationMin: 40, distanceKm: 7.5, avgHr: 134, maxHr: 146, memo: 'リカバリージョグ' },
    { offset: -26, time: '17:45', rpe: 7, durationMin: 60, distanceKm: 12.5, avgHr: 164, maxHr: 182, memo: 'ビルドアップ走 10km' },
    { offset: -25, time: '07:00', rpe: 4, durationMin: 45, distanceKm: 8.5, avgHr: 141, maxHr: 153, memo: '朝ジョグ' },
    { offset: -24, time: '18:00', rpe: 8, durationMin: 55, distanceKm: 11.0, avgHr: 170, maxHr: 188, memo: '400m×12 トラック練習' },
    { offset: -22, time: '07:15', rpe: 4, durationMin: 50, distanceKm: 9.0, avgHr: 140, maxHr: 154, memo: 'イージージョグ' },
    { offset: -21, time: '08:00', rpe: 6, durationMin: 90, distanceKm: 18.0, avgHr: 155, maxHr: 172, memo: 'ロング走 18km' },

    // Week 3 (Slight recovery / consolidation)
    { offset: -20, time: '07:00', rpe: 3, durationMin: 35, distanceKm: 6.5, avgHr: 130, maxHr: 142, memo: '疲労抜きジョグ' },
    { offset: -19, time: '17:30', rpe: 7, durationMin: 55, distanceKm: 11.0, avgHr: 163, maxHr: 181, memo: 'ファルトレク 40分' },
    { offset: -18, time: '07:00', rpe: 4, durationMin: 45, distanceKm: 8.5, avgHr: 139, maxHr: 152, memo: 'ジョグ + コア補強' },
    { offset: -17, time: '18:00', rpe: 8, durationMin: 50, distanceKm: 10.0, avgHr: 169, maxHr: 186, memo: '2000m×3 ペース感覚' },
    { offset: -15, time: '07:30', rpe: 4, durationMin: 45, distanceKm: 8.5, avgHr: 141, maxHr: 158, memo: 'ジョグ + 流し4本' },
    { offset: -14, time: '08:00', rpe: 5, durationMin: 75, distanceKm: 15.0, avgHr: 149, maxHr: 164, memo: '有酸素ロングジョグ' },

    // Week 4 (Peak / progressive)
    { offset: -13, time: '07:00', rpe: 4, durationMin: 45, distanceKm: 8.5, avgHr: 140, maxHr: 153, memo: '朝ジョグ' },
    { offset: -12, time: '06:45', rpe: 3, durationMin: 30, distanceKm: 5.5, avgHr: 131, maxHr: 143, memo: '朝練 軽めジョグ' },
    { offset: -12, time: '17:30', rpe: 8, durationMin: 60, distanceKm: 12.5, avgHr: 171, maxHr: 189, memo: '1000m×6 インターバル' },
    { offset: -11, time: '07:15', rpe: 3, durationMin: 40, distanceKm: 7.5, avgHr: 133, maxHr: 145, memo: 'リカバリージョグ' },
    { offset: -10, time: '18:00', rpe: 7, durationMin: 65, distanceKm: 13.5, avgHr: 164, maxHr: 179, memo: 'ペース走 12km' },
    { offset: -8, time: '07:30', rpe: 4, durationMin: 50, distanceKm: 9.5, avgHr: 141, maxHr: 155, memo: 'イージージョグ' },
    { offset: -7, time: '08:00', rpe: 7, durationMin: 95, distanceKm: 19.5, avgHr: 160, maxHr: 176, memo: '変化走ロング 19.5km' },

    // Week 5 (Current week)
    { offset: -6, time: '07:00', rpe: 3, durationMin: 35, distanceKm: 6.5, avgHr: 131, maxHr: 144, memo: 'リカバリージョグ' },
    { offset: -5, time: '17:30', rpe: 8, durationMin: 60, distanceKm: 12.0, avgHr: 170, maxHr: 187, memo: '1200m×5 トラック' },
    { offset: -4, time: '07:00', rpe: 4, durationMin: 50, distanceKm: 9.5, avgHr: 142, maxHr: 155, memo: 'イージージョグ' },
    { offset: -3, time: '18:00', rpe: 7, durationMin: 65, distanceKm: 13.0, avgHr: 165, maxHr: 181, memo: '閾値走 10km + ダウン' },
    { offset: -2, time: '07:15', rpe: 4, durationMin: 45, distanceKm: 8.5, avgHr: 140, maxHr: 157, memo: 'ジョグ + 流し5本' },
    { offset: -1, time: '08:00', rpe: 6, durationMin: 80, distanceKm: 16.0, avgHr: 154, maxHr: 170, memo: 'ロングジョグ 16km' },
    { offset: 0, time: '07:00', rpe: 4, durationMin: 45, distanceKm: 8.5, avgHr: 141, maxHr: 153, memo: '朝ジョグ・コンディション確認' },
  ];

  const createdAt = new Date().toISOString();
  return plan.map((item, index) => ({
    id: `sample-${index + 1}-${Date.now()}`,
    date: addDays(today, item.offset),
    time: item.time,
    rpe: item.rpe,
    durationMin: item.durationMin,
    distanceKm: item.distanceKm,
    avgHr: item.avgHr,
    maxHr: item.maxHr,
    rpeSource: 'manual',
    source: 'manual',
    memo: item.memo,
    createdAt,
  }));
}
