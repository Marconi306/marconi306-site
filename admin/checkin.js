// Sezione «Self check-in» della dashboard. Usa le funzioni comuni di admin.js.
const checkin = { items: [], filter: 'TO_VERIFY', settings: null };
const checkinDialog = $('#checkin-dialog');
const CHECKIN_API = '/api/admin/checkin/';
const CHECKIN_STATUS = { DRAFT: 'In compilazione', SUBMITTED: 'Da verificare', CHANGES_REQUESTED: 'Integrazione richiesta', APPROVED: 'Approvata', REJECTED: 'Rifiutata', REVOKED: 'Accesso revocato', CLOSED: 'Conclusa' };
const CHECKIN_FILTERS = [
  ['TO_VERIFY', 'Da verificare', ['SUBMITTED']], ['CHANGES', 'Integrazioni', ['CHANGES_REQUESTED']], ['APPROVED', 'Approvate', ['APPROVED']],
  ['DRAFT', 'Incomplete', ['DRAFT']], ['ARCHIVE', 'Archivio', ['REJECTED', 'REVOKED', 'CLOSED']], ['ALL', 'Tutte', Object.keys(CHECKIN_STATUS)]
];
const DOC_LABEL = { ID_CARD: 'Carta d’identità', PASSPORT: 'Passaporto', DRIVING_LICENCE: 'Patente di guida' };
const SIDE_LABEL = { FRONT: 'Fronte', BACK: 'Retro', BOTH: 'Fronte e retro' };
const METHOD_LABEL = { CAMERA: 'Telecamera all’ingresso', VIDEO_CALL: 'Videochiamata', IN_PERSON: 'Di persona' };
const HISTORY_LABEL = {
  LOGIN: 'Accesso alla dashboard', LOGOUT: 'Uscita dalla dashboard', LOGIN_FAILED: 'Accesso non riuscito', BOOKING_CREATED: 'Prenotazione creata', BOOKING_UPDATED: 'Prenotazione modificata', BOOKING_CANCELLED: 'Prenotazione annullata',
  PRICING_UPDATED: 'Prezzi modificati', PRICING_RESET: 'Prezzi ripristinati', BOOKING_EMAIL_RESENT: 'Email reinviate',
  CHECKIN_AUTO_APPROVED: 'Approvata in automatico', CHECKIN_NOT_AUTOMATIC: 'Non sbloccata da sola: da approvare', AUTOMATIC_ON: 'Sblocco automatico attivato', AUTOMATIC_OFF: 'Sblocco automatico disattivato', INVITE_TEXT_UPDATED: 'Messaggio del link modificato', CHECKIN_INVITED: 'Link del check-in inviato per email', CHECKIN_STARTED: 'Check-in iniziato', CHECKIN_RESUMED: 'Check-in ripreso dal link', CHECKIN_SUBMITTED: 'Registrazione inviata', CHECKIN_RESUBMITTED: 'Integrazione inviata',
  CHECKIN_VIEWED: 'Dati consultati', DOCUMENT_VIEWED: 'Documento visualizzato', DOCUMENT_DOWNLOADED: 'Documento scaricato', CHECKIN_APPROVED: 'Registrazione approvata', CHANGES_REQUESTED: 'Integrazione richiesta',
  CHECKIN_REJECTED: 'Registrazione rifiutata', ACCESS_REVOKED: 'Accesso revocato', IDENTITY_VERIFIED: 'Ospite riconosciuto dal vivo', IDENTITY_CLEARED: 'Riconoscimento annullato', BOOKING_LINKED: 'Prenotazione collegata', BOOKING_UNLINKED: 'Prenotazione scollegata',
  ALLOGGIATI_RECORDED: 'Ricevuta Alloggiati registrata, dati eliminati', DATA_ERASED: 'Dati eliminati su richiesta', REGISTRATION_DELETED: 'Registrazione eliminata', DRAFT_EXPIRED: 'Bozza scaduta ed eliminata', DOCUMENTS_EXPIRED: 'Immagini eliminate per scadenza', CHECKIN_EXPIRED: 'Dati eliminati per scadenza',
  RULES_PUBLISHED: 'Regolamento pubblicato', NOTIFICATIONS_UPDATED: 'Notifiche modificate', EMAIL_FAILED: 'Email non riuscita',
  ACCESS_CODE_SEEN: 'Codice visto dall’ospite', ACCESS_CODE_CHANGED: 'Codice della cassetta cambiato', ACCESS_SECRETS_VIEWED: 'Codice e password consultati', ACCESS_HOURS_CHANGED: 'Orari di accesso modificati', ACCESS_WINDOW_CHANGED: 'Orari dell’ospite modificati',
  WIFI_CHANGED: 'Wi-Fi modificato', VIDEO_UPDATED: 'Video caricato', VIDEO_REMOVED: 'Video eliminato', GUIDE_UPDATED: 'Guida modificata'
};
const CONTACT_LABEL = { WHATSAPP: 'WhatsApp', SMS: 'SMS', EMAIL: 'Solo email' };
// Messaggi pronti nella lingua dell'ospite: solo stato e link, mai codici o dati personali.
const GUEST_MESSAGES = {
  it: { APPROVED: 'Ciao! La tua registrazione per Marconi306 è approvata. Qui trovi i prossimi passi: {link}', VERIFIED: 'Ciao! Il riconoscimento è completato. Qui trovi le istruzioni per entrare, o l’orario in cui compariranno: {link}', CHANGES_REQUESTED: 'Ciao! Per completare la registrazione a Marconi306 manca un piccolo dettaglio. Lo trovi qui: {link}', REJECTED: 'Ciao, non abbiamo potuto approvare la registrazione per Marconi306. Rispondi a questo messaggio e troviamo una soluzione.', REVOKED: 'Ciao, l’accesso a Marconi306 è stato sospeso. Rispondi a questo messaggio per qualsiasi chiarimento.' },
  en: { APPROVED: 'Hi! Your registration for Marconi306 is approved. You will find the next steps here: {link}', VERIFIED: 'Hi! Your identity check is complete. Here are your entry instructions, or the time they will appear: {link}', CHANGES_REQUESTED: 'Hi! One small detail is missing to complete your registration at Marconi306. You will find it here: {link}', REJECTED: 'Hi, we were unable to approve your registration for Marconi306. Reply to this message and we will find a solution.', REVOKED: 'Hi, your access to Marconi306 has been suspended. Reply to this message if you have any questions.' }
};
const countryNames = new Intl.DisplayNames(['it'], { type: 'region' });
const el = (tag, className = '', text = '') => { const node = document.createElement(tag); if (className) node.className = className; if (text !== '') node.textContent = text; return node; };
const pick = key => CHECKIN_FILTERS.find(item => item[0] === key)[2];

