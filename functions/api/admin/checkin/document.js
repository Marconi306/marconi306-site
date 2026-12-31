import { unauthorized, verifyAdmin } from '../../../_lib/admin-auth.js';
import { imageResponse, readDocumentBytes, SIDES } from '../../../_lib/checkin-documents.js';
import { audit, json } from '../../../_lib/security.js';

const NAMES = { FRONT: 'fronte', BACK: 'retro', BOTH: 'fronte-retro' };

export async function onRequestGet({ request, env }) {
  const admin = await verifyAdmin(request, env);
  if (!admin) return unauthorized();
  const query = new URL(request.url).searchParams, id = query.get('id') || '', position = Number(query.get('position')), side = query.get('side'), download = query.get('download') === '1';
  if (![1, 2].includes(position) || !SIDES.includes(side)) return json({ error: 'Richiesta non valida.' }, { status: 400 });
  // I documenti di una registrazione non ancora inviata non sono consultabili.
  const row = await env.DB.prepare("SELECT arrival_date FROM checkin_registrations WHERE id=?1 AND status<>'DRAFT'").bind(id).first();
  const bytes = row && await readDocumentBytes(env, id, position, side);
  if (!bytes) return json({ error: 'Documento non disponibile.' }, { status: 404 });
  await audit(env, { actorId: admin.id, action: download ? 'DOCUMENT_DOWNLOADED' : 'DOCUMENT_VIEWED', targetType: 'REGISTRATION', targetId: id, details: { position, side } });
  return imageResponse(bytes, download ? `documento-${row.arrival_date}-ospite${position}-${NAMES[side]}.jpg` : '');
}
