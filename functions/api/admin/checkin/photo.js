import { unauthorized, verifyAdmin } from '../../../_lib/admin-auth.js';
import { jpegSize } from '../../../_lib/checkin-documents.js';
import { MAX_PHOTO, photoResponse, savePhoto } from '../../../_lib/checkin-photos.js';
import { json } from '../../../_lib/security.js';

const fail = (error, status) => json({ error }, { status });

export async function onRequestGet({ request, env }) {
  if (!await verifyAdmin(request, env)) return unauthorized();
  if (!env.DOCS) return fail('Archivio non configurato.', 503);
  return photoResponse(env, new URL(request.url).searchParams.get('name'));
}

// La dashboard rimpicciolisce la foto e la converte in JPEG prima di inviarla.
export async function onRequestPut({ request, env }) {
  if (!await verifyAdmin(request, env)) return unauthorized();
  if (!env.DOCS) return fail('Archivio non configurato.', 503);
  if (Number(request.headers.get('Content-Length') || 0) > MAX_PHOTO) return fail('La foto è troppo grande.', 413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_PHOTO) return fail('La foto è troppo grande.', 413);
  if (!jpegSize(bytes)) return fail('Questa foto non è leggibile: prova con un file JPG o PNG.', 415);
  return json({ photo: await savePhoto(env, bytes) });
}
