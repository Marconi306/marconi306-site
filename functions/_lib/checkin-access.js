import { decryptJson, encryptJson } from './crypto.js';

// Il codice della cassetta e la password Wi-Fi esistono solo nel database, cifrati con DATA_KEY.
const CONTEXT = 'settings:access';
export const VIDEO_LANGS = ['it', 'en'];

// Ora italiana come testo ordinabile: AAAA-MM-GGTHH:MM.
export const romeNow = (moment = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(moment).replace(' ', 'T');

export async function readSetting(env, key) {
  const row = await env.DB.prepare('SELECT value FROM checkin_settings WHERE key=?1').bind(key).first();
  return row ? JSON.parse(row.value) : null;
}
export function writeSetting(env, key, value, adminId) {
  return env.DB.prepare("INSERT INTO checkin_settings (key, value, updated_by) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value=?2, updated_by=?3, updated_at=datetime('now')")
    .bind(key, JSON.stringify(value), adminId).run();
}

export const accessSettings = async env => ({ opens: '15:00', closes: '11:00', automatic: true, codeChangedAt: null, secret: null, ...await readSetting(env, 'access') });
export const readSecrets = async (env, settings) => ({ code: '', wifiName: 'Marconi306', wifiPassword: '', ...await decryptJson(env, settings.secret, CONTEXT) });
export const sealSecrets = (env, secrets) => encryptJson(env, secrets, CONTEXT);

export const accessWindow = (registration, settings) => ({
  from: registration.access_from || `${registration.arrival_date}T${settings.opens}`,
  until: registration.access_until || `${registration.departure_date}T${settings.closes}`
});

// Unica regola di apertura: approvazione + orario, e anche riconoscimento dal vivo se lo sblocco automatico è spento. Vale per codice, chiavi, video e Wi-Fi.
export function accessState(registration, settings, now = romeNow()) {
  if (registration?.status !== 'APPROVED') return 'NONE';
  const { from, until } = accessWindow(registration, settings);
  if (now >= until) return 'ENDED';
  if (!settings.automatic && !registration.identity_verified_at) return 'IDENTITY';
  return now < from ? 'SCHEDULED' : 'OPEN';
}

export async function availableVideos(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM checkin_settings WHERE key IN ('video_it','video_en')").all();
  return Object.fromEntries(results.map(row => [row.key.slice(6), JSON.parse(row.value)]));
}

// Risposte parziali: senza, iPhone e iPad non riproducono i video.
export async function videoResponse(request, env, lang) {
  const video = VIDEO_LANGS.includes(lang) && await readSetting(env, `video_${lang}`);
  if (!video) return Response.json({ code: 'NOT_FOUND' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Disposition': 'inline' };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
  let start = 0, end = video.size - 1;
  if (range && (range[1] || range[2])) {
    if (range[1]) { start = Number(range[1]); if (range[2]) end = Math.min(end, Number(range[2])); } else start = Math.max(0, video.size - Number(range[2]));
    if (start > end) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${video.size}` } });
  }
  const partial = Boolean(range && (range[1] || range[2])), length = end - start + 1;
  const object = await env.DOCS.get(video.key, { range: { offset: start, length } });
  if (!object) return Response.json({ code: 'NOT_FOUND' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(object.body, { status: partial ? 206 : 200, headers: { ...headers, 'Content-Length': String(length), ...(partial ? { 'Content-Range': `bytes ${start}-${end}/${video.size}` } : {}) } });
}
