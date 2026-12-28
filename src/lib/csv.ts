import type { DailyMetrics, ParsedImportRow, TrainingSession } from '../types';
import { addDays, calcSessionSrpe, getTodayDateString } from './metrics';

export function decodeFileBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  if (!utf8.includes('\uFFFD')) {
    return utf8.replace(/^\uFEFF/, '');
  }
  try {
    return new TextDecoder('shift_jis').decode(bytes);
  } catch {
    return utf8.replace(/^\uFEFF/, '');
  }
}

export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.length > 0));
}

function normalizeHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[（）()[\]＿_]/g, '');
}

function parseDateAndTime(
  dateRaw: string,
  timeRaw?: string,
): { date: string; time: string } | null {
  const cleaned = dateRaw.trim().replace(/[./年]/g, '-').replace(/月/g, '-').replace(/日/g, '');
  const dtMatch = cleaned.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::\d{1,2})?)?$/,
  );
  if (!dtMatch) return null;

  const year = Number(dtMatch[1]);
  const month = Number(dtMatch[2]);
  const day = Number(dtMatch[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  let time = '07:00';
  if (dtMatch[4] !== undefined && dtMatch[5] !== undefined) {
    const hh = Number(dtMatch[4]);
    const mm = Number(dtMatch[5]);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      time = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }
  } else if (timeRaw && timeRaw.trim().length > 0) {
    const tMatch = timeRaw.trim().match(/^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/);
    if (!tMatch) return null;
    const hh = Number(tMatch[1]);
    const mm = Number(tMatch[2]);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
    time = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  return { date, time };
}

function makeDuplicateKey(
  s: Pick<TrainingSession, 'date' | 'time' | 'rpe' | 'durationMin' | 'distanceKm'>,
): string {
  return `${s.date}|${s.time}|${s.rpe}|${s.durationMin}|${s.distanceKm}`;
}

export function parseImportText(
  text: string,
  fileName: string,
  existingSessions: TrainingSession[],
): ParsedImportRow[] {
  const existingKeys = new Set(existingSessions.map(makeDuplicateKey));
  const trimmed = text.trim();
  if (!trimmed) return [];

  if (fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.sessions)
          ? parsed.sessions
          : null;
      if (!list) {
        return [{ rowNumber: 1, raw: trimmed.slice(0, 80), session: null, error: 'JSON配列または sessions 配列が見つかりません。' }];
      }
      return list.map((item: Record<string, unknown>, idx: number) => {
        const dt = parseDateAndTime(String(item.date ?? item.datetime ?? ''), item.time ? String(item.time) : undefined);
        const rpe = Number(item.rpe);
        const durationMin = Number(item.durationMin ?? item.duration ?? item.minutes);
        const distanceKm = Number(item.distanceKm ?? item.distance ?? 0);
        const memo = item.memo ? String(item.memo) : undefined;

        if (!dt) {
          return { rowNumber: idx + 1, raw: JSON.stringify(item), session: null, error: '日時の形式が不正です' };
        }
        if (!Number.isFinite(rpe) || rpe < 0 || rpe > 10) {
          return { rowNumber: idx + 1, raw: JSON.stringify(item), session: null, error: 'RPEは0〜10の数値で指定してください' };
        }
        if (!Number.isFinite(durationMin) || durationMin < 0) {
          return { rowNumber: idx + 1, raw: JSON.stringify(item), session: null, error: '時間(分)は0以上の数値で指定してください' };
        }
        if (!Number.isFinite(distanceKm) || distanceKm < 0) {
          return { rowNumber: idx + 1, raw: JSON.stringify(item), session: null, error: '距離(km)は0以上の数値で指定してください' };
        }

        const session = {
          date: dt.date,
          time: dt.time,
          rpe,
          durationMin,
          distanceKm,
          memo,
        };
        return {
          rowNumber: idx + 1,
          raw: JSON.stringify(item),
          session,
          isDuplicate: existingKeys.has(makeDuplicateKey(session)),
        };
      });
    } catch {
      return [{ rowNumber: 1, raw: trimmed.slice(0, 80), session: null, error: 'JSONの解析に失敗しました。書式を確認してください。' }];
    }
  }

  const rows = parseCsvRows(trimmed);
  if (rows.length === 0) return [];

  const firstRowNorm = rows[0].map(normalizeHeader);
  const headerKeywords = ['日時', '日付', 'date', 'datetime', 'rpe', '強度', '時間', 'duration', '距離', 'distance'];
  const hasHeader = firstRowNorm.some((cell) => headerKeywords.some((k) => cell.includes(k)));

  let dateIdx = 0;
  let timeIdx = -1;
  let rpeIdx = 1;
  let durationIdx = 2;
  let distanceIdx = 3;
  let memoIdx = 4;

  if (hasHeader) {
    dateIdx = firstRowNorm.findIndex(
      (h) => h.includes('日時') || h.includes('日付') || h === 'date' || h === 'datetime' || h === 'timestamp',
    );
    timeIdx = firstRowNorm.findIndex(
      (h) => (h.includes('時刻') || h === 'time') && !h.includes('時間') && !h.includes('日時'),
    );
    rpeIdx = firstRowNorm.findIndex((h) => h.includes('rpe') || h.includes('強度'));
    durationIdx = firstRowNorm.findIndex(
      (h) => h.includes('時間') || h.includes('duration') || h.includes('min') || h === '分',
    );
    distanceIdx = firstRowNorm.findIndex(
      (h) => h.includes('距離') || h.includes('distance') || h === 'km',
    );
    memoIdx = firstRowNorm.findIndex(
      (h) => h.includes('メモ') || h.includes('内容') || h.includes('種目') || h.includes('備考') || h.includes('memo') || h.includes('note'),
    );
  } else if (rows[0].length >= 5 && /^\d{1,2}:\d{2}$/.test(rows[0][1])) {
    dateIdx = 0;
    timeIdx = 1;
    rpeIdx = 2;
    durationIdx = 3;
    distanceIdx = 4;
    memoIdx = 5;
  }

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const results: ParsedImportRow[] = [];

  dataRows.forEach((cols, idx) => {
    const rowNumber = hasHeader ? idx + 2 : idx + 1;
    const raw = cols.join(',');

    if (dateIdx < 0 || rpeIdx < 0 || durationIdx < 0) {
      results.push({
        rowNumber,
        raw,
        session: null,
        error: '必須列（日時・RPE・時間）が見つかりません。テンプレート形式を確認してください。',
      });
      return;
    }

    const dateVal = cols[dateIdx] ?? '';
    const timeVal = timeIdx >= 0 ? cols[timeIdx] : undefined;
    const rpeVal = cols[rpeIdx] ?? '';
    const durVal = cols[durationIdx] ?? '';
    const distVal = distanceIdx >= 0 ? (cols[distanceIdx] ?? '0') : '0';
    const memoVal = memoIdx >= 0 ? (cols[memoIdx] ?? '').trim() : '';

    const dt = parseDateAndTime(dateVal, timeVal);
    if (!dt) {
      results.push({
        rowNumber,
        raw,
        session: null,
        error: `日時の形式が不正です（"${dateVal}"）。例: 2026-12-01 07:30`,
      });
      return;
    }

    const rpe = Number(rpeVal);
    if (rpeVal === '' || !Number.isFinite(rpe) || rpe < 0 || rpe > 10) {
      results.push({
        rowNumber,
        raw,
        session: null,
        error: `RPEが不正です（"${rpeVal}"）。0〜10の数値で入力してください。`,
      });
      return;
    }

    const durationMin = Number(durVal);
    if (durVal === '' || !Number.isFinite(durationMin) || durationMin < 0) {
      results.push({
        rowNumber,
        raw,
        session: null,
        error: `時間(分)が不正です（"${durVal}"）。0以上の数値で入力してください。`,
      });
      return;
    }

    const distanceKm = distVal === '' ? 0 : Number(distVal);
    if (!Number.isFinite(distanceKm) || distanceKm < 0) {
      results.push({
        rowNumber,
        raw,
        session: null,
        error: `距離(km)が不正です（"${distVal}"）。0以上の数値で入力してください。`,
      });
      return;
    }

    const session = {
      date: dt.date,
      time: dt.time,
      rpe,
      durationMin,
      distanceKm,
      memo: memoVal || undefined,
    };

    results.push({
      rowNumber,
      raw,
      session,
      isDuplicate: existingKeys.has(makeDuplicateKey(session)),
    });
  });

  return results;
}

