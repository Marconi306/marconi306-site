import { accessSettings, accessState, accessWindow, availableVideos, readSecrets, readSetting } from '../../_lib/checkin-access.js';
import { currentRegistration } from '../../_lib/checkin-session.js';
import { audit, json, sameOrigin, withinLimit } from '../../_lib/security.js';

const visible = sections => sections.map(section => ({ ...section, items: section.items.filter(item => item.visible).map(({ visible: _, ...item }) => item) })).filter(section => section.items.length);

async function prepare(request, env) {
  if (!env.DATA_KEY) return { stop: json({ code: 'NOT_CONFIGURED' }, { status: 503 }) };
  const registration = await currentRegistration(request, env);
  if (!registration) return { stop: json({ code: 'SESSION_EXPIRED' }, { status: 401 }) };
  const settings = await accessSettings(env), state = accessState(registration, settings);
  if (state === 'NONE') return { stop: json({ code: 'NOT_AVAILABLE' }, { status: 403 }) };
  return { registration, settings, state };
}

// Guida del soggiorno. Le parti riservate si aggiungono solo quando l'accesso è aperto.
export async function onRequestGet({ request, env }) {
  const { stop, registration, settings, state } = await prepare(request, env);
  if (stop) return stop;
  const guide = await readSetting(env, 'guide'), sections = visible(guide.sections);
  const rules = await env.DB.prepare('SELECT version, content FROM house_rules WHERE version=?1').bind(registration.rules_version).first();
  const data = {
    state, ...accessWindow(registration, settings), contacts: guide.contacts, sections: sections.filter(section => section.kind !== 'ACCESS'),
    rules: rules ? { version: rules.version, sections: JSON.parse(rules.content) } : null, reserved: null
  };
  if (state === 'OPEN') {
    const secrets = await readSecrets(env, settings);
    data.reserved = {
      codeReady: Boolean(secrets.code), sections: sections.filter(section => section.kind === 'ACCESS'), videos: Object.entries(await availableVideos(env)).map(([lang, video]) => ({ lang, version: video.uploadedAt })),
      wifi: secrets.wifiPassword ? { name: secrets.wifiName, password: secrets.wifiPassword } : null
    };
  }
  return json(data);
}

// Il codice viaggia solo su richiesta esplicita dell'ospite, così resta traccia di quando è stato visto.
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ code: 'BAD_ORIGIN' }, { status: 403 });
  const { stop, registration, settings, state } = await prepare(request, env);
  if (stop) return stop;
  if (state !== 'OPEN') return json({ code: 'NOT_AVAILABLE' }, { status: 403 });
  if (!await withinLimit(env, 'access-code', registration.id, 40, 3600)) return json({ code: 'RATE_LIMITED' }, { status: 429 });
  const { code } = await readSecrets(env, settings);
  if (!code) return json({ code: 'NOT_AVAILABLE' }, { status: 404 });
  const first = await env.DB.prepare("UPDATE checkin_registrations SET access_seen_at=datetime('now') WHERE id=?1 AND access_seen_at IS NULL RETURNING id").bind(registration.id).first();
  if (first) await audit(env, { actorType: 'GUEST', action: 'ACCESS_CODE_SEEN', targetType: 'REGISTRATION', targetId: registration.id });
  return json({ mailboxCode: code });
}
