// Self check-in: codice della cassetta, Wi-Fi, video e guida digitale. Usa le funzioni di admin.js e checkin.js.
const VIDEO_NAMES = { it: 'Italiano', en: 'Inglese' };
const GUIDE_PHOTOS = [
  ['facciata-ingresso-cortile.jpg', 'Ingresso del cortile'], ['facciata-02.jpg', 'Facciata'], ['camera-12.jpg', 'Porta della camera'], ['camera-01.jpg', 'Camera'], ['camera-02.jpg', 'Letto'], ['camera-04.jpg', 'Asciugamani'],
  ['camera-17.jpg', 'Macchina del caffè'], ['gallery-angolo-caffe.jpg', 'Angolo caffè'], ['gallery-tv-scrivania.jpg', 'TV'], ['gallery-scrivania.jpg', 'Scrivania'], ['camera-14.jpg', 'Climatizzatore'], ['camera-18.jpg', 'Armadio'],
  ['camera-08.jpg', 'Bagno'], ['camera-09.jpg', 'Doccia'], ['gallery-nicchia-bagno.jpg', 'Prodotti da bagno'], ['camera-10.jpg', 'Doccia esterna'], ['camera-11.jpg', 'Area relax'], ['camera-16.jpg', 'Tavolino esterno']
];
const ACCESS_TEXT = {
  IDENTITY: 'Chiuso: comparirà dopo il riconoscimento dal vivo.', SCHEDULED: 'Programmato: si aprirà da solo all’orario indicato.',
  OPEN: 'Aperto: l’ospite vede codice, video, istruzioni e Wi-Fi.', ENDED: 'Terminato: l’ospite non vede più le istruzioni.'
};
const localTime = value => `${date(value.slice(0, 10))}, ${value.slice(11)}`;
const labelled = (label, field) => { const wrap = el('label', '', label); wrap.append(field); return wrap; };
function inputField(name, value = '', props = {}) { const field = el(props.rows ? 'textarea' : 'input'); field.name = name; field.value = value; Object.assign(field, props); return field; }
const softButton = (text, work) => { const button = makeButton(text, 'secondary compact', event => { event.preventDefault(); work(button); }); button.type = 'button'; return button; };

/* ---------- dentro la registrazione ---------- */
function accessBlock(r) {
  const a = r.access, nodes = [el('p', `access-state A-${a.state}`, ACCESS_TEXT[a.state]), el('p', 'muted', `Dal ${localTime(a.from)} al ${localTime(a.until)}${a.custom ? ' · orario personalizzato' : ''}`)];
  if (!a.codeSet) nodes.unshift(el('p', 'notice bad', 'Il codice della cassetta non è ancora impostato: aprilo da «Accesso e Wi-Fi».'));
  if (a.seenAt) nodes.push(el('p', 'muted', `L’ospite ha visto il codice ${dateTime(a.seenAt)}.`));
  const form = el('form', 'access-window'), from = inputField('from', a.from, { type: 'datetime-local', required: true }), until = inputField('until', a.until, { type: 'datetime-local', required: true }), save = el('button', '', 'Salva orari'), tools = el('div', 'doc-tools');
  save.type = 'submit'; tools.append(save); if (a.custom) tools.append(softButton('Torna agli orari generali', button => checkinAction(button, r, 'set_access', { reset: true })));
  form.append(labelled('Disponibile dal', from), labelled('Fino al', until), tools);
  form.addEventListener('submit', event => { event.preventDefault(); checkinAction(save, r, 'set_access', { from: from.value, until: until.value }); });
  nodes.push(fold('Cambia gli orari per questo ospite', form));
  return block('Istruzioni di accesso', ...nodes);
}

