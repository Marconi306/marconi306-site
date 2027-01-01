import { missingSides, parseStay } from '../../../checkin-app/validate.js';
import { currentRules, EDITABLE, loadContact, loadGuests } from '../../_lib/checkin-data.js';
import { accessSettings } from '../../_lib/checkin-access.js';
import { approveAutomatically, isLinked, MANUAL_REASONS } from '../../_lib/checkin-invite.js';
import { listDocuments } from '../../_lib/checkin-documents.js';
import { currentRegistration, extendSession } from '../../_lib/checkin-session.js';
import { notifyGuest, notifyOwner } from '../../_lib/checkin-notify.js';
import { audit, json } from '../../_lib/security.js';

export async function onRequestPost({ request, env, waitUntil }) {
  const registration = await currentRegistration(request, env);
  if (!registration) return json({ error: 'Sessione scaduta.', code: 'SESSION_EXPIRED' }, { status: 401 });
  if (!EDITABLE.includes(registration.status)) return json({ error: 'Registrazione già inviata.', code: 'NOT_EDITABLE' }, { status: 409 });
  const body = await request.json().catch(() => null) || {};
  const id = registration.id;

  // Il server ricontrolla tutto: la pagina non fa fede.
  const contact = await loadContact(env, registration);
  const stay = parseStay({ arrivalDate: registration.arrival_date, departureDate: registration.departure_date, guestsCount: registration.guests_count, ...contact, privacySeen: Boolean(registration.privacy_seen_at) },
    undefined, { linked: await isLinked(env, body.invite, registration.arrival_date, registration.departure_date) });
  if (Object.keys(stay.errors).length) return json({ code: 'INCOMPLETE', step: 'stay' }, { status: 422 });
  const guests = await loadGuests(env, id), documents = await listDocuments(env, id);
  for (let position = 1; position <= registration.guests_count; position += 1) {
    const guest = guests.find(item => item.position === position);
    if (missingSides(guest?.docType, documents.filter(item => item.position === position).map(item => item.side)).length) return json({ code: 'INCOMPLETE', step: 'documents' }, { status: 422 });
  }
  const rules = await currentRules(env);
  if (body.acceptRules !== true) return json({ code: 'INCOMPLETE', step: 'rules' }, { status: 422 });
  if (Number(body.rulesVersion) !== rules.version) return json({ code: 'RULES_CHANGED', rules }, { status: 409 });

  const again = registration.status === 'CHANGES_REQUESTED';
  const updated = await env.DB.prepare(`UPDATE checkin_registrations SET status='SUBMITTED', rules_version=?2, rules_accepted_at=datetime('now'),
    submitted_at=datetime('now'), review_message=NULL, updated_at=datetime('now') WHERE id=?1 AND status IN ('DRAFT','CHANGES_REQUESTED') RETURNING id`).bind(id, rules.version).first();
  if (!updated) return json({ error: 'Registrazione già inviata.', code: 'NOT_EDITABLE' }, { status: 409 });
  await audit(env, { actorType: 'GUEST', action: again ? 'CHECKIN_RESUBMITTED' : 'CHECKIN_SUBMITTED', targetType: 'REGISTRATION', targetId: id, details: { rulesVersion: rules.version } });

  // Se avete chiesto voi un'integrazione, la controllate voi.
  const tried = !again && (await accessSettings(env)).automatic, reason = tried ? await approveAutomatically(env, registration, body.invite) : null, automatic = tried && !reason;
  if (tried) await audit(env, { actorType: 'SYSTEM', action: automatic ? 'CHECKIN_AUTO_APPROVED' : 'CHECKIN_NOT_AUTOMATIC', targetType: 'REGISTRATION', targetId: id, details: reason ? { reason } : undefined });

  const origin = new URL(request.url).origin;
  waitUntil(Promise.all([notifyGuest(env, registration, automatic ? 'APPROVED' : 'SUBMITTED', origin), notifyOwner(env, registration, again, origin, automatic, MANUAL_REASONS[reason])]));
  return json({ success: true }, { headers: { 'Set-Cookie': await extendSession(request, env, registration.departure_date) } });
}
