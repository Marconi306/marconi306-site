import { cookie, randomToken, readCookie, sameOrigin, sha256, sqlTime } from './security.js';

export const GUEST_COOKIE = 'm306_checkin';
export const SESSION_SECONDS = 30 * 24 * 60 * 60;
export const RESUME_SECONDS = 48 * 60 * 60;

export async function issueToken(env, registrationId, kind) {
  const token = randomToken();
  const ttl = kind === 'RESUME' ? RESUME_SECONDS : SESSION_SECONDS;
  await env.DB.prepare('INSERT INTO checkin_tokens (token_hash, registration_id, kind, expires_at) VALUES (?1, ?2, ?3, ?4)')
    .bind(await sha256(token), registrationId, kind, sqlTime(ttl)).run();
  return token;
}

// Lax: la sessione deve valere anche quando l'ospite apre il link da email o WhatsApp.
export function guestCookie(request, token, seconds = SESSION_SECONDS) {
  return cookie(request, GUEST_COOKIE, token, token ? seconds : 0, 'Lax');
}

// Dopo l'invio il telefono resta collegato fino a fine soggiorno, anche se ci si registra mesi prima.
export async function extendSession(request, env, departure) {
  const token = readCookie(request, GUEST_COOKIE), seconds = Math.max(SESSION_SECONDS, Math.round((Date.parse(departure) - Date.now()) / 1000) + 3 * 24 * 60 * 60);
  await env.DB.prepare("UPDATE checkin_tokens SET expires_at=?2 WHERE token_hash=?1 AND kind='SESSION' AND revoked_at IS NULL").bind(await sha256(token), sqlTime(seconds)).run();
  return guestCookie(request, token, seconds);
}

// La registrazione si ricava solo dal cookie: nessun codice o ID passa dall'indirizzo.
export async function currentRegistration(request, env) {
  if (!env.DB || !sameOrigin(request)) return null;
  const token = readCookie(request, GUEST_COOKIE);
  if (!token) return null;
  return env.DB.prepare(`
    SELECT r.* FROM checkin_tokens t JOIN checkin_registrations r ON r.id = t.registration_id
    WHERE t.token_hash = ?1 AND t.kind = 'SESSION' AND t.revoked_at IS NULL AND t.expires_at > datetime('now')
  `).bind(await sha256(token)).first();
}

export async function revokeGuestSession(request, env) {
  const token = readCookie(request, GUEST_COOKIE);
  if (token) {
    await env.DB.prepare("UPDATE checkin_tokens SET revoked_at = datetime('now') WHERE token_hash = ?1 AND revoked_at IS NULL")
      .bind(await sha256(token)).run();
  }
}

// Link di ripresa: monouso, consumato in modo atomico.
export async function redeemResumeToken(env, token) {
  const row = await env.DB.prepare(`
    UPDATE checkin_tokens SET used_at = datetime('now')
    WHERE token_hash = ?1 AND kind = 'RESUME' AND used_at IS NULL AND revoked_at IS NULL
      AND expires_at > datetime('now')
    RETURNING registration_id
  `).bind(await sha256(token)).first();
  return row?.registration_id || null;
}

// Solo ciò che serve all'ospite: niente ID interni o prenotazione collegata.
export function publicView(registration) {
  return {
    status: registration.status,
    locale: registration.locale,
    arrivalDate: registration.arrival_date,
    departureDate: registration.departure_date,
    guestsCount: registration.guests_count
  };
}
