import { EDITABLE } from '../../_lib/checkin-data.js';
import { imageResponse, jpegSize, MAX_BYTES, readDocumentBytes, removeDocuments, saveDocument, SIDES } from '../../_lib/checkin-documents.js';
import { currentRegistration } from '../../_lib/checkin-session.js';
import { json, withinLimit } from '../../_lib/security.js';

async function prepare(request, env) {
  if (!env.DOCS || !env.DATA_KEY) return { stop: json({ code: 'NOT_CONFIGURED' }, { status: 503 }) };
  const registration = await currentRegistration(request, env);
  if (!registration) return { stop: json({ code: 'SESSION_EXPIRED' }, { status: 401 }) };
  // Dopo l'invio l'ospite non può più rileggere né cambiare i documenti.
  if (!EDITABLE.includes(registration.status)) return { stop: json({ code: 'NOT_EDITABLE' }, { status: 409 }) };
  const query = new URL(request.url).searchParams, position = Number(query.get('position')), side = query.get('side');
  if (![1, 2].includes(position) || position > (registration.guests_count || 0) || !SIDES.includes(side)) return { stop: json({ code: 'BAD_REQUEST' }, { status: 400 }) };
  return { id: registration.id, position, side };
}

export async function onRequestGet({ request, env }) {
  const { stop, id, position, side } = await prepare(request, env);
  if (stop) return stop;
  const bytes = await readDocumentBytes(env, id, position, side);
  return bytes ? imageResponse(bytes) : json({ code: 'NOT_FOUND' }, { status: 404 });
}

export async function onRequestPut({ request, env }) {
  const { stop, id, position, side } = await prepare(request, env);
  if (stop) return stop;
  if (!await withinLimit(env, 'upload', id, 60, 3600)) return json({ code: 'RATE_LIMITED' }, { status: 429 });
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BYTES) return json({ code: 'FILE_TOO_BIG' }, { status: 413 });
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_BYTES) return json({ code: 'FILE_TOO_BIG' }, { status: 413 });
  const size = jpegSize(bytes);
  if (!size) return json({ code: 'FILE_TYPE' }, { status: 415 });
  if (Math.min(size.width, size.height) < 300 || Math.max(size.width, size.height) > 5000) return json({ code: 'IMAGE_SIZE' }, { status: 422 });
  if (!await saveDocument(env, id, position, side, bytes)) return json({ code: 'NOT_EDITABLE' }, { status: 409 });
  await env.DB.prepare("UPDATE checkin_registrations SET updated_at=datetime('now') WHERE id=?1").bind(id).run();
  return json({ success: true });
}

export async function onRequestDelete({ request, env }) {
  const { stop, id, position, side } = await prepare(request, env);
  if (stop) return stop;
  await removeDocuments(env, id, position, [side]);
  return json({ success: true });
}