/* ---------- codice, Wi-Fi e video ---------- */
function sendVideo(lang, file, onprogress) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', `${CHECKIN_API}video?lang=${lang}`); request.setRequestHeader('Content-Type', 'video/mp4');
    request.upload.onprogress = event => { if (event.lengthComputable) onprogress(Math.round(event.loaded / event.total * 100)); };
    request.onerror = () => reject(new Error('Connessione interrotta: riprova.'));
    request.onload = () => { let data = {}; try { data = JSON.parse(request.responseText); } catch { /* risposta non leggibile */ } if (request.status < 300) resolve(data); else reject(new Error(data.error || 'Caricamento non riuscito.')); };
    request.send(file);
  });
}
function videoRow(lang, video) {
  const row = el('div', 'video-row'), info = el('div', '', VIDEO_NAMES[lang]), tools = el('div', 'doc-tools'), stage = el('div'), pick = el('input'), choose = el('label', 'secondary compact file-button', video ? 'Sostituisci' : 'Carica il video');
  info.append(el('small', '', video ? `${(video.size / 1048576).toFixed(1).replace('.', ',')} MB · caricato ${dateTime(video.uploadedAt)}` : 'Nessun video'));
  pick.type = 'file'; pick.accept = 'video/mp4,.mp4'; choose.append(pick); tools.append(choose);
  pick.addEventListener('change', async () => {
    const file = pick.files[0]; if (!file) return;
    if (file.size > 90 * 1048576) { alert('Il video supera 90 MB: riducilo e riprova.'); pick.value = ''; return; }
    const progress = info.querySelector('small'); pick.disabled = true;
    try { await sendVideo(lang, file, value => { progress.textContent = value < 100 ? `Caricamento ${value}%` : 'Salvataggio…'; }); await refreshVideos(row.parentElement); }
    catch (error) { progress.textContent = error.message; pick.disabled = false; pick.value = ''; }
  });
  if (video) {
    const show = softButton('Guarda', () => {
      if (stage.firstChild) { stage.replaceChildren(); show.textContent = 'Guarda'; return; }
      const player = el('video'); player.controls = true; player.playsInline = true; player.src = `${CHECKIN_API}video?lang=${lang}&v=${encodeURIComponent(video.uploadedAt)}`; stage.append(player); show.textContent = 'Nascondi';
    });
    tools.append(show, softButton('Elimina', button => { if (confirm('Eliminare questo video?')) working(button, async () => { await api(`${CHECKIN_API}video?lang=${lang}`, { method: 'DELETE' }); await refreshVideos(row.parentElement); }); }));
  }
  const head = el('div', 'match'); head.append(info, tools); row.append(head, stage); return row;
}
async function refreshVideos(box, data) {
  const { videos } = data || await api(`${CHECKIN_API}access`);
  box.replaceChildren(...Object.keys(VIDEO_NAMES).map(lang => videoRow(lang, videos[lang])));
}

async function openAccess() {
  const a = await api(`${CHECKIN_API}access`), form = el('form', 'access-form'), save = el('button', '', 'Salva'), actions = el('div', 'dialog-actions');
  const code = inputField('code', '', { placeholder: a.codeSet ? 'Lascia vuoto per non cambiarlo' : 'Inserisci il codice', maxLength: 20, autocomplete: 'off' });
  const wifiName = inputField('wifiName', a.wifiName, { required: true, maxLength: 32, autocomplete: 'off' });
  const wifiPassword = inputField('wifiPassword', '', { placeholder: a.wifiPasswordSet ? 'Lascia vuoto per non cambiarla' : 'Inserisci la password', maxLength: 63, autocomplete: 'off' });
  const opens = inputField('opens', a.opens, { type: 'time', required: true }), closes = inputField('closes', a.closes, { type: 'time', required: true });
  const current = el('p', 'muted', `Codice: ${a.codeSet ? `impostato ${dateTime(a.codeChangedAt)}` : 'non impostato'}. Password Wi-Fi: ${a.wifiPasswordSet ? 'impostata' : 'non impostata'}.`);
  const reveal = softButton('Mostra i valori attuali', button => working(button, async () => { const s = await api(`${CHECKIN_API}access`, { method: 'POST', body: JSON.stringify({ reveal: true }) }); code.value = s.code; wifiPassword.value = s.wifiPassword; button.hidden = true; }));
  reveal.hidden = !a.codeSet && !a.wifiPasswordSet;
  const automatic = el('input'), automaticRow = el('label', 'check-row'); automatic.type = 'checkbox'; automatic.checked = a.automatic;
  automaticRow.append(automatic, el('span', '', 'Sblocco automatico dopo l’invio dei documenti'));
  save.type = 'submit'; actions.append(save);
  const pair = (...fields) => { const row = el('div', 'field-pair'); row.append(...fields); return row; };
  form.append(...[a.codeKnownBy > 0 && el('p', 'notice bad', `${plural(a.codeKnownBy, 'ospite già partito conosce', 'ospiti già partiti conoscono')} il codice attuale: ti conviene cambiarlo sulla cassetta e qui.`)].filter(Boolean),
    current, reveal, labelled('Codice della cassetta', code), pair(labelled('Nome della rete Wi-Fi', wifiName), labelled('Password Wi-Fi', wifiPassword)),
    pair(labelled('Istruzioni visibili dalle (giorno di arrivo)', opens), labelled('Istruzioni visibili fino alle (giorno di partenza)', closes)), automaticRow,
    el('p', 'muted', 'Vale per chi usa il link personale creato con «Invia link», senza cambiare le date. Il riconoscimento dal vivo dell’ospite resta un obbligo di legge: fallo dalla telecamera quando arriva. Se togli la spunta, il codice compare solo dopo la tua approvazione e il riconoscimento.'), actions);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const values = { ...Object.fromEntries([code, wifiName, wifiPassword, opens, closes].map(field => [field.name, field.value])), automatic: automatic.checked };
    if (await working(save, () => api(`${CHECKIN_API}access`, { method: 'POST', body: JSON.stringify(values) }))) { checkinDialog.close(); checkinNotice('Accesso e Wi-Fi salvati.'); }
  });
  const videos = el('div'); await refreshVideos(videos, a);
  showCheckinDialog('SELF CHECK-IN', 'Accesso e Wi-Fi', el('p', 'muted', 'L’ospite vede questi dati solo se la registrazione è approvata e nell’orario previsto.'), form,
    block('Video tutorial', el('p', 'muted', 'File MP4, massimo 90 MB. Se nel video si vede il codice, ricordati di rifarlo quando lo cambi.'), videos));
}