function clearCheckins() { checkin.items = []; checkin.settings = null; $('#checkin-list').replaceChildren(); $('#checkin-tabs').replaceChildren(); $('#checkin-content').replaceChildren(); }

async function loadCheckins() {
  $('#checkin-loading').hidden = false;
  try { checkin.items = (await api(`${CHECKIN_API}registrations`)).registrations; renderCheckins(); }
  catch (error) { checkinNotice(error.message, true); }
  finally { $('#checkin-loading').hidden = true; }
}
function checkinNotice(message, isError = false) {
  const box = $('#checkin-notice'); box.textContent = message; box.classList.toggle('bad', isError); box.hidden = false;
  clearTimeout(checkinNotice.timer); checkinNotice.timer = setTimeout(() => { box.hidden = true; }, 7000);
}

// Chi usa il link personale non scrive il nome: si prende dalla prenotazione, altrimenti si legge sul documento.
function whoIs(item, names) {
  if (names) return names;
  if (item.status === 'DRAFT') return 'Ospite in compilazione';
  if (item.status === 'CLOSED' || item.dataDeletedAt) return 'Dati eliminati';
  const booking = item.bookingId && state.bookings.find(b => b.id === item.bookingId);
  return booking ? guestName(booking) : 'Ospite: nome sul documento';
}
function renderCheckins() {
  $('#checkin-tabs').replaceChildren(...CHECKIN_FILTERS.map(([key, label, statuses]) => {
    const button = el('button', `tab ${key === checkin.filter ? 'on' : ''}`), n = checkin.items.filter(item => statuses.includes(item.status)).length;
    button.type = 'button'; button.setAttribute('aria-pressed', String(key === checkin.filter));
    button.append(label, el('span', key === 'TO_VERIFY' && n ? 'count hot' : 'count', String(n)));
    button.addEventListener('click', () => { checkin.filter = key; renderCheckins(); });
    return button;
  }));
  const shown = checkin.items.filter(item => pick(checkin.filter).includes(item.status));
  $('#checkin-empty').hidden = shown.length > 0;
  $('#checkin-list').replaceChildren(...shown.map(item => {
    const card = el('article', 'booking-card checkin-card'), who = el('div'), when = el('div'), next = el('div'), open = makeButton('Apri', 'secondary', () => openCheckin(item.id));
    const line = el('div', 'guest-line'); line.append(el('span', `status S-${item.status}`, CHECKIN_STATUS[item.status]));
    who.append(line, el('h3', '', whoIs(item, item.names.join(', '))));
    when.append(el('strong', '', `${date(item.arrivalDate)} → ${date(item.departureDate)}`), el('p', 'muted', plural(item.guestsCount || 0, 'ospite', 'ospiti')));
    next.append(el('p', 'muted', nextStepText(item)));
    open.setAttribute('aria-label', `Apri la registrazione di ${item.names.join(', ') || date(item.arrivalDate)}`);
    const erase = makeButton('Elimina', 'secondary erase', event => deleteCheckin(event.currentTarget, item)), buttons = el('div', 'card-buttons');
    erase.setAttribute('aria-label', `Elimina la registrazione di ${item.names.join(', ') || date(item.arrivalDate)}`); buttons.append(open, erase);
    card.append(who, when, next, buttons); return card;
  }));
}
function nextStepText(item) {
  if (item.status === 'SUBMITTED') return `Inviata ${dateTime(item.submittedAt)}`;
  if (item.status === 'APPROVED') return item.receipt ? 'Comunicata ad Alloggiati Web' : item.identityVerifiedAt ? 'Da comunicare ad Alloggiati Web' : 'Da riconoscere all’arrivo';
  if (item.status === 'CHANGES_REQUESTED') return 'In attesa dell’ospite';
  return `Aggiornata ${dateTime(item.updatedAt)}`;
}

