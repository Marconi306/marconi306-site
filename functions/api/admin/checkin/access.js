import { unauthorized, verifyAdmin } from '../../../_lib/admin-auth.js';
import { accessSettings, availableVideos, readSecrets, romeNow, sealSecrets, writeSetting } from '../../../_lib/checkin-access.js';
import { audit, json, sqlTime } from '../../../_lib/security.js';

const fail = (error, status = 422) => json({ error }, { status });
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// Codice e password non sono mai inclusi nella lettura normale: servono un'azione esplicita e una riga nel registro.
export async function onRequestGet({ request, env }) {
  if (!await verifyAdmin(request, env)) return unauthorized();
  if (!env.DATA_KEY || !env.DOCS) return fail('Self check-in non configurato.', 503);
  const settings = await accessSettings(env), secrets = await readSecrets(env, settings), videos = await availableVideos(env);
  // Ospiti già partiti che hanno visto il codice attuale: quando sono più di zero conviene cambiarlo.
  const known = settings.codeChangedAt ? (await env.DB.prepare('SELECT count(*) n FROM checkin_registrations WHERE access_seen_at >= ?1 AND departure_date <= ?2').bind(settings.codeChangedAt, romeNow().slice(0, 10)).first()).n : 0;
  return json({
    automatic: settings.automatic, opens: settings.opens, closes: settings.closes, codeSet: Boolean(secrets.code), codeChangedAt: settings.codeChangedAt, codeKnownBy: known,
    wifiName: secrets.wifiName, wifiPasswordSet: Boolean(secrets.wifiPassword), videos: Object.fromEntries(Object.entries(videos).map(([lang, { size, uploadedAt }]) => [lang, { size, uploadedAt }]))
  });
}

export async function onRequestPost({ request, env }) {
  const admin = await verifyAdmin(request, env);
  if (!admin) return unauthorized();
  const body = await request.json().catch(() => null) || {};
  const settings = await accessSettings(env), secrets = await readSecrets(env, settings), note = action => audit(env, { actorId: admin.id, action, targetType: 'SETTINGS' });

  if (body.reveal === true) {
    await note('ACCESS_SECRETS_VIEWED');
    return json({ code: secrets.code, wifiPassword: secrets.wifiPassword });
  }

  // Campo vuoto = resta il valore attuale.
  const code = String(body.code ?? '').trim(), wifiName = String(body.wifiName ?? '').trim(), wifiPassword = String(body.wifiPassword ?? '');
  if (code && !/^[0-9A-Za-z*# -]{3,20}$/.test(code)) return fail('Il codice può avere da 3 a 20 cifre o lettere.');
  if (!wifiName || new TextEncoder().encode(wifiName).length > 32) return fail('Controlla il nome della rete Wi-Fi.');
  if (wifiPassword && !/^[\x20-\x7e]{8,63}$/.test(wifiPassword)) return fail('La password Wi-Fi deve avere da 8 a 63 caratteri, senza lettere accentate.');
  if (!TIME.test(body.opens) || !TIME.test(body.closes)) return fail('Controlla gli orari.');

  const automatic = typeof body.automatic === 'boolean' ? body.automatic : settings.automatic;
  const codeChanged = Boolean(code) && code !== secrets.code;
  const wifiChanged = wifiName !== secrets.wifiName || Boolean(wifiPassword) && wifiPassword !== secrets.wifiPassword;
  await writeSetting(env, 'access', {
    opens: body.opens, closes: body.closes, automatic, codeChangedAt: codeChanged ? sqlTime() : settings.codeChangedAt,
    secret: await sealSecrets(env, { code: code || secrets.code, wifiName, wifiPassword: wifiPassword || secrets.wifiPassword })
  }, admin.id);
  if (codeChanged) await note('ACCESS_CODE_CHANGED');
  if (automatic !== settings.automatic) await note(automatic ? 'AUTOMATIC_ON' : 'AUTOMATIC_OFF');
  if (wifiChanged) await note('WIFI_CHANGED');
  if (body.opens !== settings.opens || body.closes !== settings.closes) await note('ACCESS_HOURS_CHANGED');
  return json({ success: true });
}
