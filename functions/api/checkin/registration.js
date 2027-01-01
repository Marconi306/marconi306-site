import { DOC_TYPES, parseGuest, parseStay } from '../../../checkin-app/validate.js';
import { contactContext, currentRules, EDITABLE, guestContext, loadContact, loadGuests, PRIVACY_VERSION } from '../../_lib/checkin-data.js';
import { isLinked } from '../../_lib/checkin-invite.js';
import { listDocuments, removeDocuments } from '../../_lib/checkin-documents.js';
import { currentRegistration, publicView } from '../../_lib/checkin-session.js';
import { encryptJson } from '../../_lib/crypto.js';
import { hmac, json } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB || !env.DATA_KEY) return json({ error: 'Servizio non disponibile.', code: 'NOT_CONFIGURED' }, { status: 503 });
  const registration = await currentRegistration(request, env);
  const rules = await currentRules(env);
  if (!registration) return json({ registration: null, rules });
  const contact = await loadContact(env, registration);
  const view = { ...publicView(registration), contactBy: contact.contactBy, message: registration.review_message, submittedAt: registration.submitted_at };
  // Dopo l'invio i dati personali non tornano più al dispositivo.
  if (EDITABLE.includes(registration.status)) {
    view.name = contact.name;
    view.email = contact.email;
    view.phone = contact.phone;
    view.privacySeen = Boolean(registration.privacy_seen_at);
    view.guests = await loadGuests(env, registration.id);
    view.documents = await listDocuments(env, registration.id);
  }
  return json({ registration: view, rules });
}

export async function onRequestPut({ request, env }) {
  const registration = await currentRegistration(request, env);
  if (!registration) return json({ error: 'Sessione scaduta.', code: 'SESSION_EXPIRED' }, { status: 401 });
  if (!EDITABLE.includes(registration.status)) return json({ error: 'Registrazione già inviata.', code: 'NOT_EDITABLE' }, { status: 409 });
  const body = await request.json().catch(() => null) || {};
  const id = registration.id;
  const guard = "status IN ('DRAFT','CHANGES_REQUESTED')";

  if (body.stay) {
    const { value, errors } = parseStay(body.stay, undefined, { linked: await isLinked(env, body.invite, body.stay.arrivalDate, body.stay.departureDate) });
    if (Object.keys(errors).length) return json({ errors, code: 'VALIDATION' }, { status: 422 });
    const statements = [
      env.DB.prepare(`UPDATE checkin_registrations SET arrival_date=?2, departure_date=?3, guests_count=?4, contact_enc=?5, email_hash=?6, locale=?7,
        privacy_version=?8, privacy_seen_at=CASE WHEN privacy_version=?8 THEN privacy_seen_at ELSE datetime('now') END, updated_at=datetime('now') WHERE id=?1 AND ${guard}`)
        .bind(id, value.arrivalDate, value.departureDate, value.guestsCount, await encryptJson(env, { name: value.name, email: value.email, phone: value.phone, contactBy: value.contactBy }, contactContext(id)),
          value.email ? await hmac(env.AUTH_PEPPER, `email:${value.email}`) : null, body.locale === 'en' ? 'en' : 'it', PRIVACY_VERSION)
    ];
    if (value.guestsCount === 1) await removeDocuments(env, id, 2);
    if (value.guestsCount === 1) statements.push(env.DB.prepare('DELETE FROM checkin_guests WHERE registration_id=?1 AND position=2').bind(id));
    await env.DB.batch(statements);
    return json({ success: true });
  }

  const position = Number(body.guest?.position);
  if (![1, 2].includes(position) || position > (registration.guests_count || 0)) return json({ error: 'Richiesta non valida.', code: 'BAD_REQUEST' }, { status: 400 });
  if (body.guest.docType !== undefined) {
    if (!DOC_TYPES.includes(body.guest.docType)) return json({ errors: { docType: 'REQUIRED' }, code: 'VALIDATION' }, { status: 422 });
    // Il passaporto non ha retro: l'immagine superflua non va conservata.
    if (body.guest.docType === 'PASSPORT') await removeDocuments(env, id, position, ['BACK']);
    await env.DB.prepare('INSERT INTO checkin_guests (registration_id, position, doc_type) VALUES (?1,?2,?3) ON CONFLICT(registration_id, position) DO UPDATE SET doc_type=?3').bind(id, position, body.guest.docType).run();
  }
  if (body.guest.data) {
    const { value, errors } = parseGuest(body.guest.data);
    if (Object.keys(errors).length) return json({ errors, code: 'VALIDATION' }, { status: 422 });
    await env.DB.prepare('INSERT INTO checkin_guests (registration_id, position, data_enc) VALUES (?1,?2,?3) ON CONFLICT(registration_id, position) DO UPDATE SET data_enc=?3')
      .bind(id, position, await encryptJson(env, value, guestContext(id, position))).run();
  }
  await env.DB.prepare("UPDATE checkin_registrations SET updated_at=datetime('now') WHERE id=?1").bind(id).run();
  return json({ success: true });
}
