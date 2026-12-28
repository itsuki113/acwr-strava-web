import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleStravaStatus } from '../../server/strava/handlers.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleStravaStatus(req, res);
}
