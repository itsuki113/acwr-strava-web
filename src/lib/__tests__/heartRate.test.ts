import { describe, expect, it } from 'vitest';
import {
  calcBanisterTrimp,
  calcHrr,
  calcSessionTrimp,
  convertCorosActivityToSession,
  estimateRpeFromAvgHr,
  estimateRpeFromHeartRate,
  estimateRpeFromHrZones,
  parseFlexibleCorosJson,
} from '../heartRate';
import { addDays, computeDailySeries } from '../metrics';
import type { HeartRateProfile, TrainingSession } from '../../types';

const profile: HeartRateProfile = { maxHr: 190, restingHr: 50, sex: 'male' };

describe('heartRate estimation & TRIMP', () => {
  it('computes Karvonen %HRR accurately', () => {
    // (120 - 50) / (190 - 50) = 70 / 140 = 0.5
    expect(calcHrr(120, profile)).toBe(0.5);
    expect(calcHrr(50, profile)).toBe(0);
    expect(calcHrr(200, profile)).toBe(1);
  });

  it('maps average heart rate (%HRR) to realistic Borg CR-10 RPE', () => {
    expect(estimateRpeFromAvgHr(120, profile)).toBe(3); // 50% HRR -> easy recovery
    expect(estimateRpeFromAvgHr(141, profile)).toBe(4.5); // 65% HRR -> steady easy
    expect(estimateRpeFromAvgHr(159, profile)).toBe(6.5); // ~78% HRR -> tempo
    expect(estimateRpeFromAvgHr(173, profile)).toBe(8); // ~88% HRR -> threshold/VO2
  });

  it('prefers HR zone weighting over average HR when zone minutes are present', () => {
    // Interval workout: moderate avgHr (150 bpm -> ~5.5 RPE) but heavy Z4/Z5 time
    const zoneRpe = estimateRpeFromHrZones([5, 5, 5, 20, 15]);
    expect(zoneRpe).toBeGreaterThanOrEqual(7);

    const est = estimateRpeFromHeartRate(
      { avgHr: 150, hrZoneMinutes: [5, 5, 5, 20, 15] },
      profile,
    );
    expect(est?.method).toBe('zones');
    expect(est?.rpe).toBe(zoneRpe);
  });

  it('computes Banister TRIMP with sex-specific exponential weighting', () => {
    const maleTrimp = calcBanisterTrimp(60, 162, { maxHr: 190, restingHr: 50, sex: 'male' });
    const femaleTrimp = calcBanisterTrimp(60, 162, { maxHr: 190, restingHr: 50, sex: 'female' });
    expect(maleTrimp).toBeGreaterThan(100);
    expect(femaleTrimp).toBeGreaterThan(100);
    expect(maleTrimp).not.toBe(femaleTrimp);

    // Zone-based TRIMP for high-intensity session
    const zoneTrimp = calcSessionTrimp(
      { durationMin: 50, avgHr: 150, hrZoneMinutes: [5, 10, 10, 15, 10] },
      profile,
    );
    expect(zoneTrimp).toBeGreaterThan(80);
  });

  it('parses flexible COROS MCP JSON and converts activities into HR-estimated sessions', () => {
    const rawJson = JSON.stringify({
      syncedAt: '2026-12-28T09:00:00Z',
      restingHr: 48,
      workouts: [
        {
          labelId: 'coros-999',
          startTime: '2026-12-27 07:15',
          sportName: 'Track Run',
          totalTime: 3000, // 50 min in seconds
          totalDistance: 10500, // 10.5 km in meters
          avgHeartRate: 165,
          maxHeartRate: 185,
        },
      ],
    });

    const parsed = parseFlexibleCorosJson(rawJson);
    expect(parsed.restingHr).toBe(48);
    expect(parsed.activities).toHaveLength(1);
    expect(parsed.activities[0].durationMin).toBe(50);
    expect(parsed.activities[0].distanceKm).toBe(10.5);
    expect(parsed.activities[0].avgHr).toBe(165);

    const session = convertCorosActivityToSession(parsed.activities[0], profile);
    expect(session.rpeSource).toBe('hr_estimated');
    expect(session.source).toBe('coros_mcp');
    expect(session.externalId).toBe('coros:coros-999');
    expect(session.rpe).toBeGreaterThanOrEqual(6.5);
  });

  it('computes TRIMP-based ACWR accurately across 28 days', () => {
    const start = '2026-11-01';
    const sessions: TrainingSession[] = [];
    for (let i = 0; i < 28; i++) {
      sessions.push({
        id: `hr-${i}`,
        date: addDays(start, i),
        time: '07:00',
        rpe: 5,
        durationMin: 60,
        distanceKm: 10,
        avgHr: 155,
        createdAt: '2026-11-01T00:00:00Z',
      });
    }
    const end = addDays(start, 27);
    const series = computeDailySeries(sessions, end, end, profile);
    const last = series[27];
    expect(last.totalTrimp).toBeGreaterThan(50);
    expect(last.acwrTrimpRa).toBe(1);
    expect(last.acwrTrimpEwma).toBe(1);
  });
});
