// Cifratura applicativa dei dati personali e dei documenti: AES-256-GCM.
// DATA_KEY è un segreto Cloudflare di 64 caratteri esadecimali. Il contesto lega ogni
// contenuto alla sua registrazione: spostarlo su un'altra riga lo rende illeggibile.
const encoder = new TextEncoder();

async function dataKey(env) {
  if (!/^[0-9a-f]{64}$/i.test(env.DATA_KEY || '')) throw new Error('DATA_KEY non configurata.');
  const raw = Uint8Array.from(env.DATA_KEY.match(/../g), byte => parseInt(byte, 16));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function encryptBytes(env, bytes, context) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(context) }, await dataKey(env), bytes));
  const out = new Uint8Array(12 + sealed.length);
  out.set(iv);
  out.set(sealed, 12);
  return out;
}

export async function decryptBytes(env, bytes, context) {
  const data = new Uint8Array(bytes);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12), additionalData: encoder.encode(context) }, await dataKey(env), data.slice(12)));
}

export async function encryptJson(env, value, context) {
  let binary = '';
  for (const byte of await encryptBytes(env, encoder.encode(JSON.stringify(value)), context)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function decryptJson(env, value, context) {
  if (!value) return null;
  const bytes = Uint8Array.from(atob(value), char => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await decryptBytes(env, bytes, context)));
}
