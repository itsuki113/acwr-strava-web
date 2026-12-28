#!/usr/bin/env node
/**
 * COROS Official MCP Sync Script (powered by `coros-mcp` CLI)
 *
 * Uses your authenticated `coros-mcp` session to fetch:
 *  - Activity history via `querySportRecords` (chunked in 14-day slices so high-volume athletes never miss sessions)
 *  - Resting HR via `queryDailyHealthData` (Test RHR)
 *  - Threshold HR -> estimated HRmax via `queryEvoLab`
 *  - Gender via `queryUserInfo`
 *
 * Writes normalized JSON to `data/coros-activities.json`, which the web app
 * automatically reads to update ACWR, sRPE (HR-estimated RPE), and Banister TRIMP.
 *
 * Usage:
 *   npm run coros:sync
 *   npm run coros:sync -- --days 45
 *   npm run coros:sync -- --mcp-url https://mcp.coros.com/mcp
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DEFAULT_MCP_URL = 'https://mcp.coros.com/mcp';
const DEFAULT_OUTPUT = path.resolve(process.cwd(), 'data', 'coros-activities.json');

function parseCliArgs(argv) {
  const opts = {
    days: 40,
    mcpUrl: process.env.COROS_MCP_URL || DEFAULT_MCP_URL,
    out: DEFAULT_OUTPUT,
    debug: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--days' && argv[i + 1]) {
      opts.days = Math.max(1, Math.min(180, Number(argv[++i]) || 40));
    } else if ((a === '--mcp-url' || a === '--endpoint') && argv[i + 1]) {
      opts.mcpUrl = argv[++i];
    } else if (a === '--out' && argv[i + 1]) {
      opts.out = path.resolve(process.cwd(), argv[++i]);
    } else if (a === '--debug') {
      opts.debug = true;
    } else if (a === '--help' || a === '-h') {
      console.log(`
COROS Official MCP Sync Script (coros-mcp CLI)
Usage:
  npm run coros:sync -- [options]

Options:
  --days <N>          過去何日分のアクティビティを取得するか (既定: 40)
  --mcp-url <URL>     COROS MCP URL (既定: ${DEFAULT_MCP_URL})
  --out <path>        出力先JSON (既定: data/coros-activities.json)
  --debug             詳細ログを出力
`);
      process.exit(0);
    }
  }
  return opts;
}

function findCorosMcpCliJs() {
  const candidates = [];

  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    candidates.push(path.join(appData, 'npm', 'node_modules', 'coros-mcp', 'dist', 'cli.js'));
  }

  // Try `npm root -g`
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const rootRes = spawnSync(npmCmd, ['root', '-g'], { encoding: 'utf8' });
  if (rootRes.status === 0 && rootRes.stdout) {
    candidates.push(path.join(rootRes.stdout.trim(), 'coros-mcp', 'dist', 'cli.js'));
  }

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function callCorosTool(cliJs, mcpUrl, tool, argsObj, debug) {
  const cmdArgs = [
    'call-tool',
    '--mcp-url',
    mcpUrl,
    '--tool',
    tool,
    '--arguments-json',
    JSON.stringify(argsObj),
  ];

  const res = cliJs
    ? spawnSync(process.execPath, [cliJs, ...cmdArgs], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 })
    : spawnSync('coros-mcp', cmdArgs, { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });

  if (res.error) {
    throw new Error(`coros-mcp 実行エラー (${tool}): ${res.error.message}`);
  }
  if (res.status !== 0) {
    const msg = (res.stderr || res.stdout || '').trim();
    throw new Error(`coros-mcp 失敗 (${tool}): ${msg}`);
  }

  const rawOut = (res.stdout || '').trim();
  if (debug) console.log(`[DEBUG ${tool}]`, rawOut.slice(0, 600));

  const parsed = JSON.parse(rawOut);
  if (parsed.isError) {
    throw new Error(`COROS MCPツールエラー (${tool}): ${JSON.stringify(parsed.content)}`);
  }

  const textBlock = Array.isArray(parsed.content)
    ? parsed.content.find((c) => c.type === 'text')?.text ?? ''
    : '';

  // COROS MCP often returns a JSON-encoded string inside content[0].text
  if (textBlock.startsWith('"') && textBlock.endsWith('"')) {
    try {
      return JSON.parse(textBlock);
    } catch {
      return textBlock;
    }
  }
  return textBlock;
}

function formatYmd(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function parseDurationToMin(durStr) {
  const parts = durStr.trim().split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  let totalSec = 0;
  if (parts.length === 3) {
    totalSec = parts[0] * 3600 + parts[1] * 60 + parts[2];
  } else if (parts.length === 2) {
    totalSec = parts[0] * 60 + parts[1];
  } else if (parts.length === 1) {
    totalSec = parts[0];
  }
  return Math.round((totalSec / 60) * 10) / 10;
}

/**
 * Parses text output from `querySportRecords` into normalized CorosActivityRecord objects.
 */
