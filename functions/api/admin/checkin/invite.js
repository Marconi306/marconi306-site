import { unauthorized, verifyAdmin } from '../../../_lib/admin-auth.js';
import { emailInvite } from '../../../_lib/checkin-email.js';
import { audit, json } from '../../../_lib/security.js';

// Invia per email il link del self check-in. L'indirizzo non viene salvato né scritto nel registro.
export async function onRequestPost({ request, env }) {
  const admin = await verifyAdmin(request, env);
  if (!admin) return unauthorized();
  const body = await request.json().catch(() => null) || {};
  const to = String(body.email || '').trim(), message = String(body.message || '').trim();
  if (to.length > 160 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(to)) return json({ error: 'Controlla l’indirizzo email.' }, { status: 422 });
  if (!message || message.length > 1000) return json({ error: 'Scrivi il messaggio (massimo 1000 caratteri).' }, { status: 422 });
  try {
    const result = await emailInvite(env, { to, locale: body.lang === 'en' ? 'en' : 'it', message, origin: new URL(request.url).origin });
    if (result?.skipped) return json({ error: 'Servizio email non configurato.' }, { status: 503 });
  } catch (error) {
    console.error('Checkin invite error', error?.message);
    return json({ error: 'Email non inviata. Controlla l’indirizzo e riprova.' }, { status: 502 });
  }
  const booking = body.bookingId ? await env.DB.prepare('SELECT id FROM bookings WHERE id=?1').bind(String(body.bookingId)).first() : null;
  await audit(env, { actorId: admin.id, action: 'CHECKIN_INVITED', targetType: booking ? 'BOOKING' : null, targetId: booking?.id || null });
  return json({ success: true });
}
