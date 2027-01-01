import { fetchIcalRanges } from './booking.js';
import { accessSettings } from './checkin-access.js';
import { hmac, safeEqual } from './security.js';

// Link personale: la firma vale solo per quelle date e, se indicata, per quella prenotazione, quindi chi trova la pagina pubblica non può sbloccare il codice da solo.
const sign = async (env, arrival, departure, booking) => (await hmac(env.AUTH_PEPPER, `checkin-invite:${arrival}:${departure}:${booking}`)).slice(0, 24);
export const isStay = (arrival, departure) => [arrival, departure].every(value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))) && departure > arrival;

export const inviteLink = async (env, origin, arrival, departure, booking = '') => `${origin}/check-in#soggiorno=${arrival}.${departure}.${await sign(env, arrival, departure, booking)}${booking && `.${booking}`}`;
const readInvite = async (env, token, arrival, departure) => {
  const [signature, booking = ''] = String(token || '').split('.');
  return safeEqual(signature, await sign(env, arrival, departure, booking)) ? { booking } : null;
};

// Link valido per queste date e sblocco automatico attivo: nome e recapiti non si chiedono.
export const isLinked = async (env, token, arrival, departure) => Boolean(token && await readInvite(env, token, String(arrival || ''), String(departure || ''))) && Boolean((await accessSettings(env)).automatic);

// Le date risultano occupate da una prenotazione confermata, sul sito o nei calendari di Booking e Airbnb?
export async function isBooked(env, arrival, departure, booking = '') {
  const direct = await env.DB.prepare("SELECT id FROM bookings WHERE status='CONFIRMED' AND coalesce(source,'ONLINE')<>'BLOCK' AND start_date=?1 AND end_date=?2 AND (?3='' OR id=?3)").bind(arrival, departure, booking).first();
  if (direct || booking) return Boolean(direct); // prenotazione annullata o spostata: il suo link non vale più
  const calendars = await Promise.all([env.BOOKING_ICAL_URL, env.AIRBNB_ICAL_URL].filter(Boolean).map(url => fetchIcalRanges(url, 'Calendario').catch(() => [])));
  return calendars.flat().some(range => range.start <= arrival && range.end >= departure);
}

// Motivi per cui una registrazione aspetta l'approvazione dei proprietari: si leggono nella dashboard e nell'email.
export const MANUAL_REASONS = {
  NO_LINK: 'L’ospite ha aperto la pagina senza il link personale.',
  LINK_DATES: 'Le date inviate sono diverse da quelle del link personale.',
  NOT_BOOKED: 'La prenotazione collegata al link è stata annullata o spostata.',
  OVERLAP: 'C’è già un’altra registrazione per le stesse date.'
};

// Approvazione senza attesa: basta il link creato dai proprietari, senza altre registrazioni per lo stesso periodo. Se il link è di una prenotazione, questa deve essere ancora confermata. Restituisce il motivo se non è possibile, altrimenti null.
export async function approveAutomatically(env, registration, token) {
  const { id, arrival_date: arrival, departure_date: departure } = registration;
  const invite = await readInvite(env, token, arrival, departure);
  if (!invite) return token ? 'LINK_DATES' : 'NO_LINK';
  if (invite.booking && !await isBooked(env, arrival, departure, invite.booking)) return 'NOT_BOOKED';
  const approved = await env.DB.prepare(`UPDATE checkin_registrations SET status='APPROVED', reviewed_at=datetime('now'), reviewed_by=NULL, updated_at=datetime('now')
    WHERE id=?1 AND status='SUBMITTED' AND NOT EXISTS (SELECT 1 FROM checkin_registrations o WHERE o.id<>?1 AND o.status IN ('SUBMITTED','CHANGES_REQUESTED','APPROVED') AND o.arrival_date<?3 AND o.departure_date>?2) RETURNING id`)
    .bind(id, arrival, departure).first();
  // Collegamento alla prenotazione, se non è già di un'altra registrazione.
  if (approved && invite.booking) await env.DB.prepare('UPDATE checkin_registrations SET booking_id=?2 WHERE id=?1 AND NOT EXISTS (SELECT 1 FROM checkin_registrations WHERE booking_id=?2)').bind(id, invite.booking).run();
  return approved ? null : 'OVERLAP';
}
