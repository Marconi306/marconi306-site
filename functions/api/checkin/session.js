import { currentRegistration, guestCookie, issueToken, publicView, redeemResumeToken, revokeGuestSession } from '../../_lib/checkin-session.js';
import { purgeExpired } from '../../_lib/checkin-retention.js';
import { audit, clientIp, json, sameOrigin, withinLimit } from '../../_lib/security.js';

const notConfigured = () => json({ error: 'Servizio non disponibile.', code: 'NOT_CONFIGURED' }, { status: 503 });

export async function onRequestGet({ request, env }) {
  if (!env.DB) return notConfigured();
  const registration = await currentRegistration(request, env);
  return json({ registration: registration ? publicView(registration) : null });
}

// Avvia una registrazione, riprende quella del dispositivo o usa un link di ripresa.
export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB || !env.AUTH_PEPPER) return notConfigured();
  if (!sameOrigin(request)) return json({ error: 'Richiesta non valida.', code: 'BAD_ORIGIN' }, { status: 403 });
  const body = await request.json().catch(() => null) || {};

  if (body.resumeToken) {
    if (!await withinLimit(env, 'resume-ip', clientIp(request), 20, 60 * 60)) {
      return json({ error: 'Troppi tentativi. Riprova più tardi.', code: 'RATE_LIMITED' }, { status: 429 });
    }
    const id = await redeemResumeToken(env, String(body.resumeToken).slice(0, 100));
    if (!id) return json({ error: 'Il link non è più valido.', code: 'RESUME_INVALID' }, { status: 410 });
    await revokeGuestSession(request, env);
    const token = await issueToken(env, id, 'SESSION');
    await audit(env, { actorType: 'GUEST', action: 'CHECKIN_RESUMED', targetType: 'REGISTRATION', targetId: id });
    const registration = await env.DB.prepare('SELECT * FROM checkin_registrations WHERE id = ?1').bind(id).first();
    return json({ registration: publicView(registration) }, { headers: { 'Set-Cookie': guestCookie(request, token) } });
  }

  const existing = await currentRegistration(request, env);
  if (existing) return json({ registration: publicView(existing) });

  if (!await withinLimit(env, 'checkin-ip', clientIp(request), 10, 60 * 60)) {
    return json({ error: 'Troppi tentativi. Riprova più tardi.', code: 'RATE_LIMITED' }, { status: 429 });
  }
  if (env.DOCS) waitUntil?.(purgeExpired(env).catch(error => console.error('Purge error', error?.message)));
  const id = crypto.randomUUID();
  const locale = body.locale === 'en' ? 'en' : 'it';
  await env.DB.prepare('INSERT INTO checkin_registrations (id, locale) VALUES (?1, ?2)').bind(id, locale).run();
  const token = await issueToken(env, id, 'SESSION');
  await audit(env, { actorType: 'GUEST', action: 'CHECKIN_STARTED', targetType: 'REGISTRATION', targetId: id });
  return json({ registration: publicView({ status: 'DRAFT', locale, arrival_date: null, departure_date: null, guests_count: null }) },
    { status: 201, headers: { 'Set-Cookie': guestCookie(request, token) } });
}

// "Esci da questo dispositivo", utile su computer condivisi.
export async function onRequestDelete({ request, env }) {
  if (!env.DB) return notConfigured();
  if (!sameOrigin(request)) return json({ error: 'Richiesta non valida.', code: 'BAD_ORIGIN' }, { status: 403 });
  await revokeGuestSession(request, env);
  return json({ success: true }, { headers: { 'Set-Cookie': guestCookie(request, '') } });
}
