import { loadContact } from './checkin-data.js';
import { emailGuest, emailOwner } from './checkin-email.js';
import { issueToken } from './checkin-session.js';
import { audit } from './security.js';

export const DEFAULTS = { ownerNew: true, ownerChanges: true, guestStatus: true, recipients: [] };

export async function notificationSettings(env) {
  const row = await env.DB.prepare("SELECT value FROM checkin_settings WHERE key='notifications'").first();
  return { ...DEFAULTS, ...(row ? JSON.parse(row.value) : {}) };
}

// Un'email non riuscita non blocca mai l'operazione, ma resta nel registro.
async function attempt(env, id, recipient, work) {
  try { return (await work())?.skipped ? 'OFF' : 'SENT'; } catch (error) {
    console.error('Checkin email error', error?.message);
    await audit(env, { actorType: 'SYSTEM', action: 'EMAIL_FAILED', targetType: 'REGISTRATION', targetId: id, details: { recipient } });
    return 'FAILED';
  }
}

export async function notifyGuest(env, registration, kind, origin) {
  if (!(await notificationSettings(env)).guestStatus) return 'OFF';
  const { email: to, contactBy } = await loadContact(env, registration).catch(() => ({}));
  if (!to && contactBy === 'NONE') return 'NONE'; // registrato dal link personale: nessun recapito da avvisare
  return attempt(env, registration.id, 'GUEST', async () => {
    if (!to) throw new Error('Indirizzo non disponibile');
    return emailGuest(env, { to, locale: registration.locale, kind, origin, token: await issueToken(env, registration.id, 'RESUME') });
  });
}

export async function notifyOwner(env, registration, again, origin, automatic = false, reason = '') {
  const settings = await notificationSettings(env);
  const recipients = settings.recipients.length ? settings.recipients : [env.BOOKING_NOTIFICATION_EMAIL].filter(Boolean);
  if (!(again ? settings.ownerChanges : settings.ownerNew) || !recipients.length) return 'OFF';
  return attempt(env, registration.id, 'OWNER', () => emailOwner(env, { to: recipients, arrivalDate: registration.arrival_date, again, automatic, reason, origin }));
}