function escapeCsvField(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadTemplateCsv() {
  const today = getTodayDateString();
  const header = ['日時', '強度(RPE)', '時間(分)', '距離(km)', 'メモ'];
  const sampleRows = [
    [`${addDays(today, -30)} 07:00`, 4, 45, 8.5, 'イージージョグ'],
    [`${addDays(today, -29)} 17:30`, 7, 60, 12.0, 'ペース走 10km'],
    [`${addDays(today, -28)} 07:15`, 3, 40, 7.0, 'リカバリージョグ'],
    [`${addDays(today, -27)} 18:00`, 8, 55, 11.5, 'インターバル 1000m×5'],
    [`${addDays(today, -26)} 08:00`, 5, 80, 16.0, 'ロングジョグ'],
  ];
  const lines = [header, ...sampleRows].map((r) => r.map(escapeCsvField).join(','));
  triggerDownload('\uFEFF' + lines.join('\r\n'), 'acwr_template.csv', 'text/csv;charset=utf-8;');
}

export function downloadSessionsCsv(sessions: TrainingSession[]) {
  const sorted = [...sessions].sort((a, b) =>
    a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date),
  );
  const header = ['日時', '強度(RPE)', '時間(分)', '距離(km)', 'sRPE(AU)', 'メモ'];
  const lines = [
    header.join(','),
    ...sorted.map((s) =>
      [
        `${s.date} ${s.time}`,
        s.rpe,
        s.durationMin,
        s.distanceKm,
        calcSessionSrpe(s.rpe, s.durationMin),
        s.memo ?? '',
      ]
        .map(escapeCsvField)
        .join(','),
    ),
  ];
  const today = getTodayDateString();
  triggerDownload('\uFEFF' + lines.join('\r\n'), `training_sessions_${today}.csv`, 'text/csv;charset=utf-8;');
}

