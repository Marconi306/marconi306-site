import { contactContext, loadContact } from './checkin-data.js';
import { encryptJson } from './crypto.js';
import { audit } from './security.js';

// Elimina tutte le immagini di una registrazione, compresi eventuali file rimasti fuori elenco.
export async function wipeDocuments(env, id) {
  const keys = [];
  let cursor;
  do {
    const page = await env.DOCS.list({ prefix: `checkin/${id}/`, cursor });
    keys.push(...page.objects.map(item => item.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  if (keys.length) await env.DOCS.delete(keys);
  await env.DB.prepare('DELETE FROM checkin_documents WHERE registration_id=?1').bind(id).run();
  return keys.length;
}

// Dopo la ricevuta Alloggiati: via immagini e dati anagrafici, restano solo i contatti fino alla partenza.
export async function wipeIdentityData(env, id) {
  await wipeDocuments(env, id);
  const row = await env.DB.prepare('SELECT id, contact_enc FROM checkin_registrations WHERE id=?1').bind(id).first(), contact = row?.contact_enc && await loadContact(env, row);
  if (contact?.name) await env.DB.prepare('UPDATE checkin_registrations SET contact_enc=?2 WHERE id=?1').bind(id, await encryptJson(env, { ...contact, name: '' }, contactContext(id))).run();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM checkin_guests WHERE registration_id=?1').bind(id),
    env.DB.prepare("UPDATE checkin_registrations SET data_deleted_at=datetime('now') WHERE id=?1").bind(id)
  ]);
}

// Chiusura completa: restano solo date, esito e riferimento della ricevuta.
export async function closeRegistration(env, id) {
  await wipeIdentityData(env, id);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM checkin_tokens WHERE registration_id=?1').bind(id),
    env.DB.prepare("UPDATE checkin_registrations SET status='CLOSED', contact_enc=NULL, email_hash=NULL, review_message=NULL, updated_at=datetime('now') WHERE id=?1").bind(id)
  ]);
}

// Eliminazione definitiva: non resta nulla, nemmeno la riga nell'elenco.
export async function deleteRegistration(env, id) {
  await wipeDocuments(env, id);
  await env.DB.batch([...['checkin_guests', 'checkin_tokens'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE registration_id=?1`).bind(id)),
    env.DB.prepare('DELETE FROM checkin_registrations WHERE id=?1').bind(id)]);
}

// Tempi dichiarati nell'informativa. Gira a ogni apertura della dashboard e a ogni nuovo check-in;
// in produzione serve anche l'esecuzione giornaliera programmata (fase 6).
export async function purgeExpired(env) {
  const find = async where => (await env.DB.prepare(`SELECT id FROM checkin_registrations WHERE ${where} LIMIT 25`).all()).results.map(row => row.id);

  for (const id of await find("status='DRAFT' AND updated_at < datetime('now','-7 days')")) {
    await deleteRegistration(env, id);
    await audit(env, { actorType: 'SYSTEM', action: 'DRAFT_EXPIRED', targetType: 'REGISTRATION', targetId: id });
  }
  for (const id of await find("arrival_date < date('now','-3 days') AND id IN (SELECT registration_id FROM checkin_documents)")) {
    await wipeDocuments(env, id);
    await audit(env, { actorType: 'SYSTEM', action: 'DOCUMENTS_EXPIRED', targetType: 'REGISTRATION', targetId: id });
  }
  for (const id of await find("status<>'CLOSED' AND departure_date < date('now','-7 days')")) {
    await closeRegistration(env, id);
    await audit(env, { actorType: 'SYSTEM', action: 'CHECKIN_EXPIRED', targetType: 'REGISTRATION', targetId: id });
  }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM checkin_tokens WHERE expires_at < datetime('now')"),
    env.DB.prepare("DELETE FROM rate_limits WHERE expires_at < CAST(strftime('%s','now') AS INTEGER)")
  ]);
}