/* ---------- finestra ---------- */
function showCheckinDialog(eyebrow, title, ...nodes) {
  $('#checkin-eyebrow').textContent = eyebrow; $('#checkin-title-text').textContent = title;
  $('#checkin-content').replaceChildren(...nodes.filter(Boolean));
  if (!checkinDialog.open) checkinDialog.showModal();
  checkinDialog.scrollTop = 0;
}
// WhatsApp o SMS si aprono con il testo già scritto: resta solo da premere invio.
function messageBlock(r) {
  const text = r.phone && !r.receipt && GUEST_MESSAGES[r.locale === 'en' ? 'en' : 'it'][r.status === 'APPROVED' && r.identityVerifiedAt ? 'VERIFIED' : r.status]?.replace('{link}', `${location.origin}/check-in`);
  if (!text) return null;
  const whatsapp = makeLink('Avvisa su WhatsApp', `https://wa.me/${r.phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`, ''), sms = makeLink('Avvisa via SMS', `sms:${r.phone}?&body=${encodeURIComponent(text)}`, '');
  sms.removeAttribute('target');
  const links = r.contactBy === 'SMS' ? [sms, whatsapp] : [whatsapp, sms], tools = el('div', 'doc-tools');
  links[0].className = 'send-link'; links[1].className = 'secondary'; tools.append(...links);
  return block('Avvisa l’ospite', el('p', 'muted', `Preferisce ${CONTACT_LABEL[r.contactBy]}. Il messaggio è già scritto: controllalo e premi invio. L’SMS si apre meglio dal telefono.`), tools);
}
function facts(rows) {
  const grid = el('div', 'detail-grid');
  for (const [label, value] of rows) { const box = el('div', 'detail'); box.append(el('span', '', label), el('strong', '', String(value ?? '') || '—')); grid.append(box); }
  return grid;
}
function block(title, ...nodes) { const section = el('section', 'checkin-block'); section.append(el('h3', '', title), ...nodes.filter(Boolean)); return section; }
async function working(button, work) {
  button.disabled = true;
  try { return await work(); } catch (error) { alert(error.message); return null; } finally { button.disabled = false; }
}
async function deleteCheckin(button, r) {
  const who = (r.name || (r.names || []).join(', ')) || 'questo ospite', stay = `${date(r.arrivalDate)} → ${date(r.departureDate)}`;
  const warning = r.receipt ? '\n\nATTENZIONE: qui c’è il riferimento della ricevuta Alloggiati Web. Controlla di aver già salvato la ricevuta: va conservata per 5 anni.'
    : r.status === 'APPROVED' ? '\n\nATTENZIONE: è approvata. L’ospite non potrà più vedere codice e istruzioni. Se deve ancora arrivare o va comunicato ad Alloggiati Web, non eliminarla.' : '';
  if (!confirm(`Eliminare per sempre la registrazione di ${who} (${stay})?\nSi cancellano dati e documenti e non si possono recuperare. La prenotazione non viene toccata.${warning}`)) return;
  if (!await working(button, () => api(`${CHECKIN_API}registrations`, { method: 'POST', body: JSON.stringify({ id: r.id, action: 'delete' }) }))) return;
  if (checkinDialog.open) checkinDialog.close();
  await loadCheckins(); checkinNotice('Registrazione eliminata.');
}
async function checkinAction(button, r, action, extra = {}) {
  const result = await working(button, () => api(`${CHECKIN_API}registrations`, { method: 'POST', body: JSON.stringify({ id: r.id, action, ...extra }) }));
  if (!result) return;
  await Promise.all([openCheckin(r.id), loadCheckins()]);
  if (result.email) checkinDialogNote(result.email === 'SENT' ? 'Fatto. L’ospite è stato avvisato via email.' : result.email === 'NONE' ? 'Fatto. L’ospite non ha lasciato recapiti: avvisalo tu nella chat in cui gli hai mandato il link.' : result.email === 'OFF' ? 'Fatto. Le email all’ospite sono disattivate: avvisalo tu.' : 'Fatto, ma l’email all’ospite non è partita: avvisalo tu.', result.email === 'FAILED');
}
function checkinDialogNote(message, isError) { $('#checkin-content').prepend(el('p', `notice ${isError ? 'bad' : ''}`, message)); checkinDialog.scrollTop = 0; }

const place = (country, city, province) => country === 'IT' ? `${city} (${province})` : country ? countryNames.of(country) : '';
const guestRows = guest => [
  ['Cognome', guest.data.lastName], ['Nome', guest.data.firstName], ['Sesso', guest.data.sex === 'M' ? 'Maschile' : 'Femminile'], ['Data di nascita', guest.data.birthDate.split('-').reverse().join('/')],
  ['Luogo di nascita', place(guest.data.birthCountry, guest.data.birthPlace, guest.data.birthProvince)], ['Cittadinanza', countryNames.of(guest.data.citizenship)],
  ['Documento', DOC_LABEL[guest.docType]], ['Numero', guest.data.docNumber], ['Rilasciato da', place(guest.data.issueCountry, guest.data.issuePlace, guest.data.issueProvince)]
];

// Le immagini si caricano solo su richiesta: ogni apertura resta nel registro.
function documentView(r, item) {
  const url = `${CHECKIN_API}document?id=${encodeURIComponent(r.id)}&position=${item.position}&side=${item.side}`, box = el('div', 'doc-view'), stage = el('div', 'doc-stage'), tools = el('div', 'doc-tools');
  let turn = 0;
  const show = makeButton(`Mostra ${SIDE_LABEL[item.side].toLowerCase()}`, 'secondary compact', () => working(show, async () => {
    if (stage.firstChild) { URL.revokeObjectURL(stage.firstChild.src); stage.replaceChildren(); rotate.hidden = true; show.textContent = `Mostra ${SIDE_LABEL[item.side].toLowerCase()}`; return; }
    const response = await fetch(url);
    if (!response.ok) throw new Error('Documento non disponibile.');
    const image = el('img'); image.alt = `${SIDE_LABEL[item.side]} del documento, ospite ${item.position}`; image.src = URL.createObjectURL(await response.blob());
    stage.replaceChildren(image); rotate.hidden = false; show.textContent = 'Nascondi';
  }));
  const rotate = makeButton('Ruota', 'secondary compact', () => { turn = (turn + 1) % 4; stage.dataset.turn = turn; });
  rotate.hidden = true;
  const save = el('a', 'secondary compact', 'Scarica'); save.href = `${url}&download=1`; save.setAttribute('download', '');
  tools.append(show, rotate, save); box.append(tools, stage); return box;
}

