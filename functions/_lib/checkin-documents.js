import { decryptBytes, encryptBytes } from './crypto.js';

export const MAX_BYTES = 4 * 1024 * 1024;
export const SIDES = ['FRONT', 'BACK', 'BOTH'];

// Accetta solo JPEG strutturalmente validi: la pagina converte prima ogni altro formato.
export function jpegSize(bytes) {
  const n = bytes.length;
  if (n < 1000 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[n - 2] !== 0xff || bytes[n - 1] !== 0xd9) return null;
  let i = 2;
  while (i + 9 < n) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    if (marker === 0xff) { i += 1; continue; }
    if (marker === 0xda) return null;
    const length = bytes[i + 2] << 8 | bytes[i + 3];
    if (length < 2) return null;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: bytes[i + 5] << 8 | bytes[i + 6], width: bytes[i + 7] << 8 | bytes[i + 8] };
    }
    i += 2 + length;
  }
  return null;
}

export async function listDocuments(env, id) {
  const { results } = await env.DB.prepare('SELECT position, side FROM checkin_documents WHERE registration_id=?1 ORDER BY position, side DESC').bind(id).all();
  return results;
}

export async function removeDocuments(env, id, position = null, sides = SIDES) {
  const marks = sides.map((_, i) => `?${i + 3}`).join(',');
  const { results } = await env.DB.prepare(`SELECT object_key FROM checkin_documents WHERE registration_id=?1 AND (?2 IS NULL OR position=?2) AND side IN (${marks})`).bind(id, position, ...sides).all();
  if (!results.length) return 0;
  // Prima l'archivio, poi l'elenco: se qualcosa si interrompe, la cancellazione si può ripetere.
  await env.DOCS.delete(results.map(row => row.object_key));
  await env.DB.batch(results.map(row => env.DB.prepare('DELETE FROM checkin_documents WHERE object_key=?1').bind(row.object_key)));
  return results.length;
}

export async function saveDocument(env, id, position, side, bytes) {
  const key = `checkin/${id}/${crypto.randomUUID()}`;
  await env.DOCS.put(key, await encryptBytes(env, bytes, `doc:${id}:${position}:${side}:${key}`));
  const old = await env.DB.prepare('SELECT object_key FROM checkin_documents WHERE registration_id=?1 AND position=?2 AND side=?3').bind(id, position, side).first();
  const saved = await env.DB.prepare(`INSERT INTO checkin_documents (registration_id, position, side, object_key, size)
    SELECT id, ?2, ?3, ?4, ?5 FROM checkin_registrations WHERE id=?1 AND status IN ('DRAFT','CHANGES_REQUESTED') AND guests_count >= ?2
    ON CONFLICT(registration_id, position, side) DO UPDATE SET object_key=?4, size=?5, created_at=datetime('now') RETURNING side`)
    .bind(id, position, side, key, bytes.length).first();
  if (!saved) { await env.DOCS.delete(key); return false; }
  if (old) await env.DOCS.delete(old.object_key);
  await removeDocuments(env, id, position, side === 'BOTH' ? ['FRONT', 'BACK'] : ['BOTH']);
  return true;
}

export async function readDocumentBytes(env, id, position, side) {
  const row = await env.DB.prepare('SELECT object_key FROM checkin_documents WHERE registration_id=?1 AND position=?2 AND side=?3').bind(id, position, side).first();
  const object = row && await env.DOCS.get(row.object_key);
  return object ? decryptBytes(env, await object.arrayBuffer(), `doc:${id}:${position}:${side}:${row.object_key}`) : null;
}

export function imageResponse(bytes, filename = '') {
  return new Response(bytes, { headers: {
    'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Disposition': filename ? `attachment; filename="${filename}"` : 'inline'
  } });
}