/* ---------- guida ---------- */
const photoUrl = name => name.startsWith('foto-') ? `${CHECKIN_API}photo?name=${name}` : `/assets/img/${name}`;
// Rimpicciolisce la foto e la riscrive in JPEG: così spariscono anche posizione e altri dati nascosti nel file.
async function preparePhoto(file) {
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error('Questa foto non si apre: prova con un file JPG o PNG.'); }
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height)), canvas = el('canvas');
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  const ink = canvas.getContext('2d'); ink.fillStyle = '#fff'; ink.fillRect(0, 0, canvas.width, canvas.height); ink.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .85));
  if (!blob) throw new Error('Questa foto non si apre: prova con un file JPG o PNG.');
  return blob;
}
// Riquadro 4:3 uguale a quello dell'ospite: la foto si trascina e si ingrandisce, il file originale non cambia.
const NO_CROP = { x: 50, y: 50, zoom: 1 };
function photoFrame(crop) {
  const frame = el('div', 'guide-frame'), image = el('img', 'guide-photo'), zoom = inputField('zoom', '', { type: 'range', min: '1', max: '3', step: '0.05' });
  const state = { ...NO_CROP, ...crop }, clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  frame.tabIndex = 0; frame.setAttribute('role', 'group'); frame.setAttribute('aria-label', 'Foto: spostala trascinando o con le frecce della tastiera'); image.alt = ''; image.draggable = false; frame.append(image);
  const draw = () => { image.style.objectPosition = image.style.transformOrigin = `${state.x}% ${state.y}%`; image.style.transform = `scale(${state.zoom})`; zoom.value = state.zoom; };
  const set = values => { Object.assign(state, values); draw(); };
  // Quanto la foto sporge dal riquadro, cioè di quanto si può spostare.
  const spare = () => { const { clientWidth: w, clientHeight: h } = frame, fit = Math.max(w / image.naturalWidth, h / image.naturalHeight) * state.zoom; return { x: image.naturalWidth * fit - w, y: image.naturalHeight * fit - h }; };
  const move = (dx, dy) => {
    if (!image.naturalWidth) return;
    let room = spare();
    if (room.x < 4 && room.y < 4) { state.zoom = 1.3; room = spare(); } // una foto che riempie esatta il riquadro non si potrebbe spostare
    set({ x: room.x < 1 ? state.x : Math.round(clamp(state.x - dx / room.x * 100, 0, 100) * 10) / 10, y: room.y < 1 ? state.y : Math.round(clamp(state.y - dy / room.y * 100, 0, 100) * 10) / 10 });
  };
  let last = null;
  frame.addEventListener('pointerdown', event => { if (event.button) return; last = [event.clientX, event.clientY]; frame.setPointerCapture(event.pointerId); });
  frame.addEventListener('pointermove', event => { if (!last) return; const dx = event.clientX - last[0], dy = event.clientY - last[1]; if (!dx && !dy) return; last = [event.clientX, event.clientY]; move(dx, dy); });
  for (const name of ['pointerup', 'pointercancel']) frame.addEventListener(name, () => { last = null; });
  frame.addEventListener('keydown', event => { const step = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[event.key]; if (step) { event.preventDefault(); move(...step); } });
  zoom.addEventListener('input', () => set({ zoom: Number(zoom.value) }));
  draw();
  return { frame, image, zoom, state, reset: () => set(NO_CROP) };
}
function moveTools(box, removeLabel, removeQuestion) {
  const tools = el('div', 'doc-tools');
  tools.append(softButton('Su', () => box.previousElementSibling?.before(box)), softButton('Giù', () => box.nextElementSibling?.after(box)), softButton(removeLabel, () => { if (confirm(removeQuestion)) box.remove(); }));
  return tools;
}
function guideItem(item = { visible: true }) {
  const box = el('details', 'checkin-fold guide-item'), title = el('summary'), grid = el('div', 'guide-fields'), shown = inputField('visible', '', { type: 'checkbox', checked: item.visible === true }), row = el('label', 'check-row');
  const fields = ['titleIt', 'titleEn', 'textIt', 'textEn', 'link'].map(name => inputField(name, item[name] || '', name.startsWith('text') ? { rows: 3, maxLength: 2000 } : { maxLength: name === 'link' ? 500 : 120 }));
  const photo = el('select'), view = photoFrame(item.crop); photo.name = 'photo'; photo.append(new Option('Nessuna foto', ''), ...GUIDE_PHOTOS.map(([file, label]) => new Option(label, file)));
  if (item.photo && !GUIDE_PHOTOS.some(([file]) => file === item.photo)) photo.append(new Option(item.photo.startsWith('foto-') ? 'Foto caricata' : item.photo, item.photo));
  photo.value = item.photo || '';
  const update = () => { title.textContent = `${fields[0].value || 'Nuova voce'}${shown.checked ? '' : ' · nascosta'}`; adjust.hidden = !photo.value; remove.hidden = !photo.value; const source = photo.value && photoUrl(photo.value); if (source && view.image.getAttribute('src') !== source) view.image.src = source; };
  const adjust = el('div', 'guide-adjust'), remove = softButton('Togli la foto', () => { photo.value = ''; view.reset(); update(); note.textContent = 'Foto tolta: premi «Salva la guida» in fondo.'; });
  adjust.append(view.frame, el('small', 'photo-note', 'Trascina la foto per centrarla.'), labelled('Ingrandisci', view.zoom), softButton('Rimetti al centro', view.reset));
  box.photoCrop = view.state;
  photo.addEventListener('input', view.reset); [fields[0], shown, photo].forEach(field => field.addEventListener('input', update)); update();
  const pick = el('input'), choose = el('label', 'secondary compact file-button', 'Carica una foto'), note = el('small', 'photo-note'), picture = el('div', 'guide-picture');
  pick.type = 'file'; pick.accept = 'image/jpeg,image/png,image/webp'; choose.append(pick); note.setAttribute('role', 'status'); const photoTools = el('div', 'doc-tools'); photoTools.append(choose, remove); picture.append(adjust, photoTools, note);
  pick.addEventListener('change', async () => {
    const file = pick.files[0]; if (!file) return;
    const save = box.closest('form')?.querySelector('[type="submit"]');
    pick.disabled = true; if (save) save.disabled = true; note.textContent = 'Caricamento…';
    try {
      const { photo: name } = await api(`${CHECKIN_API}photo`, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: await preparePhoto(file) });
      photo.append(new Option('Foto caricata', name)); photo.value = name; view.reset(); update(); note.textContent = 'Foto pronta: premi «Salva la guida» in fondo.';
    } catch (error) { note.textContent = error.message; }
    pick.disabled = false; pick.value = ''; if (save) save.disabled = false;
  });
  row.append(shown, el('span', '', 'Visibile agli ospiti'));
  grid.append(labelled('Titolo in italiano', fields[0]), labelled('Titolo in inglese', fields[1]), labelled('Testo in italiano', fields[2]), labelled('Testo in inglese', fields[3]), labelled('Foto', photo), labelled('Link (facoltativo)', fields[4]), picture, row, moveTools(box, 'Elimina la voce', 'Eliminare questa voce, con testi e foto?'));
  box.append(title, grid); return box;
}
function guideSection(section = { kind: 'GUIDE', items: [] }) {
  const box = el('details', 'checkin-fold guide-section'), title = el('summary'), items = el('div', 'guide-items'), titleIt = inputField('sectionIt', section.titleIt || '', { maxLength: 80 }), titleEn = inputField('sectionEn', section.titleEn || '', { maxLength: 80 }), pair = el('div', 'field-pair');
  box.dataset.kind = section.kind;
  const update = () => { title.textContent = `${titleIt.value || 'Nuova sezione'}${section.kind === 'ACCESS' ? ' · riservata' : ''}`; };
  titleIt.addEventListener('input', update); update();
  pair.append(labelled('Titolo in italiano', titleIt), labelled('Titolo in inglese', titleEn)); items.append(...section.items.map(guideItem));
  const tools = moveTools(box, 'Elimina la sezione', 'Eliminare questa sezione e tutte le sue voci?'); tools.prepend(softButton('Aggiungi una voce', () => { const item = guideItem(); item.open = true; items.append(item); item.querySelector('input').focus(); }));
  box.append(title, ...[section.kind === 'ACCESS' && el('p', 'muted', 'Visibile solo quando l’accesso è aperto, insieme al codice e al video.')].filter(Boolean), pair, items, tools); return box;
}
async function openGuide() {
  const { guide } = await api(`${CHECKIN_API}guide`), form = el('form', 'guide-form'), sections = el('div'), contacts = el('div'), save = el('button', '', 'Salva la guida'), actions = el('div', 'dialog-actions');
  form.noValidate = true; // le voci chiuse non possono mostrare gli avvisi del browser: controlla il server
  sections.append(...guide.sections.map(guideSection));
  const contact = (person = {}) => { const row = el('div', 'contact-row'); row.append(labelled('Nome', inputField('contactName', person.name || '', { maxLength: 40 })), labelled('WhatsApp', inputField('contactPhone', person.phone || '', { maxLength: 24, inputMode: 'tel', placeholder: '+39 …' })), softButton('Togli', () => row.remove())); return row; };
  contacts.append(...guide.contacts.map(contact));
  save.type = 'submit'; actions.append(softButton('Aggiungi una sezione', () => { const section = guideSection(); section.open = true; sections.append(section); section.querySelector('input').focus(); }), save);
  form.append(block('Contatti WhatsApp', contacts, softButton('Aggiungi un contatto', () => contacts.append(contact()))), block('Sezioni', sections), actions);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const value = (box, name) => box.querySelector(`[name="${name}"]`).value;
    const result = {
      revision: guide.revision, contacts: [...contacts.children].map(row => ({ name: value(row, 'contactName'), phone: value(row, 'contactPhone') })),
      sections: [...sections.children].map(box => ({ kind: box.dataset.kind, titleIt: value(box, 'sectionIt'), titleEn: value(box, 'sectionEn'), items: [...box.querySelector('.guide-items').children].map(item => ({ ...Object.fromEntries(['titleIt', 'titleEn', 'textIt', 'textEn', 'photo', 'link'].map(name => [name, value(item, name)])), crop: { ...item.photoCrop }, visible: item.querySelector('[name="visible"]').checked })) }))
    };
    if (await working(save, () => api(`${CHECKIN_API}guide`, { method: 'POST', body: JSON.stringify({ guide: result }) }))) { checkinDialog.close(); checkinNotice('Guida salvata: gli ospiti vedono già la nuova versione.'); }
  });
  const hidden = guide.sections.flatMap(section => section.items).filter(item => !item.visible).length;
  showCheckinDialog('SELF CHECK-IN', 'Guida digitale', el('p', 'muted', `Apri una sezione per modificarla.${hidden ? ` ${plural(hidden, 'voce è nascosta', 'voci sono nascoste')} agli ospiti.` : ''}`), form);
}

$('#checkin-access').addEventListener('click', guarded(openAccess));
$('#checkin-guide').addEventListener('click', guarded(openGuide));