function messageForm(label, buttonText, className, required, send) {
  const form = el('form', 'checkin-message'), field = el('label', '', label), area = el('textarea'), submit = el('button', className, buttonText);
  area.rows = 3; area.maxLength = 1000; area.required = required; field.append(area); submit.type = 'submit'; form.append(field, submit);
  form.addEventListener('submit', event => { event.preventDefault(); send(submit, area.value); });
  return form;
}
function fold(title, node) { const details = el('details', 'checkin-fold'); details.append(el('summary', '', title), node); return details; }

async function openCheckin(id) {
  let r;
  try { r = (await api(`${CHECKIN_API}registrations?id=${encodeURIComponent(id)}`)).registration; } catch (error) { checkinNotice(error.message, true); return; }
  const names = r.name || r.guests.filter(guest => guest.data).map(guest => `${guest.data.firstName} ${guest.data.lastName}`).join(', ');
  const live = ['SUBMITTED', 'CHANGES_REQUESTED', 'APPROVED'].includes(r.status), nodes = [el('span', `status S-${r.status}`, CHECKIN_STATUS[r.status])];
  if (r.manualReason) nodes.push(el('p', 'notice', `Non si è sbloccata da sola. ${r.manualReason} Se riconosci l’ospite, premi «Approva la registrazione».`));
  if (live && r.overlapping) nodes.push(el('p', 'notice bad', 'Attenzione: esiste un’altra registrazione per date sovrapposte.'));
  if (r.booking && r.booking.status !== 'CONFIRMED') nodes.push(el('p', 'notice bad', 'Attenzione: la prenotazione collegata non è più confermata.'));
  nodes.push(messageBlock(r));
  nodes.push(facts([['Soggiorno', `${date(r.arrivalDate)} → ${date(r.departureDate)}`], ['Ospiti', r.guestsCount], ['Email', r.contactBy === 'NONE' ? 'Non richiesta' : r.email], ...(r.phone ? [['Cellulare', `${r.phone} · ${CONTACT_LABEL[r.contactBy]}`]] : []), ['Lingua', r.locale === 'en' ? 'Inglese' : 'Italiano'],
    ['Inviata', dateTime(r.submittedAt)], ['Regolamento', r.rulesVersion ? `Versione ${r.rulesVersion}, accettato ${dateTime(r.rulesAcceptedAt)}` : '—'],
    ...(r.reviewedAt ? [['Ultima decisione', `${r.reviewedBy || 'Automatica'} · ${dateTime(r.reviewedAt)}`]] : []), ...(r.receipt ? [['Alloggiati Web', `${r.receipt} · ${dateTime(r.receiptAt)}`]] : [])]));
  if (r.message) nodes.push(block('Messaggio inviato all’ospite', el('div', 'notes', r.message)));
  if (r.status === 'DRAFT') nodes.push(el('p', 'muted', 'L’ospite non ha ancora inviato la registrazione. Dati e documenti saranno visibili solo dopo l’invio.'));

  for (const guest of r.guests) {
    const docs = r.documents.filter(item => item.position === guest.position);
    nodes.push(block(`Ospite ${guest.position}`, guest.data && facts(guestRows(guest)), ...docs.map(item => documentView(r, item)), !docs.length && el('p', 'muted', 'Immagini del documento non più conservate.')));
  }
  if (r.dataDeletedAt) nodes.push(el('p', 'muted', `Documenti e dati anagrafici eliminati ${dateTime(r.dataDeletedAt)}.`));
  if (live) nodes.push(bookingBlock(r));
  if (r.status === 'APPROVED') nodes.push(arrivalBlock(r), accessBlock(r));
  nodes.push(decisionBlock(r), fold('Storia di questa registrazione', historyList(r.id)));
  showCheckinDialog('SELF CHECK-IN', whoIs(r, names), ...nodes);
}

function bookingBlock(r) {
  if (r.booking) {
    const row = el('div', 'match'); row.append(el('div', '', `${r.booking.name} · ${date(r.booking.start)} → ${date(r.booking.end)} · ${sourceLabel(r.booking.source)}`), makeButton('Scollega', 'secondary compact', event => checkinAction(event.currentTarget, r, 'unlink')));
    return block('Prenotazione collegata', row);
  }
  const rows = r.candidates.map(item => {
    const row = el('div', 'match'), info = el('div', '', `${item.name} · ${date(item.start)} → ${date(item.end)} · ${sourceLabel(item.source)}`);
    info.append(el('small', '', [item.exact ? 'stesse date' : 'date diverse', item.sameEmail && 'stessa email', item.guests !== r.guestsCount && `${plural(item.guests, 'ospite prenotato', 'ospiti prenotati')}`, item.taken && 'già collegata'].filter(Boolean).join(' · ')));
    const button = makeButton('Collega', 'secondary compact', event => checkinAction(event.currentTarget, r, 'link', { bookingId: item.id })); button.disabled = item.taken; row.append(info, button); return row;
  });
  const channel = { EXACT: 'soggiorno con le stesse date', OVERLAP: 'soggiorno con date diverse', NONE: 'nessun soggiorno in queste date', ERROR: 'calendario non raggiungibile' };
  return block('Prenotazione', ...(rows.length ? rows : [el('p', 'muted', 'Nessuna prenotazione in archivio per queste date.')]),
    ...r.channels.filter(item => channel[item.state]).map(item => el('p', `channel ${item.state}`, `Calendario ${item.name}: ${channel[item.state]}.`)));
}

