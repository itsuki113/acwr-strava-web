import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export interface StravaSessionData {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // Unix epoch seconds
  athlete: {
    id: number;
    firstname: string;
    lastname: string;
    profile?: string;
  };
}

export const SESSION_COOKIE_NAME = 'acwr_strava_session';
export const OAUTH_STATE_COOKIE_NAME = 'acwr_strava_state';

export function getStravaConfig() {
  const clientId = process.env.STRAVA_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.STRAVA_CLIENT_SECRET?.trim() || '';
  const sessionSecret = process.env.SESSION_SECRET?.trim() || '';
  const configured = Boolean(clientId && clientSecret);
  return { clientId, clientSecret, sessionSecret, configured };
}

function getEncryptionKey(): Buffer | null {
  const { clientSecret, sessionSecret } = getStravaConfig();
  const material = sessionSecret || (clientSecret ? `acwr-strava-v1:${clientSecret}` : '');
  if (!material) return null;
  return crypto.createHash('sha256').update(material).digest();
}

export function encryptJson(data: unknown): string {
  const key = getEncryptionKey();
  if (!key) throw new Error('Strava session secret is not configured');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(data), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

export function decryptJson<T>(token: string): T | null {
  const key = getEncryptionKey();
  if (!key) return null;
  try {
    const raw = Buffer.from(token, 'base64url');
    if (raw.length < 28) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function parseCookies(req: IncomingMessage): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

export function isHttpsRequest(req: IncomingMessage): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim() === 'https';
  }
  return process.env.NODE_ENV === 'production' && !String(req.headers.host || '').startsWith('localhost');
}

export function getBaseOrigin(req: IncomingMessage): string {
  const explicit = process.env.APP_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const proto = isHttpsRequest(req) ? 'https' : 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || 'localhost:5173';
  return `${proto}://${host.split(',')[0].trim()}`;
}

export function buildCookieHeader(
  name: string,
  value: string,
  opts: { maxAge: number; secure: boolean },
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${opts.maxAge}`,
  ];
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

export function appendSetCookie(res: ServerResponse, cookieStr: string): void {
  const prev = res.getHeader('Set-Cookie');
  if (!prev) {
    res.setHeader('Set-Cookie', cookieStr);
  } else if (Array.isArray(prev)) {
    res.setHeader('Set-Cookie', [...prev, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(prev), cookieStr]);
  }
}

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export function redirect(res: ServerResponse, location: string): void {
  res.statusCode = 302;
  res.setHeader('Location', location);
  res.end();
}

export function getQueryParams(req: IncomingMessage): URLSearchParams {
  const url = new URL(req.url || '/', 'http://localhost');
  return url.searchParams;
}

export function readSessionFromRequest(req: IncomingMessage): StravaSessionData | null {
  const cookies = parseCookies(req);
  const raw = cookies[SESSION_COOKIE_NAME];
  if (!raw) return null;
  return decryptJson<StravaSessionData>(raw);
}
