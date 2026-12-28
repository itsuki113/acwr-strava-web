import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import {
  handleStravaActivities,
  handleStravaAuth,
  handleStravaCallback,
  handleStravaDisconnect,
  handleStravaStatus,
} from './server/strava/handlers.js';

function getLanIpv4Addresses(): string[] {
  const ifaces = os.networkInterfaces();
  const preferred: string[] = [];
  const others: string[] = [];

  for (const [name, entries] of Object.entries(ifaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family !== 'IPv4' || info.internal) continue;
      if (info.address.startsWith('169.254.')) continue;
      if (/wi-fi|wifi|wlan|ethernet|en0/i.test(name) || info.address.startsWith('192.168.')) {
        preferred.push(info.address);
      } else {
        others.push(info.address);
      }
    }
  }
  return [...new Set([...preferred, ...others])];
}

function localStravaApiPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'local-strava-api',
    configureServer(server) {
      for (const key of ['STRAVA_CLIENT_ID', 'STRAVA_CLIENT_SECRET', 'SESSION_SECRET', 'APP_URL']) {
        if (env[key] && !process.env[key]) {
          process.env[key] = env[key];
        }
      }

      server.middlewares.use((req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        if (pathname === '/api/strava/status') {
          void handleStravaStatus(req, res);
          return;
        }
        if (pathname === '/api/strava/auth') {
          void handleStravaAuth(req, res);
          return;
        }
        if (pathname === '/api/strava/callback') {
          void handleStravaCallback(req, res);
          return;
        }
        if (pathname === '/api/strava/activities') {
          void handleStravaActivities(req, res);
          return;
        }
        if (pathname === '/api/strava/disconnect') {
          void handleStravaDisconnect(req, res);
          return;
        }
        next();
      });
    },
  };
}

/**
 * Local dev-server bridge exposing:
 *  - GET/POST /api/state           : shared PC <-> smartphone state persistence (data/app-state.json)
 *  - GET      /api/network-info    : LAN IPv4 URLs for smartphone QR code access
 *  - GET/POST /api/coros-activities: reads/writes data/coros-activities.json
 *  - POST     /api/coros-sync-now  : runs scripts/coros-mcp-sync.mjs live via coros-mcp CLI
 */
function corosAndMobileBridgePlugin(): Plugin {
  const corosDataPath = path.resolve(process.cwd(), 'data', 'coros-activities.json');
  const appStatePath = path.resolve(process.cwd(), 'data', 'app-state.json');
  const scriptPath = path.resolve(process.cwd(), 'scripts', 'coros-mcp-sync.mjs');

  return {
    name: 'coros-and-mobile-bridge',
    configureServer(server) {
      server.middlewares.use('/api/network-info', (req, res) => {
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const hostHeader = req.headers.host || 'localhost:5173';
        const portMatch = hostHeader.match(/:(\d+)$/);
        const port = portMatch ? Number(portMatch[1]) : 5173;
        const ips = getLanIpv4Addresses();
        const urls = ips.map((ip) => `http://${ip}:${port}`);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ port, ips, urls }));
      });

      server.middlewares.use('/api/state', (req, res) => {
        if (req.method === 'GET') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          if (!fs.existsSync(appStatePath)) {
            res.statusCode = 200;
            res.end(JSON.stringify({ exists: false }));
            return;
          }
          try {
            const raw = fs.readFileSync(appStatePath, 'utf-8');
            res.statusCode = 200;
            res.end(raw);
          } catch (err) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: String(err) }));
          }
          return;
        }

        if (req.method === 'POST') {
          let body = '';
          req.on('data', (chunk) => {
            body += String(chunk);
          });
          req.on('end', () => {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            try {
              const parsed = JSON.parse(body);
              const payload = {
                exists: true,
                updatedAt: parsed.updatedAt || new Date().toISOString(),
                sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
                hrProfile: parsed.hrProfile ?? null,
              };
              fs.mkdirSync(path.dirname(appStatePath), { recursive: true });
              fs.writeFileSync(appStatePath, JSON.stringify(payload, null, 2), 'utf-8');
              res.statusCode = 200;
              res.end(JSON.stringify({ ok: true, updatedAt: payload.updatedAt }));
            } catch (err) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: String(err) }));
            }
          });
          return;
        }

        res.statusCode = 405;
        res.end();
      });

      server.middlewares.use('/api/coros-activities', (req, res) => {
        if (req.method === 'GET') {
          if (!fs.existsSync(corosDataPath)) {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(JSON.stringify({ exists: false, syncedAt: null, activities: [] }));
            return;
          }
          try {
            const raw = fs.readFileSync(corosDataPath, 'utf-8');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(raw);
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: String(err) }));
          }
          return;
        }

        if (req.method === 'POST') {
          let body = '';
          req.on('data', (chunk) => {
            body += String(chunk);
          });
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body);
              fs.mkdirSync(path.dirname(corosDataPath), { recursive: true });
              fs.writeFileSync(corosDataPath, JSON.stringify(parsed, null, 2), 'utf-8');
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ ok: true }));
            } catch (err) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ error: String(err) }));
            }
          });
          return;
        }

        res.statusCode = 405;
        res.end();
      });

      server.middlewares.use('/api/coros-sync-now', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }

        let body = '';
        req.on('data', (chunk) => {
          body += String(chunk);
        });
        req.on('end', () => {
          let days = 40;
          try {
            const parsed = body ? JSON.parse(body) : {};
            if (typeof parsed.days === 'number' && parsed.days >= 1 && parsed.days <= 180) {
              days = Math.round(parsed.days);
            }
          } catch {
            // use default
          }

          const child = spawn(process.execPath, [scriptPath, '--days', String(days)], {
            cwd: process.cwd(),
            stdio: ['ignore', 'pipe', 'pipe'],
          });

          let stderr = '';
          child.stderr.on('data', (d) => {
            stderr += String(d);
          });

          child.on('close', (code) => {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            if (code !== 0 || !fs.existsSync(corosDataPath)) {
              res.statusCode = 500;
              res.end(JSON.stringify({ error: stderr.trim() || `Sync exited with code ${code}` }));
              return;
            }
            const raw = fs.readFileSync(corosDataPath, 'utf-8');
            res.statusCode = 200;
            res.end(raw);
          });
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: process.env.VITE_BASE_PATH || '/',
    plugins: [react(), tailwindcss(), localStravaApiPlugin(env), corosAndMobileBridgePlugin()],
    server: {
      host: true,
      port: 5173,
    },
    preview: {
      host: true,
      port: 4173,
    },
  };
});
