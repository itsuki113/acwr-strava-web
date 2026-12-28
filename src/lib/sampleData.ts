import type { TrainingSession } from '../types';
import { addDays, getTodayDateString } from './metrics';

export function generateSampleSessions(today: string = getTodayDateString()): TrainingSession[] {
  const plan: Array<{
    offset: number;
    time: string;
    rpe: number;
    durationMin: number;
    distanceKm: number;
    memo: string;
  }> = [
    { offset: -34, time: '07:00', rpe: 4, durationMin: 45, distanceKm: 8.5, memo: 'イージージョグ' },
    { offset: -33, time: '17:30', rpe: 7, durationMin: 55, distanceKm: 11.5, memo: '閾値ペース走 8km' },
    { offset: -32, time: '07:15', rpe: 3, durationMin: 40, distanceKm: 7.0, memo: 'リカバリージョグ' },
    { offset: -31, time: '18:00', rpe: 8, durationMin: 50, distanceKm: 10.5, memo: '1000m×5 インターバル' },
    { offset: -29, time: '07:30', rpe: 4, durationMin: 50, distanceKm: 9.5, memo: 'ジョグ + 流し5本' },
    { offset: -28, time: '08:00', rpe: 6, durationMin: 85, distanceKm: 17.0, memo: 'ロングジョグ' },

    { offset: -27, time: '07:00', rpe: 3, durationMin: 40, distanceKm: 7.5, memo: 'リカバリージョグ' },
    { offset: -26, time: '17:45', rpe: 7, durationMin: 60, distanceKm: 12.5, memo: 'ビルドアップ走 10km' },
    { offset: -25, time: '07:00', rpe: 4, durationMin: 45, distanceKm: 8.5, memo: '朝ジョグ' },
    { offset: -24, time: '18:00', rpe: 8, durationMin: 55, distanceKm: 11.0, memo: '400m×12 トラック練習' },
    { offset: -22, time: '07:15', rpe: 4, durationMin: 50, distanceKm: 9.0, memo: 'イージージョグ' },
    { offset: -21, time: '08:00', rpe: 6, durationMin: 90, distanceKm: 18.0, memo: 'ロング走 18km' },

    { offset: -20, time: '07:00', rpe: 3, durationMin: 35, distanceKm: 6.5, memo: '疲労抜きジョグ' },
    { offset: -19, time: '17:30', rpe: 7, durationMin: 55, distanceKm: 11.0, memo: 'ファルトレク 40分' },
    { offset: -18, time: '07:00', rpe: 4, durationMin: 45, distanceKm: 8.5, memo: 'ジョグ + コア補強' },
    { offset: -17, time: '18:00', rpe: 8, durationMin: 50, distanceKm: 10.0, memo: '2000m×3 ペース感覚' },
    { offset: -15, time: '07:30', rpe: 4, durationMin: 45, distanceKm: 8.5, memo: 'ジョグ + 流し4本' },
    { offset: -14, time: '08:00', rpe: 5, durationMin: 75, distanceKm: 15.0, memo: '有酸素ロングジョグ' },

    { offset: -13, time: '07:00', rpe: 4, durationMin: 45, distanceKm: 8.5, memo: '朝ジョグ' },
    { offset: -12, time: '06:45', rpe: 3, durationMin: 30, distanceKm: 5.5, memo: '朝練 軽めジョグ' },
    { offset: -12, time: '17:30', rpe: 8, durationMin: 60, distanceKm: 12.5, memo: '1000m×6 インターバル' },
    { offset: -11, time: '07:15', rpe: 3, durationMin: 40, distanceKm: 7.5, memo: 'リカバリージョグ' },
    { offset: -10, time: '18:00', rpe: 7, durationMin: 65, distanceKm: 13.5, memo: 'ペース走 12km' },
    { offset: -8, time: '07:30', rpe: 4, durationMin: 50, distanceKm: 9.5, memo: 'イージージョグ' },
    { offset: -7, time: '08:00', rpe: 7, durationMin: 95, distanceKm: 19.5, memo: '変化走ロング 19.5km' },

    { offset: -6, time: '07:00', rpe: 3, durationMin: 35, distanceKm: 6.5, memo: 'リカバリージョグ' },
    { offset: -5, time: '17:30', rpe: 8, durationMin: 60, distanceKm: 12.0, memo: '1200m×5 トラック' },
    { offset: -4, time: '07:00', rpe: 4, durationMin: 50, distanceKm: 9.5, memo: 'イージージョグ' },
    { offset: -3, time: '18:00', rpe: 7, durationMin: 65, distanceKm: 13.0, memo: '閾値走 10km + ダウン' },
    { offset: -2, time: '07:15', rpe: 4, durationMin: 45, distanceKm: 8.5, memo: 'ジョグ + 流し5本' },
    { offset: -1, time: '08:00', rpe: 6, durationMin: 80, distanceKm: 16.0, memo: 'ロングジョグ 16km' },
    { offset: 0, time: '07:00', rpe: 4, durationMin: 45, distanceKm: 8.5, memo: '朝ジョグ・コンディション確認' },
  ];

  const createdAt = new Date().toISOString();
  return plan.map((item, index) => ({
    id: `sample-${index + 1}-${Date.now()}`,
    date: addDays(today, item.offset),
    time: item.time,
    rpe: item.rpe,
    durationMin: item.durationMin,
    distanceKm: item.distanceKm,
    memo: item.memo,
    createdAt,
  }));
}
