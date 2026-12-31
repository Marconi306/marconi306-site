import { issueToken } from '../../_lib/checkin-session.js';
import { emailGuest } from '../../_lib/checkin-email.js';
import { clientIp, hmac, json, sameOrigin, withinLimit } from '../../_lib/security.js';

// La risposta è sempre uguale: non rivela se un indirizzo ha una registrazione.
export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB || !env.AUTH_PEPPER) return json({ error: 'Servizio non disponibile.', code: 'NOT_CONFIGURED' }, { status: 503 });
  if (!sameOrigin(request)) return json({ error: 'Richiesta non valida.', code: 'BAD_ORIGIN' }, { status: 403 });
  const body = await request.json().catch(() => null) || {};
  const email = String(body.email || '').trim().toLowerCase().slice(0, 160);
  if (!await withinLimit(env, 'link-ip', clientIp(request), 10, 3600)) return json({ code: 'RATE_LIMITED' }, { status: 429 });
  if (/^[^\s@]+@[^\s@]+$/.test(email) && await withinLimit(env, 'link-email', email, 4, 3600)) {
    const row = await env.DB.prepare('SELECT id, locale FROM checkin_registrations WHERE email_hash=?1 ORDER BY updated_at DESC, rowid DESC LIMIT 1')
      .bind(await hmac(env.AUTH_PEPPER, `email:${email}`)).first();
    if (row) {
      waitUntil(issueToken(env, row.id, 'RESUME')
        .then(token => emailGuest(env, { to: email, locale: row.locale, kind: 'RESUME', origin: new URL(request.url).origin, token }))
        .catch(error => console.error('Resume email error', error?.message)));
    }
  }
  return json({ success: true });
}
