import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleStravaAuth } from '../../server/strava/handlers.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleStravaAuth(req, res);
}
