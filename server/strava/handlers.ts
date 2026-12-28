import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  appendSetCookie,
  buildCookieHeader,
  encryptJson,
  getBaseOrigin,
  getQueryParams,
  getStravaConfig,
  isHttpsRequest,
  OAUTH_STATE_COOKIE_NAME,
  parseCookies,
  readSessionFromRequest,
  redirect,
  sendJson,
  SESSION_COOKIE_NAME,
  type StravaSessionData,
} from './session.js';

interface RawStravaActivity {
  id: number;
  name?: string;
  sport_type?: string;
  type?: string;
  start_date_local?: string;
  moving_time?: number;
  elapsed_time?: number;
  distance?: number;
  perceived_exertion?: number | null;
  average_heartrate?: number | null;
  max_heartrate?: number | null;
  suffer_score?: number | null;
}

function normalizeStravaActivity(raw: RawStravaActivity) {
  const iso = raw.start_date_local || '';
  const match = iso.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  const date = match ? match[1] : new Date().toISOString().slice(0, 10);
  const time = match ? match[2] : '07:00';

  const seconds = typeof raw.moving_time === 'number' && raw.moving_time > 0
    ? raw.moving_time
    : typeof raw.elapsed_time === 'number'
      ? raw.elapsed_time
      : 0;
  const durationMin = Math.max(1, Math.round(seconds / 60));
  const distanceKm = Math.round(((raw.distance || 0) / 1000) * 100) / 100;

  return {
    stravaId: raw.id,
    name: raw.name || 'Strava Activity',
    sportType: raw.sport_type || raw.type || 'Workout',
    date,
    time,
    durationMin,
    distanceKm,
    perceivedExertion:
      typeof raw.perceived_exertion === 'number' &&
      raw.perceived_exertion >= 1 &&
      raw.perceived_exertion <= 10
        ? raw.perceived_exertion
        : null,
    avgHeartRate:
      typeof raw.average_heartrate === 'number' ? Math.round(raw.average_heartrate) : null,
    maxHeartRate:
      typeof raw.max_heartrate === 'number' ? Math.round(raw.max_heartrate) : null,
    sufferScore:
      typeof raw.suffer_score === 'number' ? Math.round(raw.suffer_score) : null,
  };
}

async function refreshAccessToken(
  session: StravaSessionData,
): Promise<StravaSessionData | null> {
  const { clientId, clientSecret } = getStravaConfig();
  const resp = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      refresh_token: session.refreshToken,
    }),
  });
  if (!resp.ok) return null;
  const data = (await resp.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_at?: number;
  };
  if (!data.access_token || !data.refresh_token || !data.expires_at) return null;
  return {
    ...session,
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: data.expires_at,
  };
}

export async function handleStravaStatus(req: IncomingMessage, res: ServerResponse) {
  const { configured } = getStravaConfig();
  const origin = getBaseOrigin(req);
  const callbackUrl = `${origin}/api/strava/callback`;
  const session = configured ? readSessionFromRequest(req) : null;

  sendJson(res, 200, {
    configured,
    connected: Boolean(session),
    athlete: session?.athlete ?? null,
    callbackUrl,
  });
}

export async function handleStravaAuth(req: IncomingMessage, res: ServerResponse) {
  const { clientId, configured } = getStravaConfig();
  if (!configured) {
    redirect(res, '/?strava_error=not_configured');
    return;
  }

  const origin = getBaseOrigin(req);
  const redirectUri = `${origin}/api/strava/callback`;
  const state = crypto.randomBytes(16).toString('hex');
  const secure = isHttpsRequest(req);

  appendSetCookie(
    res,
    buildCookieHeader(OAUTH_STATE_COOKIE_NAME, state, { maxAge: 600, secure }),
  );

  const authUrl = new URL('https://www.strava.com/oauth/authorize');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('approval_prompt', 'auto');
  authUrl.searchParams.set('scope', 'read,activity:read_all');
  authUrl.searchParams.set('state', state);

  redirect(res, authUrl.toString());
}

