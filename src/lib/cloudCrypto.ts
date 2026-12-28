import type { CorosSyncFile, HeartRateProfile, TrainingSession } from '../types';

export interface EncryptedCloudSnapshot {
  v: 1;
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iter: number;
  syncedAt: string;
  count: number;
  salt: string; // base64
  iv: string; // base64
  ct: string; // base64 (ciphertext + 16-byte auth tag)
}

export interface DecryptedCloudPayload {
  syncedAt: string;
  coros?: CorosSyncFile;
  sessions?: TrainingSession[];
  hrProfile?: HeartRateProfile | null;
}

const PASSCODE_STORAGE_KEY = 'acwr_cloud_passcode_v1';

export function loadSavedCloudPasscode(): string {
  try {
    return localStorage.getItem(PASSCODE_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveCloudPasscode(passcode: string): void {
  try {
    if (passcode) {
      localStorage.setItem(PASSCODE_STORAGE_KEY, passcode);
    } else {
      localStorage.removeItem(PASSCODE_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota
  }
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function deriveAesKey(
  passcode: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usages: KeyUsage[],
): Promise<CryptoKey> {
  const subtle = globalThis.crypto.subtle;
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(passcode),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usages,
  );
}

export async function encryptCloudPayload(
  payload: DecryptedCloudPayload,
  passcode: string,
  iterations = 210_000,
): Promise<EncryptedCloudSnapshot> {
  const subtle = globalThis.crypto.subtle;
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(passcode, salt, iterations, ['encrypt']);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const ctBuf = await subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  const count =
    payload.coros?.activities.length ?? payload.sessions?.length ?? 0;

  return {
    v: 1,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iter: iterations,
    syncedAt: payload.syncedAt,
    count,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(ctBuf)),
  };
}

export async function decryptCloudSnapshot(
  snapshot: EncryptedCloudSnapshot,
  passcode: string,
): Promise<DecryptedCloudPayload> {
  const subtle = globalThis.crypto.subtle;
  const salt = base64ToBytes(snapshot.salt);
  const iv = base64ToBytes(snapshot.iv);
  const ct = base64ToBytes(snapshot.ct);

  const key = await deriveAesKey(passcode, salt, snapshot.iter, ['decrypt']);
  const plainBuf = await subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
  const text = new TextDecoder().decode(plainBuf);
  return JSON.parse(text) as DecryptedCloudPayload;
}
