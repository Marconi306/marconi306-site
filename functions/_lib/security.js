const encoder = new TextEncoder();
export const PASSWORD_ITERATIONS = 100000; // massimo accettato da Cloudflare Workers

export function toHex(bytes) {
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function randomToken() {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

export async function sha256(value) {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
}

export async function hmac(secret, value) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
}

export function safeEqual(left, right) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let i = 0; i < left.length; i += 1) mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return mismatch === 0;
}

// Il pepper è un segreto Cloudflare: una copia del solo database non basta per provare le password.
export async function hashPassword(password, salt, pepper, iterations = PASSWORD_ITERATIONS) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(await hmac(pepper, password)), 'PBKDF2', false, ['deriveBits']);
  return toHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations }, key, 256));
}

export function sqlTime(secondsFromNow = 0) {
  return new Date(Date.now() + secondsFromNow * 1000).toISOString().slice(0, 19).replace('T', ' ');
}

export function readCookie(request, name) {
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return '';
}

export function cookie(request, name, value, maxAge, sameSite = 'Strict') {
  // In LAB si usa http://localhost: in produzione il sito è sempre HTTPS.
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${name}=${value}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAge}${secure}`;
}

// Le richieste che modificano dati devono partire dal sito stesso.
export function sameOrigin(request) {
  if (['GET', 'HEAD'].includes(request.method)) return true;
  return request.headers.get('Origin') === new URL(request.url).origin;
}

export function json(data, { status = 200, headers = {} } = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

// Incremento atomico: true se la richiesta è ancora entro il limite.
export async function withinLimit(env, name, subject, max, windowSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const bucket = `${name}:${await hmac(env.AUTH_PEPPER, subject)}`;
  const row = await env.DB.prepare(`
    INSERT INTO rate_limits (bucket, hits, expires_at) VALUES (?1, 1, ?2)
    ON CONFLICT(bucket) DO UPDATE SET
      hits = CASE WHEN expires_at <= ?3 THEN 1 ELSE hits + 1 END,
      expires_at = CASE WHEN expires_at <= ?3 THEN ?2 ELSE expires_at END
    RETURNING hits
  `).bind(bucket, now + windowSeconds, now).first();
  return row.hits <= max;
}

export function clientIp(request) {
  return request.headers.get('CF-Connecting-IP') || 'locale';
}

export async function audit(env, { actorType = 'ADMIN', actorId = null, action, targetType = null, targetId = null, details = null }) {
  await env.DB.prepare(`
    INSERT INTO audit_log (actor_type, actor_id, action, target_type, target_id, details)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6)
  `).bind(actorType, actorId, action, targetType, targetId, details ? JSON.stringify(details) : null).run();
}
