#!/usr/bin/env node
/**
 * One-command mobile cloud publisher:
 *   1. Syncs latest 45 days from COROS MCP (`scripts/coros-mcp-sync.mjs`)
 *   2. Encrypts snapshot with AES-256-GCM (`scripts/encrypt-cloud-snapshot.mjs`)
 *   3. Commits & pushes `public/cloud-snapshot.enc.json` to GitHub (triggers GitHub Pages deploy)
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';

function run(cmd, args, label) {
  console.log(`\n▶ ${label}`);
  const res = spawnSync(cmd, args, { stdio: 'inherit', cwd: process.cwd() });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

run(process.execPath, [path.resolve('scripts/coros-mcp-sync.mjs'), '--days', '45'], 'COROS最新データ取得 (45日分)');
run(process.execPath, [path.resolve('scripts/encrypt-cloud-snapshot.mjs')], 'クラウド用スナップショットをAES-256-GCM暗号化');
run('git', ['add', 'public/cloud-snapshot.enc.json'], '暗号化スナップショットをステージング');

const diff = spawnSync('git', ['diff', '--cached', '--quiet'], { cwd: process.cwd() });
if (diff.status === 0) {
  console.log('\n変更はありませんでした（クラウドは既に最新です）。');
  process.exit(0);
}

const ts = new Date().toISOString().slice(0, 16).replace('T', ' ');
run('git', ['commit', '-m', `chore: update encrypted COROS snapshot (${ts})`], 'Gitコミット');
run('git', ['push', 'origin', 'main'], 'GitHubへプッシュ（GitHub Pages自動デプロイ開始）');
console.log('\n完了しました！約1分後にスマホのHTTPS URLへ最新データが反映されます。');
