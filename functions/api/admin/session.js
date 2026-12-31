import { revokeAdminSession, unauthorized, verifyAdmin } from '../../_lib/admin-auth.js';
import { audit, json } from '../../_lib/security.js';

export async function onRequestGet({ request, env }) {
  const admin = await verifyAdmin(request, env);
  return admin ? json({ user: { name: admin.display_name } }) : unauthorized();
}

export async function onRequestDelete({ request, env }) {
  const admin = await verifyAdmin(request, env);
  if (!admin) return unauthorized();
  const setCookie = await revokeAdminSession(request, env);
  await audit(env, { actorId: admin.id, action: 'LOGOUT' });
  return json({ success: true }, { headers: { 'Set-Cookie': setCookie } });
}