export function downloadDailyMetricsCsv(series: DailyMetrics[]) {
  const header = [
    '日付',
    'セッション数',
    '日別sRPE(AU)',
    '時間合計(分)',
    '距離合計(km)',
    '平均RPE',
    '急性負荷_RA7日(AU)',
    '慢性負荷_RA28日(AU)',
    'ACWR_RA(sRPE)',
    'ACWR_EWMA(sRPE)',
    'ACWR_RA(距離)',
    '蓄積日数',
  ];
  const lines = [
    header.join(','),
    ...series.map((d) =>
      [
        d.date,
        d.sessions.length,
        d.totalSrpe,
        d.totalDurationMin,
        d.totalDistanceKm,
        d.avgRpe ?? '',
        d.acuteSrpeRa,
        d.chronicSrpeRa,
        d.acwrSrpeRa ?? '',
        d.acwrSrpeEwma ?? '',
        d.acwrDistRa ?? '',
        d.historyDays,
      ]
        .map(escapeCsvField)
        .join(','),
    ),
  ];
  const today = getTodayDateString();
  triggerDownload('\uFEFF' + lines.join('\r\n'), `acwr_srpe_daily_${today}.csv`, 'text/csv;charset=utf-8;');
}

export function downloadBackupJson(sessions: TrainingSession[]) {
  const payload = {
    app: 'ACWR & sRPE Tracker',
    version: 1,
    exportedAt: new Date().toISOString(),
    sessions,
  };
  const today = getTodayDateString();
  triggerDownload(
    JSON.stringify(payload, null, 2),
    `acwr_backup_${today}.json`,
    'application/json;charset=utf-8;',
  );
}
