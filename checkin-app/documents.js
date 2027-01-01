import { h } from './dom.js?v=fa9182e217';
import { openFile } from './files.js?v=fa9182e217';
import { icon } from './icons.js?v=fa9182e217';
import { editImage, scanWithCamera } from './scanner.js?v=fa9182e217';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.pdf';
const touch = matchMedia('(pointer: coarse)').matches;
let revision = 0;

// Le foto restano in memoria sul dispositivo: partono solo con «Invia documenti».
// Ogni ospite: { passport, sides: { FRONT|BACK|BOTH: { blob, url, sent } } }
export const emptyGuest = () => ({ passport: false, sides: {} });
export function savedGuest(registration, position) {
  const sides = registration.documents.filter(item => item.position === position).map(item => item.side);
  return {
    passport: registration.guests.find(guest => guest.position === position)?.docType === 'PASSPORT',
    sides: Object.fromEntries(sides.map(side => [side, { sent: true, url: `/api/checkin/documents?position=${position}&side=${side}&v=${revision += 1}` }]))
  };
}
export function forget(guests) {
  for (const guest of guests) for (const item of Object.values(guest.sides)) if (item.blob) URL.revokeObjectURL(item.url);
}

export function documentBox({ guest, position, t, missing = [], onError }) {
  const box = h('section', { class: 'guest-docs' }), title = t('document', { n: position });

  function keep(side, result) {
    const target = result.both ? 'BOTH' : side;
    // Un'immagine con entrambe le facciate sostituisce le due singole, e viceversa.
    for (const other of target === 'BOTH' ? ['FRONT', 'BACK', 'BOTH'] : ['BOTH', target]) drop(other);
    guest.sides[target] = { blob: result.blob, url: URL.createObjectURL(result.blob), sent: false };
    missing = missing.filter(item => target !== 'BOTH' && item !== target);
  }
  function drop(side) {
    if (guest.sides[side]?.blob) URL.revokeObjectURL(guest.sides[side].url);
    delete guest.sides[side];
  }
  async function run(side, work) {
    box.setAttribute('aria-busy', 'true');
    try { await work(); } catch (error) { onError(error); } finally { box.removeAttribute('aria-busy'); }
    draw();
    box.querySelector(`[data-side=${side}],[data-side=BOTH]`)?.focus();
  }
  const label = side => `${side === 'FRONT' && guest.passport ? t('dataPage') : t(side)} · ${title}`;
  const photo = side => run(side, async () => { const result = await scanWithCamera(label(side), t); if (result) keep(side, result); });
  const choose = (side, file) => run(side, async () => {
    const opened = await openFile(file);
    if (opened.pages.length > 1 && !guest.passport) {
      for (const [n, target] of ['FRONT', 'BACK'].entries()) {
        const result = await editImage(label(target), t, { source: opened.pages[n] });
        if (!result) return;
        keep(target, result);
      }
      return;
    }
    const result = await editImage(label(side), t, { source: opened.pages[0], askBoth: opened.pdf && !guest.passport });
    if (result) keep(side, result);
  });
  const pickFile = side => {
    const input = h('input', { type: 'file', accept: ACCEPT, class: 'visually-hidden', tabIndex: -1, 'aria-hidden': 'true', onchange: () => { const file = input.files[0]; input.remove(); if (file) choose(side, file); } });
    input.addEventListener('cancel', () => input.remove());
    box.append(input);
    input.click();
  };

  // Su telefono e tablet si sceglie tra fotocamera e file; sul computer si apre subito la scelta del file.
  function ask(side) {
    const filled = guest.sides[side], target = side === 'BOTH' ? 'FRONT' : side;
    if (!touch && !filled) return pickFile(target);
    const close = next => { sheet.close(); sheet.remove(); next?.(); };
    const sheet = h('dialog', { class: 'sheet', 'aria-label': label(side), oncancel: event => { event.preventDefault(); close(); }, onclick: event => { if (event.target === sheet) close(); } },
      h('div', { class: 'sheet-body' }, h('h2', {}, label(side)),
        h('button', { type: 'button', class: 'btn primary', onclick: () => close(() => photo(target)) }, t('takePhoto')),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => close(() => pickFile(target)) }, t('chooseFile')),
        filled && h('button', { type: 'button', class: 'btn ghost danger', onclick: () => close(() => { drop(side); draw(); }) }, t('remove')),
        h('button', { type: 'button', class: 'link', onclick: () => close() }, t('cancel'))));
    document.body.append(sheet);
    sheet.showModal();
  }

  function tile(side) {
    const item = guest.sides[side], name = side === 'FRONT' && guest.passport ? t('dataPage') : t(side);
    return h('button', { type: 'button', class: `tile ${item ? 'filled' : ''} ${missing.includes(side) ? 'missing' : ''}`, 'data-side': side, 'aria-label': `${label(side)}: ${t(item ? 'change' : 'tile')}`, onclick: () => ask(side) },
      item ? h('img', { src: item.url, alt: '' }) : icon('camera'),
      h('strong', {}, item && icon('done', 'tick'), name), h('span', {}, t(item ? 'change' : 'tile')));
  }

  function draw() {
    const sides = guest.sides.BOTH ? ['BOTH'] : guest.passport ? ['FRONT'] : ['FRONT', 'BACK'];
    const names = missing.filter(side => sides.includes(side)).map(side => side === 'FRONT' && guest.passport ? t('dataPage') : t(side)).join(', ');
    box.classList.toggle('has-error', Boolean(names));
    box.replaceChildren(h('h2', {}, title), h('div', { class: `tiles ${sides.length === 1 ? 'one' : ''}` }, sides.map(tile)),
      h('label', { class: 'mini' }, h('input', { type: 'checkbox', checked: guest.passport, onchange: event => { guest.passport = event.target.checked; if (guest.passport) drop('BACK'); draw(); } }), h('span', {}, t('passport'))),
      names && h('p', { class: 'field-error', role: 'alert' }, t('missingPhoto', { side: names })));
  }
  draw();
  return box;
}
