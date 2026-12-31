import { unauthorized, verifyAdmin } from '../../../_lib/admin-auth.js';
import { readSetting, VIDEO_LANGS, videoResponse, writeSetting } from '../../../_lib/checkin-access.js';
import { audit, json, sqlTime } from '../../../_lib/security.js';

const MAX_VIDEO = 90 * 1024 * 1024; // Cloudflare accetta richieste fino a 100 MB
const fail = (error, status = 422) => json({ error }, { status });

async function prepare(request, env) {
  const admin = await verifyAdmin(request, env);
  if (!admin) return { stop: unauthorized() };
  if (!env.DOCS) return { stop: fail('Archivio non configurato.', 503) };
  const lang = new URL(request.url).searchParams.get('lang');
  return VIDEO_LANGS.includes(lang) ? { admin, lang } : { stop: fail('Lingua non valida.', 400) };
}

export async function onRequestGet({ request, env }) {
  const { stop, lang } = await prepare(request, env);
  return stop || videoResponse(request, env, lang);
}

export async function onRequestPut({ request, env }) {
  const { stop, admin, lang } = await prepare(request, env);
  if (stop) return stop;
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (!declared || !request.body) return fail('Video mancante.', 400);
  if (declared > MAX_VIDEO) return fail('Il video supera 90 MB: riducilo e riprova.', 413);
  // Il file passa direttamente all'archivio privato, senza essere tenuto in memoria.
  const key = `video/${lang}/${crypto.randomUUID()}`;
  await env.DOCS.put(key, request.body, { httpMetadata: { contentType: 'video/mp4' } });
  const start = await env.DOCS.get(key, { range: { offset: 0, length: 12 } });
  const head = start ? new TextDecoder('latin1').decode(await start.arrayBuffer()) : '';
  if (head.slice(4, 8) !== 'ftyp' || head.slice(8, 12) === 'qt  ' || start.size > MAX_VIDEO) {
    await env.DOCS.delete(key);
    return fail('Serve un video MP4 (H.264), leggibile da tutti i telefoni.', 415);
  }
  const old = await readSetting(env, `video_${lang}`);
  await writeSetting(env, `video_${lang}`, { key, size: start.size, uploadedAt: sqlTime() }, admin.id);
  if (old) await env.DOCS.delete(old.key);
  await audit(env, { actorId: admin.id, action: 'VIDEO_UPDATED', targetType: 'SETTINGS', details: { lang } });
  return json({ success: true });
}

export async function onRequestDelete({ request, env }) {
  const { stop, admin, lang } = await prepare(request, env);
  if (stop) return stop;
  const old = await readSetting(env, `video_${lang}`);
  if (old) {
    await env.DOCS.delete(old.key);
    await env.DB.prepare('DELETE FROM checkin_settings WHERE key=?1').bind(`video_${lang}`).run();
    await audit(env, { actorId: admin.id, action: 'VIDEO_REMOVED', targetType: 'SETTINGS', details: { lang } });
  }
  return json({ success: true });
}
