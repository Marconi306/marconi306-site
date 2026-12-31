import { unauthorized, verifyAdmin } from '../../../_lib/admin-auth.js';
import { readSetting } from '../../../_lib/checkin-access.js';
import { removeUnusedPhotos } from '../../../_lib/checkin-photos.js';
import { audit, json } from '../../../_lib/security.js';

const fail = (error, status = 422) => json({ error }, { status });
const text = (value, max) => String(value ?? '').replace(/\r/g, '').trim().slice(0, max);
// Posizione (percentuali) e ingrandimento della foto; se sono quelli normali non si salva nulla.
function cropOf(raw) {
  const number = (value, min, max, normal) => Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value * 100) / 100)) : normal;
  const crop = { x: number(raw?.x, 0, 100, 50), y: number(raw?.y, 0, 100, 50), zoom: number(raw?.zoom, 1, 3, 1) };
  return crop.x === 50 && crop.y === 50 && crop.zoom === 1 ? null : crop;
}
const KINDS = ['ARRIVAL', 'ACCESS', 'GUIDE'];

export async function onRequestGet({ request, env }) {
  if (!await verifyAdmin(request, env)) return unauthorized();
  return json({ guide: await readSetting(env, 'guide') });
}

export async function onRequestPost({ request, env }) {
  const admin = await verifyAdmin(request, env);
  if (!admin) return unauthorized();
  const guide = (await request.json().catch(() => null))?.guide || {};

  const contacts = (Array.isArray(guide.contacts) ? guide.contacts : []).map(item => ({ name: text(item?.name, 40), phone: text(item?.phone, 24) }));
  if (!contacts.length || contacts.length > 4 || contacts.some(item => !item.name || !/^\+\d[\d ]{7,20}$/.test(item.phone))) return fail('Controlla i contatti WhatsApp: nome e numero con prefisso internazionale, per esempio +39.');

  const list = Array.isArray(guide.sections) ? guide.sections : [];
  if (!list.length || list.length > 20) return fail('La guida deve avere da 1 a 20 sezioni.');
  const sections = [];
  for (const raw of list) {
    const section = { kind: KINDS.includes(raw?.kind) ? raw.kind : 'GUIDE', titleIt: text(raw?.titleIt, 80), titleEn: text(raw?.titleEn, 80), items: [] };
    if (!section.titleIt || !section.titleEn) return fail('Ogni sezione deve avere un titolo in italiano e in inglese.');
    if (!Array.isArray(raw.items) || raw.items.length > 30) return fail(`Troppe voci nella sezione «${section.titleIt}».`);
    for (const entry of raw.items) {
      const item = { titleIt: text(entry?.titleIt, 120), titleEn: text(entry?.titleEn, 120), textIt: text(entry?.textIt, 2000), textEn: text(entry?.textEn, 2000), photo: text(entry?.photo, 80), link: text(entry?.link, 500), visible: entry?.visible === true };
      if (!item.titleIt || !item.titleEn) return fail(`Manca un titolo nella sezione «${section.titleIt}».`);
      // Una voce visibile deve essere completa in entrambe le lingue.
      if (item.visible && (!item.textIt || !item.textEn)) return fail(`Completa il testo di «${item.titleIt}» in italiano e in inglese, oppure nascondi la voce.`);
      if (item.photo && !/^[\w-]+\.(jpe?g|png|webp)$/i.test(item.photo)) return fail('Foto non valida.');
      if (item.link && !(item.link.startsWith('https://') && URL.canParse(item.link))) return fail(`Il link di «${item.titleIt}» deve iniziare con https://`);
      const crop = item.photo && cropOf(entry.crop);
      if (crop) item.crop = crop;
      section.items.push(item);
    }
    sections.push(section);
  }

  const before = await readSetting(env, 'guide');
  // Se nel frattempo qualcun altro ha salvato, non si sovrascrive.
  const base = Number(guide.revision), saved = await env.DB.prepare("UPDATE checkin_settings SET value=?1, updated_by=?2, updated_at=datetime('now') WHERE key='guide' AND json_extract(value,'$.revision')=?3 RETURNING key")
    .bind(JSON.stringify({ revision: base + 1, contacts, sections }), admin.id, base).first();
  if (!saved) return fail('La guida è stata aggiornata da un’altra persona. Riapri la finestra.', 409);
  await audit(env, { actorId: admin.id, action: 'GUIDE_UPDATED', targetType: 'SETTINGS' });
  // La guida è già salvata: un problema nella pulizia non deve sembrare un errore.
  if (env.DOCS) try { await removeUnusedPhotos(env, sections, before.sections); } catch (error) { console.error('Guide photo cleanup error', error?.message); }
  return json({ success: true });
}