export async function handleStravaCallback(req: IncomingMessage, res: ServerResponse) {
  const { clientId, clientSecret, configured } = getStravaConfig();
  const secure = isHttpsRequest(req);

  if (!configured) {
    redirect(res, '/?strava_error=not_configured');
    return;
  }

  const params = getQueryParams(req);
  const error = params.get('error');
  const code = params.get('code');
  const state = params.get('state');
  const cookies = parseCookies(req);
  const savedState = cookies[OAUTH_STATE_COOKIE_NAME];

  // Clear state cookie
  appendSetCookie(
    res,
    buildCookieHeader(OAUTH_STATE_COOKIE_NAME, '', { maxAge: 0, secure }),
  );

  if (error) {
    redirect(res, `/?strava_error=${encodeURIComponent(error)}`);
    return;
  }

  if (!code || !state || !savedState || state !== savedState) {
    redirect(res, '/?strava_error=invalid_state');
    return;
  }

  try {
    const tokenResp = await fetch('https://www.strava.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenResp.ok) {
      redirect(res, '/?strava_error=token_exchange_failed');
      return;
    }

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_at?: number;
      athlete?: {
        id: number;
        firstname?: string;
        lastname?: string;
        profile?: string;
      };
    };

    if (!tokenData.access_token || !tokenData.refresh_token || !tokenData.expires_at) {
      redirect(res, '/?strava_error=invalid_token_response');
      return;
    }

    const sessionData: StravaSessionData = {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      expiresAt: tokenData.expires_at,
      athlete: {
        id: tokenData.athlete?.id ?? 0,
        firstname: tokenData.athlete?.firstname || 'Strava',
        lastname: tokenData.athlete?.lastname || 'Athlete',
        profile: tokenData.athlete?.profile,
      },
    };

    const encrypted = encryptJson(sessionData);
    appendSetCookie(
      res,
      buildCookieHeader(SESSION_COOKIE_NAME, encrypted, {
        maxAge: 60 * 60 * 24 * 30, // 30 days
        secure,
      }),
    );

    redirect(res, '/?strava=connected');
  } catch {
    redirect(res, '/?strava_error=network_error');
  }
}

export async function handleStravaActivities(req: IncomingMessage, res: ServerResponse) {
  const { configured } = getStravaConfig();
  if (!configured) {
    sendJson(res, 503, { error: 'Strava API credentials are not configured on the server.' });
    return;
  }

  let session = readSessionFromRequest(req);
  if (!session) {
    sendJson(res, 401, { error: 'Stravaと未連携です。再度ログインしてください。' });
    return;
  }

  const secure = isHttpsRequest(req);
  const nowSec = Math.floor(Date.now() / 1000);

  // Refresh token automatically if expiring within 2 minutes
  if (session.expiresAt - 120 <= nowSec) {
    const refreshed = await refreshAccessToken(session);
    if (!refreshed) {
      appendSetCookie(
        res,
        buildCookieHeader(SESSION_COOKIE_NAME, '', { maxAge: 0, secure }),
      );
      sendJson(res, 401, { error: 'Strava認証の有効期限が切れました。再度連携してください。' });
      return;
    }
    session = refreshed;
    appendSetCookie(
      res,
      buildCookieHeader(SESSION_COOKIE_NAME, encryptJson(session), {
        maxAge: 60 * 60 * 24 * 30,
        secure,
      }),
    );
  }

  const params = getQueryParams(req);
  const days = Math.min(180, Math.max(7, Number(params.get('days') || '45')));
  const afterParam = params.get('after');
  const afterEpoch =
    afterParam && Number.isFinite(Number(afterParam))
      ? Number(afterParam)
      : Math.floor(Date.now() / 1000) - days * 86_400;

  try {
    const allActivities: RawStravaActivity[] = [];
    // Fetch up to 3 pages (300 activities max) to safely cover 35-90+ days
    for (let page = 1; page <= 3; page++) {
      const apiUrl = new URL('https://www.strava.com/api/v3/athlete/activities');
      apiUrl.searchParams.set('after', String(afterEpoch));
      apiUrl.searchParams.set('per_page', '100');
      apiUrl.searchParams.set('page', String(page));

      const resp = await fetch(apiUrl.toString(), {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });

      if (resp.status === 401) {
        sendJson(res, 401, { error: 'Stravaのアクセス権限が無効です。再連携してください。' });
        return;
      }
      if (resp.status === 429) {
        sendJson(res, 429, { error: 'Strava APIのレート制限に達しました。15分ほど待ってから再試行してください。' });
        return;
      }
      if (!resp.ok) {
        sendJson(res, 502, { error: `Strava APIエラー (HTTP ${resp.status})` });
        return;
      }

      const batch = (await resp.json()) as RawStravaActivity[];
      allActivities.push(...batch);
      if (batch.length < 100) break;
    }

    sendJson(res, 200, {
      athlete: session.athlete,
      syncedAt: new Date().toISOString(),
      activities: allActivities.map(normalizeStravaActivity),
    });
  } catch {
    sendJson(res, 502, { error: 'Stravaサーバーへの接続に失敗しました。' });
  }
}

export async function handleStravaDisconnect(req: IncomingMessage, res: ServerResponse) {
  const secure = isHttpsRequest(req);
  const session = readSessionFromRequest(req);

  if (session?.accessToken) {
    try {
      await fetch('https://www.strava.com/oauth/deauthorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ access_token: session.accessToken }),
      });
    } catch {
      // Best-effort revocation
    }
  }

  appendSetCookie(
    res,
    buildCookieHeader(SESSION_COOKIE_NAME, '', { maxAge: 0, secure }),
  );
  sendJson(res, 200, { disconnected: true });
}
