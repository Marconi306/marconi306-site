import { accessSettings, accessState, readSetting } from '../../_lib/checkin-access.js';
import { photoResponse } from '../../_lib/checkin-photos.js';
import { currentRegistration } from '../../_lib/checkin-session.js';
import { json } from '../../_lib/security.js';

// Stesse regole del testo: le foto delle voci riservate si vedono solo ad accesso aperto, quelle nascoste mai.
export async function onRequestGet({ request, env }) {
  if (!env.DOCS) return json({ code: 'NOT_CONFIGURED' }, { status: 503 });
  const registration = await currentRegistration(request, env);
  if (!registration) return json({ code: 'SESSION_EXPIRED' }, { status: 401 });
  const state = accessState(registration, await accessSettings(env)), name = new URL(request.url).searchParams.get('name');
  const guide = state === 'NONE' ? null : await readSetting(env, 'guide');
  const allowed = guide?.sections.some(section => (section.kind !== 'ACCESS' || state === 'OPEN') && section.items.some(item => item.visible && item.photo === name));
  return allowed ? photoResponse(env, name) : json({ code: 'NOT_AVAILABLE' }, { status: 403 });
}
