import { checkCredentials, createAdminSession } from '../../_lib/admin-auth.js';
import { audit, clientIp, json, sameOrigin, withinLimit } from '../../_lib/security.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.AUTH_PEPPER) return json({ error: 'Pannello amministrativo non configurato.' }, { status: 503 });
  if (!sameOrigin(request)) return json({ error: 'Richiesta non valida.' }, { status: 403 });
  try {
    const body = await request.json();
    const username = String(body.username || '').trim().toLowerCase().slice(0, 40);
    const password = String(body.password || '').slice(0, 200);

    const allowed = await withinLimit(env, 'login-ip', clientIp(request), 8, 15 * 60)
      && await withinLimit(env, 'login-user', username, 30, 15 * 60);
    if (!allowed) return json({ error: 'Troppi tentativi. Riprova tra 15 minuti.' }, { status: 429 });

    const user = await checkCredentials(env, username, password);
    if (!user) {
      await audit(env, { actorType: 'SYSTEM', action: 'LOGIN_FAILED' });
      return json({ error: 'Nome utente o password non corretti.' }, { status: 401 });
    }
    const setCookie = await createAdminSession(request, env, user.id);
    await audit(env, { actorId: user.id, action: 'LOGIN' });
    return json({ success: true, user: { name: user.display_name } }, { headers: { 'Set-Cookie': setCookie } });
  } catch (error) {
    console.error('Admin login error', error);
    return json({ error: 'Impossibile accedere al pannello.' }, { status: 400 });
  }
}
