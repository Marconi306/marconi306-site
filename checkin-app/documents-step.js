import { h } from './dom.js';
import { openFile } from './files.js';
import { editImage, scanWithCamera } from './scanner.js';
import { DOC_TYPES, missingSides } from './validate.js';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.pdf';
const thumbs = new Map(); // anteprime locali, solo in memoria
const readings = new Map(); // letture OCR in corso
let revision = 0;

export function forgetDocuments() {
  for (const url of thumbs.values()) URL.revokeObjectURL(url);
  thumbs.clear();
  readings.clear();
}

export async function documentReadings(limit = 15000) {
  const timeout = new Promise(resolve => setTimeout(resolve, limit, null));
  const out = {};
  await Promise.all([...readings].map(async ([position, reading]) => { out[position] = await Promise.race([reading, timeout]); }));
  return out;
}

export function documentsStep({ state, t, api, upload, card, choices, actions, sessionTools, reload, redraw, busy, handleError, nextStep, showStep }, errors = {}) {
  const r = state.registration;
  const sidesOf = position => r.documents.filter(item => item.position === position).map(item => item.side);
  const again = nextErrors => showStep(documentsStep({ state, t, api, upload, card, choices, actions, sessionTools, reload, redraw, busy, handleError, nextStep, showStep }, nextErrors));

  async function store(position, side, result) {
    const target = result.both ? 'BOTH' : side, id = `${position}-${target}`;
    await upload(position, target, result.blob);
    if (thumbs.has(id)) URL.revokeObjectURL(thumbs.get(id));
    thumbs.set(id, URL.createObjectURL(result.blob));
    const type = r.guests.find(guest => guest.position === position)?.docType;
    // La zona a lettura ottica è sul fronte del passaporto e sul retro delle carte elettroniche.
    if ((type === 'PASSPORT' && target === 'FRONT') || (type === 'ID_CARD' && target !== 'FRONT')) {
      readings.set(position, import('./ocr.js').then(module => module.readDocument(result.canvas)).catch(error => { console.warn('OCR non disponibile', error?.message); return null; }));
    }
  }
  const run = async work => {
    try { if (await work() !== false) { await reload(); redraw(); } } catch (error) { handleError(error); }
  };
  const photo = (position, side, label) => run(async () => {
    const result = await scanWithCamera(label, t);
    if (!result) return false;
    await store(position, side, result);
  });
  const choose = (position, side, label, file, passport) => run(async () => {
    const opened = await openFile(file);
    if (opened.pages.length > 1 && !passport) {
      let saved = false;
      for (const [n, target] of ['FRONT', 'BACK'].entries()) {
        const result = await editImage(`${t(target)} · ${t('guest', { n: position })}`, t, { source: opened.pages[n] });
        if (!result) return saved;
        await store(position, target, result);
        saved = true;
      }
      return true;
    }
    const result = await editImage(label, t, { source: opened.pages[0], askBoth: opened.pdf && !passport });
    if (!result) return false;
    await store(position, side, result);
  });

  function slot(position, side, passport, filled) {
    const name = side === 'FRONT' && passport ? t('dataPage') : t(side), label = `${name} · ${t('guest', { n: position })}`;
    const picker = text => h('label', { class: 'btn ghost' }, text, h('input', { type: 'file', accept: ACCEPT, class: 'visually-hidden', 'aria-label': `${text}: ${label}`, onchange: event => {
      const file = event.target.files[0];
      event.target.value = '';
      if (file) choose(position, side === 'BOTH' ? 'FRONT' : side, label, file, passport);
    } }));
    const buttons = h('div', { class: 'slot-actions' },
      h('button', { type: 'button', class: `btn ${filled ? 'ghost' : 'primary'}`, 'aria-label': `${t(filled ? 'redo' : 'takePhoto')}: ${label}`, onclick: () => photo(position, side === 'BOTH' ? 'FRONT' : side, label) }, t(filled ? 'redo' : 'takePhoto')),
      picker(t(filled ? 'replaceFile' : 'chooseFile')),
      filled && h('button', { type: 'button', class: 'link', 'aria-label': `${t('remove')}: ${label}`, onclick: () => run(async () => { await api(`documents?position=${position}&side=${side}`, 'DELETE'); thumbs.delete(`${position}-${side}`); readings.delete(position); }) }, t('remove')));
    return h('div', { class: `slot ${filled ? 'filled' : ''}` }, h('h3', {}, name),
      filled && h('img', { alt: label, src: thumbs.get(`${position}-${side}`) || `/api/checkin/documents?position=${position}&side=${side}&v=${revision += 1}` }), buttons);
  }

  const guests = Array.from({ length: r.guestsCount }, (_, i) => {
    const position = i + 1, type = r.guests.find(guest => guest.position === position)?.docType, sides = sidesOf(position), missing = errors[position] || [];
    const shown = !type ? [] : sides.includes('BOTH') ? ['BOTH'] : type === 'PASSPORT' ? ['FRONT'] : ['FRONT', 'BACK'];
    return h('div', { class: 'guest' }, h('h2', {}, t('guest', { n: position })),
      choices(`docType${position}`, DOC_TYPES.map(item => [item, t(item)]), type || '', value => run(() => api('registration', 'PUT', { guest: { position, docType: value } })), { label: t('docType'), error: missing.includes('TYPE') && 'REQUIRED' }),
      shown.map(side => slot(position, side, type === 'PASSPORT', sides.includes(side))),
      missing.length > 0 && !missing.includes('TYPE') && h('p', { class: 'field-error', role: 'alert' }, t('missingPhoto', { side: missing.map(side => type === 'PASSPORT' ? t('dataPage') : t(side)).join(', ') })));
  });

  return card(t('steps.documents'), t('documentsText'), h('p', { class: 'hint' }, t('documentsHint')), guests,
    actions(t('next'), button => {
      const found = {};
      for (let position = 1; position <= r.guestsCount; position += 1) {
        const missing = missingSides(r.guests.find(guest => guest.position === position)?.docType, sidesOf(position));
        if (missing.length) found[position] = missing;
      }
      if (Object.keys(found).length) return again(found);
      return busy(button, t(readings.size ? 'reading' : 'loading'), async () => { state.prefill = await documentReadings(); nextStep(); });
    }), sessionTools());
}
