import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  decryptCloudSnapshot,
  encryptCloudPayload,
  type DecryptedCloudPayload,
  type EncryptedCloudSnapshot,
} from '../cloudCrypto';

describe('cloudCrypto AES-256-GCM compatibility', () => {
  it('encrypts and decrypts payload via Web Crypto API and rejects wrong passcode', async () => {
    const payload: DecryptedCloudPayload = {
      syncedAt: '2026-12-28T09:00:00Z',
      coros: {
        syncedAt: '2026-12-28T09:00:00Z',
        restingHr: 44,
        maxHr: 200,
        sex: 'male',
        activities: [
          {
            id: 'a1',
            date: '2026-12-28',
            time: '06:05',
            name: 'Outdoor Run (5:16 /km)',
            durationMin: 63.1,
            distanceKm: 12,
            avgHr: 156,
          },
        ],
      },
    };

    const encrypted = await encryptCloudPayload(payload, 'test-pass-1234', 10_000);
    expect(encrypted.alg).toBe('AES-256-GCM');
    expect(encrypted.count).toBe(1);

    const decrypted = await decryptCloudSnapshot(encrypted, 'test-pass-1234');
    expect(decrypted.coros?.activities[0].avgHr).toBe(156);
    expect(decrypted.coros?.restingHr).toBe(44);

    await expect(decryptCloudSnapshot(encrypted, 'wrong-pass')).rejects.toThrow();
  });

  it('decrypts envelope produced by Node.js crypto.createCipheriv (encrypt-cloud-snapshot.mjs)', async () => {
    const passcode = 'acwr-sync-test';
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const iter = 10_000;
    const key = crypto.pbkdf2Sync(passcode, salt, iter, 32, 'sha256');
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const payload: DecryptedCloudPayload = {
      syncedAt: '2026-12-28T09:30:00Z',
      coros: {
        syncedAt: '2026-12-28T09:30:00Z',
        restingHr: 44,
        activities: [
          { id: 'n1', date: '2026-12-28', durationMin: 50, distanceKm: 10, avgHr: 162 },
        ],
      },
    };
    const enc = Buffer.concat([
      cipher.update(Buffer.from(JSON.stringify(payload), 'utf-8')),
      cipher.final(),
    ]);
    const ctWithTag = Buffer.concat([enc, cipher.getAuthTag()]);

    const envelope: EncryptedCloudSnapshot = {
      v: 1,
      alg: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      iter,
      syncedAt: payload.syncedAt,
      count: 1,
      salt: salt.toString('base64'),
      iv: iv.toString('base64'),
      ct: ctWithTag.toString('base64'),
    };

    const decrypted = await decryptCloudSnapshot(envelope, passcode);
    expect(decrypted.coros?.activities[0].id).toBe('n1');
    expect(decrypted.coros?.restingHr).toBe(44);
  });
});
