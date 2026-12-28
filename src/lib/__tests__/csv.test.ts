import { describe, expect, it } from 'vitest';
import { parseImportText } from '../csv';
import type { TrainingSession } from '../../types';

describe('parseImportText', () => {
  it('parses Japanese header CSV with combined datetime', () => {
    const csv = [
      '日時,強度(RPE),時間(分),距離(km),メモ',
      '2026-12-01 07:00,4,45,8.5,イージージョグ',
      '2026/12/2 17:30,7.5,60,12,ペース走',
    ].join('\n');

    const rows = parseImportText(csv, 'logs.csv', []);
    expect(rows).toHaveLength(2);
    expect(rows[0].error).toBeUndefined();
    expect(rows[0].session).toEqual({
      date: '2026-12-01',
      time: '07:00',
      rpe: 4,
      durationMin: 45,
      distanceKm: 8.5,
      memo: 'イージージョグ',
    });
    expect(rows[1].session).toEqual({
      date: '2026-12-02',
      time: '17:30',
      rpe: 7.5,
      durationMin: 60,
      distanceKm: 12,
      memo: 'ペース走',
    });
  });

  it('parses separate date and time columns and detects duplicates and errors', () => {
    const existing: TrainingSession[] = [
      {
        id: '1',
        date: '2026-12-01',
        time: '07:00',
        rpe: 4,
        durationMin: 45,
        distanceKm: 8.5,
        createdAt: '2026-12-01T00:00:00Z',
      },
    ];
    const csv = [
      '日付,時刻,RPE,時間,距離',
      '2026-12-01,07:00,4,45,8.5',
      '2026-12-02,18:00,12,60,10',
    ].join('\n');

    const rows = parseImportText(csv, 'split.csv', existing);
    expect(rows[0].isDuplicate).toBe(true);
    expect(rows[1].error).toContain('RPEが不正');
  });

  it('parses JSON backup format', () => {
    const json = JSON.stringify({
      sessions: [
        { date: '2026-12-10', time: '06:30', rpe: 5, durationMin: 50, distanceKm: 9.5, memo: '朝ジョグ' },
      ],
    });
    const rows = parseImportText(json, 'backup.json', []);
    expect(rows).toHaveLength(1);
    expect(rows[0].error).toBeUndefined();
    expect(rows[0].session?.distanceKm).toBe(9.5);
  });
});
