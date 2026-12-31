import { cookie, hashPassword, json, randomToken, readCookie, safeEqual, sameOrigin, sha256, sqlTime } from './security.js';

export const ADMIN_COOKIE = 'm306_admin';
const SESSION_SECONDS = 12 * 60 * 60;

export async function checkCredentials(env, username, password) {
  const user = await env.DB.prepare('SELECT * FROM admin_users WHERE username = ?1 AND is_active = 1')
    .bind(username).first();
  // Il calcolo avviene anche per utenti inesistenti, così i tempi non rivelano quali esistono.
  const hash = await hashPassword(password, user?.password_salt || 'utente-inesistente', env.AUTH_PEPPER, user?.password_iterations);
  return user && safeEqual(hash, user.password_hash) ? user : null;
}

export async function createAdminSession(request, env, userId) {
  const token = randomToken();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM admin_sessions WHERE expires_at <= datetime('now')"),
    env.DB.prepare('INSERT INTO admin_sessions (token_hash, user_id, expires_at) VALUES (?1, ?2, ?3)')
      .bind(await sha256(token), userId, sqlTime(SESSION_SECONDS))
  ]);
  return cookie(request, ADMIN_COOKIE, token, SESSION_SECONDS);
}

// Restituisce l'amministratore collegato oppure null.
export async function verifyAdmin(request, env) {
  if (!env.DB || !sameOrigin(request)) return null;
  const token = readCookie(request, ADMIN_COOKIE);
  if (!token) return null;
  return env.DB.prepare(`
    SELECT u.id, u.username, u.display_name FROM admin_sessions s
    JOIN admin_users u ON u.id = s.user_id
    WHERE s.token_hash = ?1 AND s.revoked_at IS NULL
      AND s.expires_at > datetime('now') AND u.is_active = 1
  `).bind(await sha256(token)).first();
}

export async function revokeAdminSession(request, env) {
  const token = readCookie(request, ADMIN_COOKIE);
  if (token) {
    await env.DB.prepare("UPDATE admin_sessions SET revoked_at = datetime('now') WHERE token_hash = ?1 AND revoked_at IS NULL")
      .bind(await sha256(token)).run();
  }
  return cookie(request, ADMIN_COOKIE, '', 0);
}

export function unauthorized() {
  return json({ error: 'Accesso non autorizzato.' }, { status: 401 });
}
