// Foto della guida caricate dai proprietari: archivio privato, mai un indirizzo pubblico.
const NAME = /^foto-[0-9a-f-]{36}\.jpg$/;
const PREFIX = 'guide/';
export const MAX_PHOTO = 4 * 1024 * 1024;

export async function savePhoto(env, bytes) {
  const name = `foto-${crypto.randomUUID()}.jpg`;
  await env.DOCS.put(PREFIX + name, bytes, { httpMetadata: { contentType: 'image/jpeg' } });
  return name;
}

export async function photoResponse(env, name) {
  const object = NAME.test(name || '') ? await env.DOCS.get(PREFIX + name) : null;
  if (!object) return Response.json({ code: 'NOT_FOUND' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(object.body, { headers: {
    'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Disposition': 'inline'
  } });
}

// Elimina subito le foto tolte dalla guida. Quelle caricate da meno di un giorno e mai salvate restano: qualcuno potrebbe averle ancora aperte.
export async function removeUnusedPhotos(env, sections, before = []) {
  const keys = list => new Set(list.flatMap(section => section.items).map(item => PREFIX + item.photo)), used = keys(sections), removed = keys(before), limit = Date.now() - 86400000, unused = [];
  let cursor;
  do {
    const page = await env.DOCS.list({ prefix: PREFIX, cursor });
    unused.push(...page.objects.filter(item => !used.has(item.key) && (removed.has(item.key) || +new Date(item.uploaded || 0) < limit)).map(item => item.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  if (unused.length) await env.DOCS.delete(unused);
}
