import { unauthorized, verifyAdmin } from '../../../_lib/admin-auth.js';
import { fetchIcalRanges } from '../../../_lib/booking.js';
import { loadContact, loadGuests } from '../../../_lib/checkin-data.js';
import { accessSettings, accessState, accessWindow, readSecrets } from '../../../_lib/checkin-access.js';
import { MANUAL_REASONS } from '../../../_lib/checkin-invite.js';
import { listDocuments } from '../../../_lib/checkin-documents.js';
import { notifyGuest } from '../../../_lib/checkin-notify.js';
import { deleteRegistration, purgeExpired, wipeIdentityData } from '../../../_lib/checkin-retention.js';
import { audit, json } from '../../../_lib/security.js';

const METHODS = ['CAMERA', 'VIDEO_CALL', 'IN_PERSON'];
const fail = (error, status = 400) => json({ error }, { status });
const text = (value, max) => String(value ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
const get = (env, id) => env.DB.prepare('SELECT * FROM checkin_registrations WHERE id=?1').bind(String(id || '')).first();

const summary = r => ({
  id: r.id, status: r.status, locale: r.locale, arrivalDate: r.arrival_date, departureDate: r.departure_date, guestsCount: r.guests_count,
  submittedAt: r.submitted_at, updatedAt: r.updated_at, bookingId: r.booking_id, identityVerifiedAt: r.identity_verified_at, identityMethod: r.identity_method,
  receipt: r.alloggiati_receipt, receiptAt: r.alloggiati_sent_at, dataDeletedAt: r.data_deleted_at
});

async function list(env) {
  await purgeExpired(env).catch(error => console.error('Purge error', error?.message));
  const { results } = await env.DB.prepare(`SELECT * FROM checkin_registrations WHERE status<>'DRAFT' OR arrival_date IS NOT NULL
    ORDER BY CASE status WHEN 'SUBMITTED' THEN 0 ELSE 1 END, CASE status WHEN 'CLOSED' THEN 1 ELSE 0 END, arrival_date LIMIT 300`).all();
  return Promise.all(results.map(async row => {
    // Finché l'ospite non invia, il proprietario vede solo che una registrazione è in corso.
    const hidden = ['DRAFT', 'CLOSED'].includes(row.status) || row.data_deleted_at, { name } = hidden ? {} : await loadContact(env, row);
    const names = hidden ? [] : name ? [name] : (await loadGuests(env, row.id)).filter(guest => guest.data).map(guest => `${guest.data.firstName} ${guest.data.lastName}`);
    return { ...summary(row), names };
  }));
}

const bookingView = b => ({ id: b.id, name: `${b.first_name || ''} ${b.last_name || ''}`.trim(), start: b.start_date, end: b.end_date, guests: b.guests, source: b.source || 'ONLINE', status: b.status });

// Confronto con prenotazioni e calendari: solo suggerimenti, nessuna prenotazione viene creata.
async function matches(env, r, email) {
  const { results } = await env.DB.prepare(`SELECT b.*, c.id linked_to FROM bookings b LEFT JOIN checkin_registrations c ON c.booking_id=b.id
    WHERE b.status='CONFIRMED' AND b.start_date < ?2 AND b.end_date > ?1 ORDER BY b.start_date`).bind(r.arrival_date, r.departure_date).all();
  const candidates = results.filter(b => (b.source || 'ONLINE') !== 'BLOCK').map(b => ({
    ...bookingView(b), exact: b.start_date === r.arrival_date && b.end_date === r.departure_date,
    sameEmail: Boolean(email) && String(b.email || '').toLowerCase() === email, taken: Boolean(b.linked_to) && b.linked_to !== r.id
  })).sort((a, b) => (b.exact + b.sameEmail) - (a.exact + a.sameEmail));
  const channels = await Promise.all([['Booking', env.BOOKING_ICAL_URL], ['Airbnb', env.AIRBNB_ICAL_URL]].map(async ([name, url]) => {
    if (!url) return { name, state: 'OFF' };
    try {
      const ranges = (await fetchIcalRanges(url, name)).filter(range => range.start < r.departure_date && range.end > r.arrival_date);
      return { name, state: ranges.some(range => range.start === r.arrival_date && range.end === r.departure_date) ? 'EXACT' : ranges.length ? 'OVERLAP' : 'NONE' };
    } catch { return { name, state: 'ERROR' }; }
  }));
  const others = await env.DB.prepare(`SELECT count(*) n FROM checkin_registrations WHERE id<>?1 AND status IN ('SUBMITTED','CHANGES_REQUESTED','APPROVED') AND arrival_date < ?3 AND departure_date > ?2`)
    .bind(r.id, r.arrival_date, r.departure_date).first();
  return { candidates, channels, overlapping: others.n };
}

// Situazione dell'accesso, senza mai includere il codice.
async function accessView(env, r) {
  const settings = await accessSettings(env), { code } = await readSecrets(env, settings);
  return { state: accessState(r, settings), ...accessWindow(r, settings), custom: Boolean(r.access_from || r.access_until), seenAt: r.access_seen_at, codeSet: Boolean(code) };
}

async function detail(env, r) {
  const draft = r.status === 'DRAFT', { name, email, phone, contactBy } = draft ? {} : await loadContact(env, r);
  const booking = r.booking_id && await env.DB.prepare('SELECT * FROM bookings WHERE id=?1').bind(r.booking_id).first();
  const reviewer = r.reviewed_by && await env.DB.prepare('SELECT display_name FROM admin_users WHERE id=?1').bind(r.reviewed_by).first();
  const waiting = r.status === 'SUBMITTED' && await env.DB.prepare("SELECT json_extract(details,'$.reason') reason FROM audit_log WHERE action='CHECKIN_NOT_AUTOMATIC' AND target_id=?1 ORDER BY id DESC LIMIT 1").bind(r.id).first();
  const verifier = r.identity_verified_by && await env.DB.prepare('SELECT display_name FROM admin_users WHERE id=?1').bind(r.identity_verified_by).first();
  return {
    ...summary(r), name, email, phone, contactBy, message: r.review_message, reviewedAt: r.reviewed_at, reviewedBy: reviewer?.display_name || null, identityVerifiedBy: verifier?.display_name || null,
    manualReason: MANUAL_REASONS[waiting?.reason] || null,
    access: r.status === 'APPROVED' ? await accessView(env, r) : null,
    rulesVersion: r.rules_version, rulesAcceptedAt: r.rules_accepted_at, privacyVersion: r.privacy_version, privacySeenAt: r.privacy_seen_at,
    guests: draft ? [] : await loadGuests(env, r.id), documents: draft ? [] : await listDocuments(env, r.id), booking: booking ? bookingView(booking) : null,
    ...(draft || r.status === 'CLOSED' || !r.arrival_date ? { candidates: [], channels: [], overlapping: 0 } : await matches(env, r, email))
  };
}

export async function onRequestGet({ request, env }) {
  const admin = await verifyAdmin(request, env);
  if (!admin) return unauthorized();
  if (!env.DATA_KEY || !env.DOCS) return fail('Self check-in non configurato.', 503);
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return json({ registrations: await list(env) });
  const row = await get(env, id);
  if (!row) return fail('Registrazione non trovata.', 404);
  // Una consultazione ogni 10 minuti per persona: il registro resta leggibile.
  const recent = await env.DB.prepare("SELECT 1 FROM audit_log WHERE action='CHECKIN_VIEWED' AND target_id=?1 AND actor_id=?2 AND created_at > datetime('now','-10 minutes')").bind(id, admin.id).first();
  if (!recent && !['DRAFT', 'CLOSED'].includes(row.status)) await audit(env, { actorId: admin.id, action: 'CHECKIN_VIEWED', targetType: 'REGISTRATION', targetId: id });
  return json({ registration: await detail(env, row) });
}

// Passaggi di stato ammessi e testo del messaggio all'ospite.
const STATUS_ACTIONS = {
  approve: { from: ['SUBMITTED', 'REJECTED', 'REVOKED'], to: 'APPROVED', audit: 'CHECKIN_APPROVED' },
  request_changes: { from: ['SUBMITTED', 'APPROVED'], to: 'CHANGES_REQUESTED', audit: 'CHANGES_REQUESTED', message: 'required', resetIdentity: true },
  reject: { from: ['SUBMITTED', 'CHANGES_REQUESTED'], to: 'REJECTED', audit: 'CHECKIN_REJECTED', message: 'optional', unlink: true },
  revoke: { from: ['APPROVED'], to: 'REVOKED', audit: 'ACCESS_REVOKED', message: 'optional' }
};

export async function onRequestPost({ request, env }) {
  const admin = await verifyAdmin(request, env);
  if (!admin) return unauthorized();
  const body = await request.json().catch(() => null) || {};
  const row = await get(env, body.id);
  if (!row) return fail('Registrazione non trovata.', 404);
  const id = row.id, note = (action, details) => audit(env, { actorId: admin.id, action, targetType: 'REGISTRATION', targetId: id, details });
  const wrongState = () => fail('La registrazione non è più in uno stato che permette questa operazione. Aggiorna la pagina.', 409);

  const step = Object.hasOwn(STATUS_ACTIONS, String(body.action)) ? STATUS_ACTIONS[body.action] : null;
  if (step) {
    const message = step.message ? text(body.message, 1000) : '';
    if (step.message === 'required' && !message) return fail('Scrivi all’ospite che cosa deve integrare.', 422);
    if (!step.from.includes(row.status)) return wrongState();
    if (step.to === 'CHANGES_REQUESTED' && row.data_deleted_at) return fail('I dati sono già stati comunicati ed eliminati: non è più possibile chiedere integrazioni.', 409);
    const updated = await env.DB.prepare(`UPDATE checkin_registrations SET status=?2, review_message=?3, reviewed_at=datetime('now'), reviewed_by=?4, updated_at=datetime('now')
      ${step.resetIdentity ? ', identity_verified_at=NULL, identity_verified_by=NULL, identity_method=NULL, access_from=NULL, access_until=NULL' : ''}${step.unlink ? ', booking_id=NULL' : ''} WHERE id=?1 AND status=?5 RETURNING *`)
      .bind(id, step.to, message || null, admin.id, row.status).first();
    if (!updated) return wrongState();
    await note(step.audit);
    return json({ success: true, email: await notifyGuest(env, updated, step.to, new URL(request.url).origin) });
  }

  if (body.action === 'verify_identity') {
    if (!METHODS.includes(body.method)) return fail('Indica come hai riconosciuto l’ospite.', 422);
    const updated = await env.DB.prepare("UPDATE checkin_registrations SET identity_verified_at=datetime('now'), identity_verified_by=?2, identity_method=?3, updated_at=datetime('now') WHERE id=?1 AND status='APPROVED' RETURNING *").bind(id, admin.id, body.method).first();
    if (!updated) return wrongState();
    await note('IDENTITY_VERIFIED', { method: body.method });
    return json({ success: true, email: (await accessSettings(env)).automatic ? 'OFF' : await notifyGuest(env, updated, 'IDENTITY_VERIFIED', new URL(request.url).origin) });
  }
  if (body.action === 'set_access') {
    if (row.status !== 'APPROVED') return wrongState();
    if (body.reset === true) await env.DB.prepare("UPDATE checkin_registrations SET access_from=NULL, access_until=NULL, updated_at=datetime('now') WHERE id=?1").bind(id).run();
    else {
      const from = String(body.from || ''), until = String(body.until || ''), valid = value => /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(value) && !Number.isNaN(Date.parse(`${value}Z`));
      const shift = (iso, days) => new Date(Date.parse(iso) + days * 86400000).toISOString().slice(0, 10);
      if (!valid(from) || !valid(until) || from >= until) return fail('Controlla gli orari: la fine deve essere dopo l’inizio.', 422);
      if (from.slice(0, 10) < shift(row.arrival_date, -1) || until.slice(0, 10) > shift(row.departure_date, 1)) return fail('Puoi anticipare o prolungare di un giorno al massimo rispetto al soggiorno.', 422);
      await env.DB.prepare("UPDATE checkin_registrations SET access_from=?2, access_until=?3, updated_at=datetime('now') WHERE id=?1").bind(id, from, until).run();
    }
    await note('ACCESS_WINDOW_CHANGED');
    return json({ success: true });
  }
  if (body.action === 'clear_identity') {
    if (row.alloggiati_receipt) return fail('La comunicazione ad Alloggiati è già registrata.', 409);
    await env.DB.prepare("UPDATE checkin_registrations SET identity_verified_at=NULL, identity_verified_by=NULL, identity_method=NULL, updated_at=datetime('now') WHERE id=?1").bind(id).run();
    await note('IDENTITY_CLEARED');
    return json({ success: true });
  }
  if (body.action === 'link') {
    if (!['SUBMITTED', 'CHANGES_REQUESTED', 'APPROVED'].includes(row.status)) return wrongState();
    const booking = await env.DB.prepare("SELECT id FROM bookings WHERE id=?1 AND status='CONFIRMED'").bind(String(body.bookingId || '')).first();
    if (!booking) return fail('Prenotazione non trovata o non confermata.', 404);
    const taken = await env.DB.prepare('SELECT id FROM checkin_registrations WHERE booking_id=?1 AND id<>?2').bind(booking.id, id).first();
    if (taken) return fail('Questa prenotazione è già collegata a un’altra registrazione.', 409);
    try { await env.DB.prepare("UPDATE checkin_registrations SET booking_id=?2, updated_at=datetime('now') WHERE id=?1").bind(id, booking.id).run(); } catch { return fail('Questa prenotazione è già collegata a un’altra registrazione.', 409); }
    await note('BOOKING_LINKED', { bookingId: booking.id });
    return json({ success: true });
  }
  if (body.action === 'unlink') {
    await env.DB.prepare("UPDATE checkin_registrations SET booking_id=NULL, updated_at=datetime('now') WHERE id=?1").bind(id).run();
    await note('BOOKING_UNLINKED');
    return json({ success: true });
  }
  if (body.action === 'receipt') {
    const receipt = text(body.receipt, 120);
    if (!receipt) return fail('Inserisci il riferimento della ricevuta Alloggiati Web.', 422);
    if (row.status !== 'APPROVED' || row.alloggiati_receipt) return wrongState();
    if (!row.identity_verified_at) return fail('Registra prima il riconoscimento dal vivo dell’ospite.', 409);
    await wipeIdentityData(env, id);
    await env.DB.prepare("UPDATE checkin_registrations SET alloggiati_receipt=?2, alloggiati_sent_at=datetime('now'), updated_at=datetime('now') WHERE id=?1").bind(id, receipt).run();
    await note('ALLOGGIATI_RECORDED');
    return json({ success: true });
  }
  // Solo la registrazione: la prenotazione collegata non viene toccata.
  if (body.action === 'delete') {
    await deleteRegistration(env, id);
    await note('REGISTRATION_DELETED', { arrival: row.arrival_date, ...(row.alloggiati_receipt && { receipt: row.alloggiati_receipt }) });
    return json({ success: true });
  }
  return fail('Operazione non valida.');
}
