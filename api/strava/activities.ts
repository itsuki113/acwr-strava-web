import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleStravaActivities } from '../../server/strava/handlers.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleStravaActivities(req, res);
}