function arrivalBlock(r) {
  const nodes = [];
  if (r.identityVerifiedAt) {
    const row = el('div', 'match'); row.append(el('div', '', `Riconosciuto da ${r.identityVerifiedBy || '—'} · ${METHOD_LABEL[r.identityMethod]} · ${dateTime(r.identityVerifiedAt)}`));
    if (!r.receipt) row.append(makeButton('Annulla', 'secondary compact', event => checkinAction(event.currentTarget, r, 'clear_identity')));
    nodes.push(row);
  } else {
    const form = el('form', 'inline-form'), select = el('select'), submit = el('button', '', 'Ospite riconosciuto');
    select.setAttribute('aria-label', 'Come hai riconosciuto l’ospite'); select.required = true;
    select.append(new Option('Come l’hai riconosciuto?', ''), ...Object.entries(METHOD_LABEL).map(([value, label]) => new Option(label, value)));
    form.append(select, submit); form.addEventListener('submit', event => { event.preventDefault(); checkinAction(submit, r, 'verify_identity', { method: select.value }); });
    nodes.push(el('p', 'muted', 'All’arrivo confronta dal vivo il volto di ogni ospite con il documento. La sola foto del documento non basta.'), form);
  }
  if (!r.receipt && r.identityVerifiedAt) {
    const typed = r.guests.some(guest => guest.data), nights = Math.round((new Date(r.departureDate) - new Date(r.arrivalDate)) / 86400000);
    const text = r.guests.filter(guest => guest.data).map(guest => [`OSPITE ${guest.position}`, `Arrivo: ${r.arrivalDate.split('-').reverse().join('/')}`, `Giorni di permanenza: ${nights}`, ...guestRows(guest).map(([label, value]) => `${label}: ${value}`)].join('\n')).join('\n\n');
    const copy = makeButton('Copia i dati per Alloggiati', 'secondary', async () => { try { await navigator.clipboard.writeText(text); copy.textContent = 'Copiati'; } catch { alert(text); } });
    const form = el('form', 'inline-form'), input = el('input'), submit = el('button', '', 'Registra ricevuta ed elimina i dati');
    input.required = true; input.maxLength = 120; input.placeholder = 'Riferimento della ricevuta'; input.setAttribute('aria-label', 'Riferimento della ricevuta Alloggiati Web'); form.append(input, submit);
    form.addEventListener('submit', event => { event.preventDefault(); if (confirm('Hai scaricato la ricevuta da Alloggiati Web? Documenti e dati anagrafici saranno eliminati definitivamente e non si potranno recuperare.')) checkinAction(submit, r, 'receipt', { receipt: input.value }); });
    nodes.push(el('p', 'muted', 'Comunica gli ospiti ad Alloggiati Web entro 24 ore dall’arrivo (entro 6 ore per soggiorni di una sola giornata). Scarica e conserva la ricevuta per 5 anni.'), makeLink('Apri Alloggiati Web', 'https://alloggiatiweb.poliziadistato.it/', 'secondary'), typed ? copy : el('p', 'muted', `I dati si leggono dalle foto dei documenti qui sopra. Arrivo ${date(r.arrivalDate)}, giorni di permanenza: ${nights}.`), form);
  }
  return block('Arrivo', ...nodes);
}

function decisionBlock(r) {
  const nodes = [], ask = (label, text, className, required, action, question) => fold(text, messageForm(label, text, className, required, (button, message) => { if (!question || confirm(question)) checkinAction(button, r, action, { message }); }));
  if (r.status === 'SUBMITTED') nodes.push(makeButton('Approva la registrazione', '', event => checkinAction(event.currentTarget, r, 'approve')));
  if (r.status === 'REJECTED' || r.status === 'REVOKED') nodes.push(makeButton(r.status === 'REVOKED' ? 'Autorizza di nuovo' : 'Approva comunque', '', event => checkinAction(event.currentTarget, r, 'approve')));
  if (['SUBMITTED', 'APPROVED'].includes(r.status) && !r.dataDeletedAt) nodes.push(ask('Che cosa deve integrare l’ospite? (nella sua lingua)', 'Chiedi integrazioni', '', true, 'request_changes'));
  if (['SUBMITTED', 'CHANGES_REQUESTED'].includes(r.status)) nodes.push(ask('Messaggio per l’ospite (facoltativo)', 'Rifiuta la registrazione', 'danger', false, 'reject', 'Rifiutare questa registrazione?'));
  if (r.status === 'APPROVED') nodes.push(ask('Messaggio per l’ospite (facoltativo)', 'Revoca l’accesso', 'danger', false, 'revoke', 'Revocare l’accesso? L’ospite non vedrà più le istruzioni.'));
  nodes.push(makeButton('Elimina la registrazione', 'secondary erase', event => deleteCheckin(event.currentTarget, r)));
  return nodes.length ? block('Decisione', ...nodes) : null;
}

