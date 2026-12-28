import { describe, expect, it } from 'vitest';
import type { TrainingSession } from '../../types';
import {
  addDays,
  calcSessionSrpe,
  computeDailySeries,
  getAcwrZone,
} from '../metrics';

function makeSession(
  date: string,
  rpe: number,
  durationMin: number,
  distanceKm = 10,
  time = '07:00',
): TrainingSession {
  return {
    id: `${date}-${time}-${rpe}`,
    date,
    time,
    rpe,
    durationMin,
    distanceKm,
    createdAt: '2026-12-01T00:00:00Z',
  };
}

describe('calcSessionSrpe', () => {
  it('computes RPE × duration accurately including 0.5 RPE', () => {
    expect(calcSessionSrpe(6, 60)).toBe(360);
    expect(calcSessionSrpe(6.5, 45)).toBe(292.5);
    expect(calcSessionSrpe(0, 60)).toBe(0);
  });
});

describe('computeDailySeries', () => {
  it('returns 1.00 ACWR for steady 28+ days of identical load', () => {
    const start = '2026-11-01';
    const sessions: TrainingSession[] = [];
    for (let i = 0; i < 30; i++) {
      sessions.push(makeSession(addDays(start, i), 5, 60, 10));
    }
    const end = addDays(start, 29);
    const series = computeDailySeries(sessions, end, end);

    expect(series).toHaveLength(30);
    const day27 = series[26];
    const day28 = series[27];
    const day30 = series[29];

    expect(day27.isSufficientHistory).toBe(false);
    expect(day28.isSufficientHistory).toBe(true);
    expect(day30.totalSrpe).toBe(300);
    expect(day30.acuteSrpeRa).toBe(300);
    expect(day30.chronicSrpeRa).toBe(300);
    expect(day30.acwrSrpeRa).toBe(1);
    expect(day30.acwrSrpeEwma).toBe(1);
  });

  it('detects acute load spike accurately after 21 baseline days + 7 heavy days', () => {
    const start = '2026-11-01';
    const sessions: TrainingSession[] = [];
    // Days 0..20: 200 AU/day (21 days)
    for (let i = 0; i < 21; i++) {
      sessions.push(makeSession(addDays(start, i), 4, 50, 8));
    }
    // Days 21..27: 400 AU/day (7 days)
    for (let i = 21; i < 28; i++) {
      sessions.push(makeSession(addDays(start, i), 8, 50, 12));
    }
    const end = addDays(start, 27);
    const series = computeDailySeries(sessions, end, end);
    const last = series[27];

    // Acute 7d avg = 400
    // Chronic 28d avg = (21*200 + 7*400) / 28 = 7000 / 28 = 250
    // ACWR = 400 / 250 = 1.60
    expect(last.acuteSrpeRa).toBe(400);
    expect(last.chronicSrpeRa).toBe(250);
    expect(last.acwrSrpeRa).toBe(1.6);
    expect(getAcwrZone(last.acwrSrpeRa)).toBe('danger');
  });

  it('aggregates multiple sessions on the same date and treats missing days as 0 load', () => {
    const sessions: TrainingSession[] = [
      makeSession('2026-12-01', 3, 30, 5, '07:00'), // 90 AU
      makeSession('2026-12-01', 7, 60, 12, '17:30'), // 420 AU -> total 510 AU
      makeSession('2026-12-03', 5, 40, 8, '08:00'), // 200 AU (Dec 2 is rest day = 0)
    ];

    const series = computeDailySeries(sessions, '2026-12-03', '2026-12-03');
    expect(series).toHaveLength(3);
    expect(series[0].totalSrpe).toBe(510);
    expect(series[0].totalDistanceKm).toBe(17);
    expect(series[0].sessions).toHaveLength(2);
    expect(series[1].date).toBe('2026-12-02');
    expect(series[1].totalSrpe).toBe(0);
    expect(series[2].sum7dSrpe).toBe(710);
  });
});
