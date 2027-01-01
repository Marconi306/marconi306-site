import { decryptJson } from './crypto.js';

export const PRIVACY_VERSION = '2027-01.4';
export const EDITABLE = ['DRAFT', 'CHANGES_REQUESTED'];
export const guestContext = (id, position) => `guest:${id}:${position}`;
export const contactContext = id => `contact:${id}`;

export async function currentRules(env) {
  const row = await env.DB.prepare('SELECT version, content, published_at FROM house_rules ORDER BY version DESC LIMIT 1').first();
  return row ? { version: row.version, sections: JSON.parse(row.content), publishedAt: row.published_at } : null;
}

export async function loadGuests(env, id) {
  const { results } = await env.DB.prepare('SELECT position, doc_type, data_enc FROM checkin_guests WHERE registration_id = ?1 ORDER BY position').bind(id).all();
  return Promise.all(results.map(async row => ({
    position: row.position, docType: row.doc_type, data: await decryptJson(env, row.data_enc, guestContext(id, row.position))
  })));
}

export async function loadContact(env, registration) {
  return { name: '', email: '', phone: '', contactBy: null, ...await decryptJson(env, registration.contact_enc, contactContext(registration.id)) };
}
export const loadEmail = async (env, registration) => (await loadContact(env, registration)).email;