/* ---------- registro ---------- */
function historyList(id = '') {
  const box = el('div', 'history'), more = makeButton('Mostra altre', 'secondary compact', () => load());
  let before = '';
  const load = () => working(more, async () => {
    const data = await api(`${CHECKIN_API}history?${new URLSearchParams({ ...(id && { id }), ...(before && { before }) })}`);
    for (const entry of data.entries) {
      const row = el('div', 'history-row'), d = entry.details || {}, who = entry.actorType === 'ADMIN' ? entry.actor || 'Amministratore' : entry.actorType === 'GUEST' ? 'Ospite' : 'Sistema';
      const extra = [d.lang && (d.lang === 'it' ? 'italiano' : 'inglese'), d.position && `ospite ${d.position}`, d.arrival && `arrivo ${date(d.arrival)}`, d.receipt && `ricevuta ${d.receipt}`, d.side && SIDE_LABEL[d.side].toLowerCase(), d.method && METHOD_LABEL[d.method], d.recipient && (d.recipient === 'OWNER' ? 'a voi' : 'all’ospite'), !id && entry.targetType === 'REGISTRATION' && entry.arrivalDate && `arrivo ${date(entry.arrivalDate)}`].filter(Boolean).join(' · ');
      row.append(el('time', '', dateTime(entry.at)), el('strong', '', HISTORY_LABEL[entry.action] || entry.action), el('span', '', [who, extra].filter(Boolean).join(' · '))); box.insertBefore(row, more);
      before = entry.id;
    }
    if (!data.entries.length && !box.querySelector('.history-row')) box.prepend(el('p', 'muted', 'Nessuna operazione.'));
    more.hidden = !data.more;
  });
  box.append(more); load(); return box;
}

/* ---------- regolamento e notifiche ---------- */
async function openRules() {
  const data = await api(`${CHECKIN_API}settings`), form = el('form', 'rules-form'), sections = el('div');
  const input = (name, label, value, long) => { const wrap = el('label', '', label), field = el(long ? 'textarea' : 'input'); field.name = name; field.value = value || ''; field.required = true; field.maxLength = long ? 2000 : 120; if (long) field.rows = 4; wrap.append(field); return wrap; };
  const add = (section = {}) => {
    const box = el('fieldset', 'rules-section'), tools = el('div', 'doc-tools');
    tools.append(makeButton('Su', 'secondary compact', event => { event.preventDefault(); box.previousElementSibling?.before(box); }), makeButton('Giù', 'secondary compact', event => { event.preventDefault(); box.nextElementSibling?.after(box); }), makeButton('Togli', 'secondary compact', event => { event.preventDefault(); if (confirm('Togliere questa sezione?')) box.remove(); }));
    box.append(input('titleIt', 'Titolo in italiano', section.titleIt), input('titleEn', 'Titolo in inglese', section.titleEn), input('textIt', 'Testo in italiano', section.textIt, true), input('textEn', 'Testo in inglese', section.textEn, true), tools);
    sections.append(box); return box;
  };
  data.rules.sections.forEach(add);
  const plus = makeButton('Aggiungi una sezione', 'secondary', event => { event.preventDefault(); add().querySelector('input').focus(); }), save = el('button', '', 'Pubblica nuova versione'), actions = el('div', 'dialog-actions');
  save.type = 'submit'; actions.append(plus, save); form.append(sections, actions);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!confirm('Pubblicare il nuovo regolamento? Chi non ha ancora inviato la registrazione dovrà accettare questa versione.')) return;
    const list = [...sections.children].map(box => Object.fromEntries([...box.querySelectorAll('[name]')].map(field => [field.name, field.value])));
    const result = await working(save, () => api(`${CHECKIN_API}settings`, { method: 'POST', body: JSON.stringify({ rules: { baseVersion: data.rules.version, sections: list } }) }));
    if (result) { checkinDialog.close(); checkinNotice(`Regolamento pubblicato: versione ${result.version}.`); }
  });
  showCheckinDialog('SELF CHECK-IN', 'Regolamento', el('p', 'muted', `Versione ${data.rules.version}, pubblicata ${dateTime(data.rules.publishedAt)}. Le versioni già accettate dagli ospiti restano conservate.`), form);
}

async function openNotifications() {
  const data = await api(`${CHECKIN_API}settings`), n = data.notifications, form = el('form'), save = el('button', '', 'Salva'), actions = el('div', 'dialog-actions');
  const toggle = (name, label) => { const row = el('label', 'check-row'), box = el('input'); box.type = 'checkbox'; box.name = name; box.checked = n[name]; row.append(box, el('span', '', label)); return row; };
  const emails = el('label', '', 'Indirizzi che ricevono gli avvisi (uno per riga)'), area = el('textarea'); area.rows = 3; area.name = 'recipients'; area.value = n.recipients.join('\n'); area.placeholder = data.defaultRecipient; emails.append(area);
  save.type = 'submit'; actions.append(save);
  form.append(toggle('ownerNew', 'Avvisaci quando arriva una nuova registrazione'), toggle('ownerChanges', 'Avvisaci quando un ospite invia un’integrazione'), toggle('guestStatus', 'Avvisa l’ospite a ogni cambio di stato'), emails, el('p', 'muted', `Se lasci vuoto, gli avvisi arrivano a ${data.defaultRecipient || 'nessun indirizzo'}.`), actions);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const values = { ownerNew: form.ownerNew.checked, ownerChanges: form.ownerChanges.checked, guestStatus: form.guestStatus.checked, recipients: area.value.split(/[\n,;]+/) };
    if (await working(save, () => api(`${CHECKIN_API}settings`, { method: 'POST', body: JSON.stringify({ notifications: values }) }))) { checkinDialog.close(); checkinNotice('Notifiche salvate.'); }
  });
  showCheckinDialog('SELF CHECK-IN', 'Notifiche', form);
}