function parseSportRecordsText(text) {
  if (!text || typeof text !== 'string') return [];

  // Split into numbered entries: "\n1. Outdoor Run — 2026-12-28\n..."
  const normalized = text.replace(/\r\n/g, '\n');
  const blocks = normalized.split(/\n(?=\d+\.\s+)/);
  const activities = [];

  for (const block of blocks) {
    const headerMatch = block.match(/^\d+\.\s+(.+?)\s+[—–-]\s+(\d{4}-\d{2}-\d{2})/);
    if (!headerMatch) continue;

    const sportName = headerMatch[1].trim();
    const date = headerMatch[2];

    const locMatch = block.match(/Location:\s*(.+)/);
    const location = locMatch ? locMatch[1].trim() : '';

    const tsMatch = block.match(/startTimestamp=(\d+)/);
    let time = '07:00';
    if (tsMatch) {
      const startDt = new Date(Number(tsMatch[1]) * 1000);
      if (!Number.isNaN(startDt.getTime())) {
        time = `${String(startDt.getHours()).padStart(2, '0')}:${String(startDt.getMinutes()).padStart(2, '0')}`;
      }
    }

    const durMatch = block.match(/Duration:\s*([0-9:]+)/);
    const durationMin = durMatch ? parseDurationToMin(durMatch[1]) : 0;
    if (durationMin <= 0) continue;

    const distKmMatch = block.match(/Distance:\s*([\d.]+)\s*km/i);
    const distMMatch = !distKmMatch ? block.match(/Distance:\s*([\d.]+)\s*m\b/i) : null;
    const distanceKm = distKmMatch
      ? Math.round(Number(distKmMatch[1]) * 100) / 100
      : distMMatch
        ? Math.round((Number(distMMatch[1]) / 1000) * 100) / 100
        : 0;

    const hrMatch = block.match(/Avg HR:\s*(\d+)\s*bpm/i);
    const avgHr = hrMatch ? Number(hrMatch[1]) : undefined;

    const paceMatch = block.match(/Average Pace:\s*([0-9:]+\s*\/km)/i);
    const paceStr = paceMatch ? paceMatch[1].trim() : '';

    const labelMatch = block.match(/LabelId:\s*(\S+)/i);
    const id = labelMatch ? labelMatch[1].trim() : `${date}-${time}-${durationMin}`;

    const nameParts = [sportName];
    if (location) nameParts.push(location);
    if (paceStr) nameParts.push(`(${paceStr})`);

    activities.push({
      id,
      date,
      time,
      name: nameParts.join(' '),
      durationMin,
      distanceKm,
      avgHr: avgHr && avgHr > 25 ? avgHr : undefined,
    });
  }

  return activities;
}

