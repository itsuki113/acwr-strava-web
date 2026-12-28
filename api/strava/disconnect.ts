import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleStravaDisconnect } from '../../server/strava/handlers.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleStravaDisconnect(req, res);
}
