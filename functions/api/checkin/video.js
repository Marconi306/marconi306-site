import { accessSettings, accessState, videoResponse } from '../../_lib/checkin-access.js';
import { currentRegistration } from '../../_lib/checkin-session.js';
import { json } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!env.DOCS) return json({ code: 'NOT_CONFIGURED' }, { status: 503 });
  const registration = await currentRegistration(request, env);
  if (!registration) return json({ code: 'SESSION_EXPIRED' }, { status: 401 });
  if (accessState(registration, await accessSettings(env)) !== 'OPEN') return json({ code: 'NOT_AVAILABLE' }, { status: 403 });
  return videoResponse(request, env, new URL(request.url).searchParams.get('lang'));
}