function parseRestingHrFromHealthText(text) {
  if (!text) return undefined;
  const matches = [...text.matchAll(/Test RHR:\s*(\d+)\s*bpm/gi)].map((m) => Number(m[1]));
  const valid = matches.filter((n) => Number.isFinite(n) && n >= 30 && n <= 110);
  if (valid.length === 0) return undefined;
  // Use median of recent Test RHR readings for stability
  const sorted = [...valid].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function parseThresholdHrFromEvoLab(text) {
  if (!text) return undefined;
  const match = text.match(/Threshold HR:\s*(\d+)\s*bpm/i);
  if (!match) return undefined;
  const thr = Number(match[1]);
  return Number.isFinite(thr) && thr >= 120 && thr <= 210 ? thr : undefined;
}

function parseSexFromUserInfo(text) {
  if (!text) return undefined;
  if (/Gender:\s*Female/i.test(text)) return 'female';
  if (/Gender:\s*Male/i.test(text)) return 'male';
  return undefined;
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const cliJs = findCorosMcpCliJs();

  if (opts.debug) {
    console.log('[DEBUG] coros-mcp cliJs:', cliJs || '(PATH fallback)');
  }

  const now = new Date();
  const byId = new Map();
  const chunkDays = 14;

  // Query in 14-day chunks so high-frequency athletes (2-3 sessions/day) never hit limit truncation
  for (let offset = 0; offset < opts.days; offset += chunkDays) {
    const chunkEnd = new Date(now.getTime() - offset * 86_400_000);
    const chunkStart = new Date(
      now.getTime() - Math.min(opts.days - 1, offset + chunkDays - 1) * 86_400_000,
    );
    const startStr = formatYmd(chunkStart);
    const endStr = formatYmd(chunkEnd);

    console.log(`[COROS MCP] アクティビティ取得中: ${startStr} 〜 ${endStr}`);
    const text = callCorosTool(
      cliJs,
      opts.mcpUrl,
      'querySportRecords',
      { startDate: startStr, endDate: endStr, limit: 100 },
      opts.debug,
    );
    const records = parseSportRecordsText(text);
    for (const rec of records) {
      byId.set(rec.id, rec);
    }
  }

  const activities = [...byId.values()].sort((a, b) =>
    a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date),
  );

  // Fetch resting HR, threshold HR (for HRmax estimate), and gender
  let restingHr;
  let thresholdHr;
  let maxHr;
  let sex;

  try {
    const healthText = callCorosTool(
      cliJs,
      opts.mcpUrl,
      'queryDailyHealthData',
      { days: 7, metrics: 'heartRate' },
      opts.debug,
    );
    restingHr = parseRestingHrFromHealthText(healthText);
  } catch (err) {
    if (opts.debug) console.warn('[WARN] queryDailyHealthData:', err.message);
  }

  try {
    const evoText = callCorosTool(
      cliJs,
      opts.mcpUrl,
      'queryEvoLab',
      { section: 'overview' },
      opts.debug,
    );
    thresholdHr = parseThresholdHrFromEvoLab(evoText);
    if (thresholdHr) {
      // Physiological estimate: lactate threshold HR is ~90% of HRmax in trained runners
      maxHr = Math.min(220, Math.round(thresholdHr / 0.9));
    }
  } catch (err) {
    if (opts.debug) console.warn('[WARN] queryEvoLab:', err.message);
  }

  try {
    const infoText = callCorosTool(cliJs, opts.mcpUrl, 'queryUserInfo', {}, opts.debug);
    sex = parseSexFromUserInfo(infoText);
  } catch (err) {
    if (opts.debug) console.warn('[WARN] queryUserInfo:', err.message);
  }

  const output = {
    syncedAt: new Date().toISOString(),
    source: 'coros_mcp',
    mcpUrl: opts.mcpUrl,
    restingHr,
    thresholdHr,
    maxHr,
    sex,
    activities,
  };

  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  fs.writeFileSync(opts.out, JSON.stringify(output, null, 2), 'utf-8');

  console.log(`\n[COROS MCP] 同期完了: ${activities.length} 件のアクティビティを保存しました → ${opts.out}`);
  if (restingHr || maxHr) {
    console.log(
      `[COROS MCP] 心拍プロフィール検出: 安静時心拍 ${restingHr ?? '—'} bpm / 閾値心拍 ${thresholdHr ?? '—'} bpm / 推定最大心拍 ${maxHr ?? '—'} bpm`,
    );
  }
}

main().catch((err) => {
  console.error('\n[COROS MCP 同期エラー]', err.message || err);
  console.error('未ログインの場合は先に `coros-mcp login` を実行してください。');
  process.exit(1);
});