/* ---------- invio del link ---------- */
const INVITE_TEXT = {
  it: `Ciao [Nome], ti aspettiamo a Marconi306! 😊

Per poter accedere a tutte le informazioni utili al tuo soggiorno, comprese le istruzioni e i codici di accesso alla struttura, ti chiediamo gentilmente di completare la procedura di self check-in online.

Ti basteranno pochi minuti e il tuo documento d'identità.

👉 [Link]

Una volta completata la procedura, avrai a disposizione tutte le informazioni necessarie per accedere autonomamente alla struttura e goderti il tuo soggiorno.

A presto!

Marconi306`,
  en: `Hi [Nome], we look forward to welcoming you at Marconi306! 😊

To access all the information for your stay, including the instructions and access codes for the property, please complete the online self check-in.

It only takes a few minutes and your ID document.

👉 [Link]

Once you have completed it, you will have everything you need to let yourself in and enjoy your stay.

See you soon!

Marconi306`
};
const INVITE_LINK = () => new RegExp(`${location.origin.replace(/[.]/g, '\\.')}/check-in(?:#soggiorno=[\\w.-]+)?`, 'g');
const inviteFill = (text, name, link = `${location.origin}/check-in`) => text.replace(/(,? ?)\[Nome\]/g, (match, before) => name ? before + name : '').replaceAll('[Link]', link);
// Dal messaggio modificato al testo da salvare: nome e link tornano segnaposto.
function inviteTemplate(text, base, name, link) {
  const original = new Map(base.split('\n').map(line => [inviteFill(line, name, link), line]));
  const found = name && new RegExp(`(?<!\\p{L})${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'gu');
  return text.trim().split('\n').map(line => original.get(line) ?? (found ? line.replace(found, '[Nome]') : line).replace(INVITE_LINK(), '[Link]')).join('\n');
}
// Senza prefisso si accettano solo i cellulari italiani; negli altri casi il prefisso va scritto.
function fullPhone(value) {
  const text = value.trim().replace(/^00/, '+'), digits = text.replace(/\D/g, '');
  if (text.startsWith('+')) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : '';
  return /^3\d{8,9}$/.test(digits) ? `+39${digits}` : /^393\d{8,9}$/.test(digits) ? `+${digits}` : '';
}
async function openInvite(booking = null) {
  let saved;
  try { saved = (await api(`${CHECKIN_API}settings`)).inviteTexts; } catch (error) { notify(error.message); checkinNotice(error.message, true); return; }
  const field = (label, node, wide) => { const wrap = el('label', wide ? 'manual-notes' : '', label); wrap.append(node); return wrap; };
  const choice = options => { const node = el('select'); for (const [value, text] of options) node.append(new Option(text, value)); return node; };
  const input = (type, placeholder = '') => { const node = el('input'); node.type = type; node.placeholder = placeholder; node.autocomplete = 'off'; node.maxLength = 160; return node; };
  const bookings = state.bookings.filter(b => b.status === 'CONFIRMED' && b.source !== 'BLOCK' && b.end_date >= isoToday()).sort((a, b) => a.start_date.localeCompare(b.start_date));
  const which = choice([['', 'Nessuna: scrivo io i dati'], ...bookings.map(b => [b.id, `${guestName(b)} · ${date(b.start_date)} → ${date(b.end_date)}`])]);
  const lang = choice([['it', 'Italiano'], ['en', 'Inglese']]), name = input('text'), phone = input('tel', '+39 333 1234567'), email = input('email'), text = el('textarea');
  const arrival = input('date'), departure = input('date'), stay = el('p', 'muted'); stay.setAttribute('role', 'status');
  let link = `${location.origin}/check-in`, request = 0;
  text.rows = 14; text.maxLength = 1000;
  const current = () => bookings.find(b => b.id === which.value);
  let edited = false;
  const ready = () => inviteFill(text.value, name.value.trim(), link).trim();
  // Il link personale dipende dalle date: finché non è pronto non si invia nulla.
  const relink = async () => {
    const turn = ++request, a = arrival.value, d = departure.value, buttons = [whatsapp, sms, mail, copy, save];
    let next = `${location.origin}/check-in`, note = 'Scegli le date: con il link personale l’ospite riceve le istruzioni senza aspettare. Senza date il link è quello generico e la registrazione va approvata da te.';
    if (a && d) {
      buttons.forEach(button => { button.disabled = true; });
      try { const result = await api(`${CHECKIN_API}invite?${new URLSearchParams({ arrival: a, departure: d, booking: which.value })}`); next = result.link; note = result.booked ? 'Link personale per queste date: dopo l’invio dei documenti si sblocca tutto da solo.' : 'Link personale: dopo l’invio dei documenti si sblocca tutto da solo. Attenzione però: per queste date non risulta una prenotazione, né sul sito né su Booking o Airbnb. Controlla che siano giuste.'; }
      catch (error) { note = error.message; }
      if (turn !== request) return;
      buttons.forEach(button => { button.disabled = false; });
    }
    link = next; stay.textContent = note;
    if (edited) text.value = text.value.replace(INVITE_LINK(), link); else write();
  };
  const base = () => saved[lang.value] || INVITE_TEXT[lang.value];
  const write = () => { text.value = inviteFill(base(), name.value.trim(), link); edited = false; restore.hidden = !saved[lang.value]; };
  const fill = () => { const b = current(); name.value = b?.first_name || ''; phone.value = b?.phone || ''; email.value = b?.email || ''; arrival.value = b?.start_date || ''; departure.value = b?.end_date || ''; edited = false; relink(); };
  for (const field of [arrival, departure]) field.addEventListener('change', relink);
  which.addEventListener('change', fill); lang.addEventListener('change', write);
  name.addEventListener('input', () => { if (!edited) write(); }); text.addEventListener('input', () => { edited = true; });
  const store = async (button, value, done) => {
    const code = lang.value;
    if (!await working(button, () => api(`${CHECKIN_API}settings`, { method: 'POST', body: JSON.stringify({ invite: { lang: code, text: value } }) }))) return;
    saved[code] = value; write(); info.textContent = done;
  };
  const save = makeButton('Salva questo testo', 'secondary compact', () => {
    const value = inviteTemplate(text.value, base(), name.value.trim(), link);
    if (!value.includes('[Link]')) { alert(`Nel messaggio manca il link del check-in. Aggiungi: ${location.origin}/check-in`); text.focus(); return; }
    if (!value.includes('[Nome]') && !confirm('Nel testo non c’è il nome dell’ospite, quindi il messaggio sarà uguale per tutti. Per inserirlo, annulla e scrivi [Nome] nel punto in cui lo vuoi.\n\nSalvare così?')) return;
    store(save, value, `Testo salvato in ${lang.value === 'en' ? 'inglese' : 'italiano'}: lo ritrovi la prossima volta. Il nome dell’ospite cambia da solo.`);
  });
  const restore = makeButton('Torna al testo originale', 'secondary compact', () => { if (confirm('Eliminare il testo salvato e tornare a quello originale?')) store(restore, '', 'Testo originale ripristinato.'); });
  const info = el('p', 'muted', 'Puoi modificare il messaggio qui sopra. Se non lo salvi, la modifica vale solo per questo invio.'); info.setAttribute('role', 'status');
  const withPhone = open => () => {
    const number = fullPhone(phone.value);
    if (!number) { alert('Scrivi il numero di cellulare. Se non è italiano, aggiungi il prefisso del Paese, per esempio +44.'); phone.focus(); return; }
    open(number, ready());
  };
  const whatsapp = makeButton('WhatsApp', 'send-link', withPhone((number, message) => window.open(`https://wa.me/${number.slice(1)}?text=${encodeURIComponent(message.replace(/\nMarconi306$/, '\n*Marconi306*'))}`, '_blank', 'noopener')));
  // Senza faccine l'SMS usa l'alfabeto normale e occupa (e costa) circa la metà.
  const sms = makeButton('SMS', 'secondary', withPhone((number, message) => { location.href = `sms:${number}?&body=${encodeURIComponent(message.replace(/ ?\p{Extended_Pictographic}\uFE0F? ?/gu, '').replaceAll('’', "'"))}`; }));
  const mail = makeButton('Email', 'secondary', async () => {
    if (!email.value.trim() || !email.checkValidity()) { alert('Scrivi un indirizzo email valido.'); email.focus(); return; }
    if (!confirm(`Inviare il link a ${email.value.trim()}?`)) return;
    if (await working(mail, () => api(`${CHECKIN_API}invite`, { method: 'POST', body: JSON.stringify({ email: email.value.trim(), lang: lang.value, message: ready(), bookingId: which.value }) }))) { checkinDialog.close(); notify('Link del check-in inviato per email.'); checkinNotice('Link del check-in inviato per email.'); }
  });
  const copy = makeButton('Copia messaggio', 'secondary', async () => {
    try { await navigator.clipboard.writeText(ready()); copy.textContent = 'Copiato'; setTimeout(() => { copy.textContent = 'Copia messaggio'; }, 2500); } catch { text.focus(); text.select(); }
  });
  const grid = el('div', 'manual-grid'), actions = el('div', 'dialog-actions invite-actions');
  grid.append(field('Prenotazione', which, true), field('Arrivo', arrival), field('Partenza', departure), stay, field('Nome', name), field('Lingua del messaggio', lang), field('Cellulare', phone), field('Email', email), field('Messaggio', text, true));
  const tools = el('div', 'doc-tools invite-save'); tools.append(save, restore);
  actions.append(whatsapp, sms, mail, copy);
  if (booking && bookings.some(b => b.id === booking.id)) which.value = booking.id;
  fill();
  showCheckinDialog('SELF CHECK-IN', 'Invia il link all’ospite', grid, tools, info, actions, el('p', 'muted', 'WhatsApp e SMS si aprono con il messaggio già scritto: devi solo premere invio. L’email parte subito. «Copia messaggio» serve per incollarlo nella chat di Booking o Airbnb.'));
}

const guarded = work => async () => { try { await work(); } catch (error) { checkinNotice(error.message, true); } };
$('#checkin-invite').addEventListener('click', () => openInvite());
$('#checkin-rules').addEventListener('click', guarded(openRules));
$('#checkin-notifications').addEventListener('click', guarded(openNotifications));
$('#checkin-history').addEventListener('click', () => showCheckinDialog('SELF CHECK-IN', 'Registro operazioni', historyList()));
$('#close-checkin-dialog').addEventListener('click', () => checkinDialog.close());
checkinDialog.addEventListener('close', () => { if (checkinDialog.open) return; checkinDialog.querySelectorAll('.doc-stage img').forEach(image => URL.revokeObjectURL(image.src)); $('#checkin-content').replaceChildren(); });
$('#refresh').addEventListener('click', loadCheckins);
