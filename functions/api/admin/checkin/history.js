import { unauthorized, verifyAdmin } from '../../../_lib/admin-auth.js';
import { json } from '../../../_lib/security.js';

// Registro in sola lettura: dalla dashboard non si può modificare né cancellare.
export async function onRequestGet({ request, env }) {
  if (!await verifyAdmin(request, env)) return unauthorized();
  const query = new URL(request.url).searchParams, id = query.get('id'), before = Number(query.get('before')) || Number.MAX_SAFE_INTEGER;
  const { results } = await env.DB.prepare(`SELECT a.id, a.actor_type, a.action, a.target_type, a.target_id, a.details, a.created_at, u.display_name actor, r.arrival_date
    FROM audit_log a LEFT JOIN admin_users u ON u.id=a.actor_id LEFT JOIN checkin_registrations r ON r.id=a.target_id
    WHERE (?1 IS NULL OR a.target_id=?1) AND a.id < ?2 ORDER BY a.id DESC LIMIT 51`).bind(id, before).all();
  return json({ more: results.length > 50, entries: results.slice(0, 50).map(row => ({
    id: row.id, at: row.created_at, actorType: row.actor_type, actor: row.actor, action: row.action, targetType: row.target_type, arrivalDate: row.arrival_date, details: row.details ? JSON.parse(row.details) : null
  })) });
}
