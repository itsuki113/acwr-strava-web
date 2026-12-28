#!/usr/bin/env node
/**
 * Encrypts local COROS activities (and optional manual sessions) into
 * `public/cloud-snapshot.enc.json` using PBKDF2-SHA256 + AES-256-GCM
 * so the data can be safely hosted on GitHub Pages for 4G/5G smartphone access.
 *
 * Passcode source priority:
 *  1. Environment variable `ACWR_CLOUD_PASSCODE`
 *  2. Local file `.cloud-passcode` (gitignored)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const COROS_FILE = path.resolve(process.cwd(), 'data', 'coros-activities.json');
const STATE_FILE = path.resolve(process.cwd(), 'data', 'app-state.json');
const PASSCODE_FILE = path.resolve(process.cwd(), '.cloud-passcode');
const OUT_FILE = path.resolve(process.cwd(), 'public', 'cloud-snapshot.enc.json');
const ITERATIONS = 210_000;

function getPasscode() {
  const envPass = (process.env.ACWR_CLOUD_PASSCODE || '').trim();
  if (envPass) return envPass;
  if (fs.existsSync(PASSCODE_FILE)) {
    const filePass = fs.readFileSync(PASSCODE_FILE, 'utf-8').trim();
    if (filePass) return filePass;
  }
  throw new Error(
    '合言葉（ACWR_CLOUD_PASSCODE 環境変数 または .cloud-passcode ファイル）が見つかりません。',
  );
}

/**
 * Optionally sanitize city/location names from COROS activity names while keeping sport & pace.
 */
function sanitizeCorosName(name) {
  if (!name || typeof name !== 'string') return undefined;
  const paceMatch = name.match(/\([0-9:]+\s*\/km\)/i);
  const sportMatch = name.match(
    /^(Outdoor Run|Indoor Run|Trail Run|Track Run|Outdoor Bike|Indoor Bike|Pool Swim|Strength|Walk|Hike|Gym Cardio|GPS Cardio)/i,
  );
  if (sportMatch) {
    return paceMatch ? `${sportMatch[1]} ${paceMatch[0]}` : sportMatch[1];
  }
  return name;
}

function main() {
  const passcode = getPasscode();

  let coros = undefined;
  if (fs.existsSync(COROS_FILE)) {
    const rawCoros = JSON.parse(fs.readFileSync(COROS_FILE, 'utf-8'));
    coros = {
      ...rawCoros,
      activities: Array.isArray(rawCoros.activities)
        ? rawCoros.activities.map((a) => ({
            ...a,
            name: sanitizeCorosName(a.name),
          }))
        : [],
    };
  }

  let sessions = undefined;
  let hrProfile = null;
  if (fs.existsSync(STATE_FILE)) {
    const rawState = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
    if (Array.isArray(rawState.sessions) && rawState.sessions.length > 0) {
      // Only include non-COROS manual/CSV sessions so COROS stays deduplicated cleanly
      const manual = rawState.sessions.filter((s) => s.source !== 'coros_mcp');
      if (manual.length > 0) sessions = manual;
    }
    if (rawState.hrProfile) {
      hrProfile = rawState.hrProfile;
    }
  }

  if (!coros && !sessions) {
    throw new Error(
      '暗号化するデータが見つかりません。先に `npm run coros:sync` を実行してください。',
    );
  }

  const syncedAt = coros?.syncedAt || new Date().toISOString();
  const payload = {
    syncedAt,
    coros,
    sessions,
    hrProfile,
  };

  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(passcode, salt, ITERATIONS, 32, 'sha256');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf-8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const ctWithTag = Buffer.concat([encrypted, authTag]);

  const count = (coros?.activities?.length ?? 0) + (sessions?.length ?? 0);

  const envelope = {
    v: 1,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iter: ITERATIONS,
    syncedAt,
    count,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    ct: ctWithTag.toString('base64'),
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(envelope, null, 2), 'utf-8');
  console.log(
    `[Cloud Snapshot] AES-256-GCM 暗号化完了 (${count} 件) → ${OUT_FILE}`,
  );
}

main();
