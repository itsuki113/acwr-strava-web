import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleStravaCallback } from '../../server/strava/handlers.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleStravaCallback(req, res);
}
