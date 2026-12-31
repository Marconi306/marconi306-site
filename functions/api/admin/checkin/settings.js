import { unauthorized, verifyAdmin } from '../../../_lib/admin-auth.js';
import { currentRules } from '../../../_lib/checkin-data.js';
import { notificationSettings } from '../../../_lib/checkin-notify.js';
import { audit, json } from '../../../_lib/security.js';

const fail = (error, status = 422) => json({ error }, { status });
const FIELDS = { titleIt: 120, textIt: 2000, titleEn: 120, textEn: 2000 };

export async function onRequestGet({ request, env }) {
  if (!await verifyAdmin(request, env)) return unauthorized();
  const { results } = await env.DB.prepare('SELECT version, published_at FROM house_rules ORDER BY version DESC LIMIT 20').all();
  return json({ rules: await currentRules(env), versions: results, notifications: await notificationSettings(env), defaultRecipient: env.BOOKING_NOTIFICATION_EMAIL || '' });
}

export async function onRequestPost({ request, env }) {
  const admin = await verifyAdmin(request, env);
  if (!admin) return unauthorized();
  const body = await request.json().catch(() => null) || {};

  if (body.rules) {
    const list = Array.isArray(body.rules.sections) ? body.rules.sections : [];
    if (!list.length || list.length > 20) return fail('Il regolamento deve avere da 1 a 20 sezioni.');
    const sections = list.map(section => Object.fromEntries(Object.entries(FIELDS).map(([name, max]) => [name, String(section?.[name] ?? '').trim().slice(0, max)])));
    if (sections.some(section => Object.values(section).some(value => !value))) return fail('Compila titolo e testo di ogni sezione, in italiano e in inglese.');
    // Se nel frattempo qualcun altro ha pubblicato, non si sovrascrive.
    const saved = await env.DB.prepare('INSERT INTO house_rules (content, published_by) SELECT ?1, ?2 WHERE (SELECT max(version) FROM house_rules)=?3 RETURNING version')
      .bind(JSON.stringify(sections), admin.id, Number(body.rules.baseVersion)).first();
    if (!saved) return fail('Il regolamento è stato aggiornato da un’altra persona. Riapri la finestra.', 409);
    await audit(env, { actorId: admin.id, action: 'RULES_PUBLISHED', targetType: 'RULES', targetId: String(saved.version) });
    return json({ success: true, version: saved.version });
  }

  if (body.notifications) {
    const n = body.notifications, recipients = [...new Set((Array.isArray(n.recipients) ? n.recipients : []).map(item => String(item).trim().toLowerCase()).filter(Boolean))];
    if (recipients.length > 5 || recipients.some(item => item.length > 160 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(item))) return fail('Controlla gli indirizzi email (massimo 5).');
    const value = JSON.stringify({ ownerNew: n.ownerNew === true, ownerChanges: n.ownerChanges === true, guestStatus: n.guestStatus === true, recipients });
    await env.DB.prepare("INSERT INTO checkin_settings (key, value, updated_by) VALUES ('notifications', ?1, ?2) ON CONFLICT(key) DO UPDATE SET value=?1, updated_by=?2, updated_at=datetime('now')").bind(value, admin.id).run();
    await audit(env, { actorId: admin.id, action: 'NOTIFICATIONS_UPDATED', targetType: 'SETTINGS' });
    return json({ success: true });
  }
  return fail('Richiesta non valida.', 400);
}
