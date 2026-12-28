import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STRAVA_SETTINGS,
  estimateRpeFromActivity,
  mergeStravaActivities,
} from '../strava';
import type { StravaActivityPayload, TrainingSession } from '../../types';

function makeActivity(overrides: Partial<StravaActivityPayload> = {}): StravaActivityPayload {
  return {
    stravaId: 1001,
    name: 'Morning Run',
    sportType: 'Run',
    date: '2026-12-27',
    time: '07:00',
    durationMin: 50,
    distanceKm: 10,
    perceivedExertion: null,
    avgHeartRate: 162,
    maxHeartRate: 178,
    sufferScore: 65,
    ...overrides,
  };
}

describe('estimateRpeFromActivity', () => {
  it('uses Strava perceivedExertion directly when provided', () => {
    const res = estimateRpeFromActivity(makeActivity({ perceivedExertion: 7 }), 190);
    expect(res.rpe).toBe(7);
    expect(res.rpeSource).toBe('strava');
    expect(res.rpeNeedsConfirm).toBe(false);
    expect(res.rpeEstimateReason).toBeUndefined();
  });

  it('estimates provisional RPE from heart rate (%HRR) when perceivedExertion is null', () => {
    const res = estimateRpeFromActivity(makeActivity({ perceivedExertion: null, avgHeartRate: 162 }), 190);
    expect(res.rpe).toBeGreaterThanOrEqual(6);
    expect(res.rpe).toBeLessThanOrEqual(8);
    expect(res.rpeSource).toBe('hr_estimated');
    expect(res.rpeNeedsConfirm).toBe(true);
    expect(res.rpeEstimateReason).toContain('162bpm');
  });

  it('falls back to running pace when HR and sufferScore are absent', () => {
    // 50 min / 10 km = 5:00/km -> RPE 5
    const res = estimateRpeFromActivity(
      makeActivity({ perceivedExertion: null, avgHeartRate: null, maxHeartRate: null, sufferScore: null }),
      190,
    );
    expect(res.rpe).toBe(5);
    expect(res.rpeSource).toBe('hr_estimated');
    expect(res.rpeNeedsConfirm).toBe(true);
    expect(res.rpeEstimateReason).toContain('平均ペース');
  });
});

describe('mergeStravaActivities', () => {
  it('prevents duplicates, respects dismissed IDs, and preserves user-confirmed RPE', () => {
    const existing: TrainingSession[] = [
      {
        id: 'existing-1',
        date: '2026-12-27',
        time: '07:00',
        rpe: 8,
        durationMin: 50,
        distanceKm: 10,
        memo: 'Morning Run',
        createdAt: '2026-12-27T08:00:00Z',
        source: 'strava',
        stravaId: 1001,
        rpeSource: 'manual',
        rpeNeedsConfirm: false,
      },
    ];

    const incoming: StravaActivityPayload[] = [
      makeActivity({ stravaId: 1001, avgHeartRate: 140, distanceKm: 10.5 }), // existing -> update distance & HR, KEEP user RPE 8
      makeActivity({ stravaId: 1002, date: '2026-12-28', name: 'New Tempo', avgHeartRate: 166 }), // brand new
      makeActivity({ stravaId: 1003, date: '2026-12-26', name: 'Deleted Run' }), // dismissed -> skip
    ];

    const merged = mergeStravaActivities(existing, incoming, [1003], DEFAULT_STRAVA_SETTINGS, 'strava');
    expect(merged.addedCount).toBe(1);
    expect(merged.updatedCount).toBe(1);
    expect(merged.sessions).toHaveLength(2);

    const kept = merged.sessions.find((s) => s.stravaId === 1001);
    expect(kept?.rpe).toBe(8);
    expect(kept?.rpeSource).toBe('manual');
    expect(kept?.rpeNeedsConfirm).toBe(false);
    expect(kept?.distanceKm).toBe(10.5);
    expect(kept?.avgHr).toBe(140);

    const added = merged.sessions.find((s) => s.stravaId === 1002);
    expect(added?.rpeNeedsConfirm).toBe(true);
    expect(added?.avgHr).toBe(166);
    expect(merged.pendingEstimateCount).toBe(1);
  });
});
