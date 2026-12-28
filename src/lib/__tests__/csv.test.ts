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
    expect(rows[0].session).toMatchObject({
      date: '2026-12-01',
      time: '07:00',
      rpe: 4,
      durationMin: 45,
      distanceKm: 8.5,
      memo: 'イージージョグ',
      rpeSource: 'manual',
      source: 'csv',
    });
    expect(rows[1].session).toMatchObject({
      date: '2026-12-02',
      time: '17:30',
      rpe: 7.5,
      durationMin: 60,
      distanceKm: 12,
      memo: 'ペース走',
      rpeSource: 'manual',
      source: 'csv',
    });
  });

  it('auto-estimates RPE from heart rate when RPE column is blank in CSV', () => {
    const csv = [
      '日時,強度(RPE),時間(分),距離(km),平均心拍数(bpm),メモ',
      '2026-12-05 07:00,,50,10.0,165,心拍のみ記録',
    ].join('\n');

    const rows = parseImportText(csv, 'hr_only.csv', []);
    expect(rows).toHaveLength(1);
    expect(rows[0].error).toBeUndefined();
    expect(rows[0].session?.rpeSource).toBe('hr_estimated');
    expect(rows[0].session?.avgHr).toBe(165);
    expect(rows[0].session?.rpe).toBeGreaterThanOrEqual(6.5);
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
