import { documentBox, emptyGuest, forget, savedGuest } from './documents.js?v=2dfe26db9c';
import { h } from './dom.js?v=2dfe26db9c';
import { texts } from './i18n.js?v=2dfe26db9c';
import { icon, ruleIcon } from './icons.js?v=2dfe26db9c';
import { stayPage } from './stay.js?v=2dfe26db9c';
import { missingSides, parseStay, shiftDate, todayInRome } from './validate.js?v=2dfe26db9c';

const WHATSAPP = 'https://wa.me/393278562974';
const root = document.getElementById('app');
const state = { locale: 'it', registration: null, rules: null, form: null, editing: false, notice: null, access: null, code: null };
try { state.locale = localStorage.getItem('m306_lang') || (navigator.language?.startsWith('it') ? 'it' : 'en'); } catch { /* memoria non disponibile */ }
if (!texts[state.locale]) state.locale = 'it';

// Link personale ricevuto dai proprietari: porta le date e permette lo sblocco senza attese.
const INVITE = 'm306_invito';
function readInvite() {
  const value = new URLSearchParams(location.hash.slice(1)).get('soggiorno');
  if (value) { history.replaceState(null, '', location.pathname); try { localStorage.setItem(INVITE, value); } catch { /* memoria non disponibile */ } }
  let saved = value;
  try { saved ||= localStorage.getItem(INVITE); } catch { /* memoria non disponibile */ }
  const [arrivalDate, departureDate, ...rest] = String(saved || '').split('.'), token = rest.join('.');
  return token && departureDate > todayInRome() ? { arrivalDate, departureDate, token, fresh: Boolean(value) } : null;
}
const invite = readInvite();
// Link personale aperto quando la pagina è già aperta: cambia solo la parte finale dell'indirizzo, quindi va riletto.
addEventListener('hashchange', () => { if (location.hash.includes('soggiorno=')) location.reload(); });

const t = (key, values = {}) => {
  let text = key.split('.').reduce((node, part) => node?.[part], texts[state.locale]) ?? key;
  if (typeof text === 'string') for (const [name, value] of Object.entries(values)) text = text.replace(`{${name}}`, value);
  return text;
};
const errorText = code => t('errors')[code] || t('errors').GENERIC;

async function api(path, method = 'GET', body) {
  let response;
  try {
    response = await fetch(`/api/checkin/${path}`, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  } catch { throw Object.assign(new Error('NETWORK'), { code: 'NETWORK' }); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.code || 'GENERIC'), { code: data.code || 'GENERIC', data });
  return data;
}

async function upload(position, side, blob) {
  let response;
  try { response = await fetch(`/api/checkin/documents?position=${position}&side=${side}`, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: blob }); } catch { throw Object.assign(new Error('NETWORK'), { code: 'NETWORK' }); }
  if (!response.ok) { const code = (await response.json().catch(() => ({}))).code || 'GENERIC'; throw Object.assign(new Error(code), { code }); }
}

// La registrazione in corso sta tutta qui finché non si preme «Invia documenti».
function newForm(r) {
  // Un link appena aperto vale più delle date di una bozza rimasta a metà.
  const stay = invite?.fresh && (!r || r.status === 'DRAFT') || !r?.arrivalDate ? invite : r;
  return {
    arrivalDate: stay?.arrivalDate || '', departureDate: stay?.departureDate || '', guestsCount: r?.guestsCount || 1,
    name: r?.name || '', email: r?.email || '', phone: r?.phone || '', sms: r?.contactBy === 'SMS', privacySeen: Boolean(r?.privacySeen), rules: false,
    guests: [1, 2].map(position => r?.guests ? savedGuest(r, position) : emptyGuest())
  };
}
const editable = () => !state.registration || state.registration.status === 'DRAFT' || state.editing;

async function reload() {
  const data = await api('registration');
  state.registration = data.registration;
  if (!state.form) state.form = newForm(state.registration);
  state.rules = data.rules;
  state.access = null;
  if (data.registration?.status === 'APPROVED') {
    // Se l'accesso cambia proprio ora, si mostra solo lo stato.
    try { state.access = await api('access'); } catch (error) { if (error.code !== 'NOT_AVAILABLE') throw error; }
  }
  if (state.access?.state !== 'OPEN') state.code = null;
}

/* ---------- elementi comuni ---------- */
const alertBox = (text, kind = 'error') => h('p', { class: `alert ${kind}`, role: kind === 'error' ? 'alert' : 'status' }, text);

function field(name, label, control, { hint, error, prefix = '' } = {}) {
  const id = `f-${prefix}${name}`;
  control.id = id;
  control.name = name;
  const describedBy = [hint && `${id}-h`, error && `${id}-e`].filter(Boolean).join(' ');
  if (describedBy) control.setAttribute('aria-describedby', describedBy);
  if (error) control.setAttribute('aria-invalid', 'true');
  return h('div', { class: `field ${error ? 'has-error' : ''}` }, h('label', { htmlFor: id }, label), control,
    hint && h('small', { id: `${id}-h` }, hint), error && h('p', { class: 'field-error', id: `${id}-e` }, errorText(error)));
}

function choices(name, options, value, onchange, label) {
  return h('fieldset', { class: 'choices' }, h('legend', {}, label),
    h('div', { class: 'choice-row' }, options.map(([optionValue, text]) => h('label', { class: 'choice' },
      h('input', { type: 'radio', name, value: optionValue, checked: value === optionValue, onchange: () => onchange(optionValue) }), h('span', {}, text)))));
}

function check(name, checked, onchange, content, error) {
  return h('div', { class: `check ${error ? 'has-error' : ''}` },
    h('label', {}, h('input', { type: 'checkbox', name, checked, onchange: event => onchange(event.target.checked) }), h('span', {}, content)),
    error && h('p', { class: 'field-error' }, errorText(error)));
}

async function busy(button, label, work) {
  const previous = button.textContent;
  button.disabled = true;
  button.textContent = label;
  try { await work(); } catch (error) { handleError(error); } finally { button.disabled = false; button.textContent = previous; }
}

function handleError(error) {
  if (error.code === 'SESSION_EXPIRED') {
    // Le foto ancora sul dispositivo si possono rispedire; quelle già sul server no.
    for (const guest of state.form.guests) for (const [side, item] of Object.entries(guest.sides)) { if (item.blob) item.sent = false; else delete guest.sides[side]; }
    state.registration = null; state.editing = false; state.access = null; state.code = null;
    return redraw([errorText(error.code), 'error']);
  }
  // Il server non riconosce il link per queste date: servono nome e recapiti.
  if (error.code === 'VALIDATION' && error.data?.errors?.email) { state.askContact = true; return showProblems(error.data.errors); }
  if (error.code === 'NOT_EDITABLE') { state.editing = false; return reload().then(() => redraw(), showError); }
  if (error.code === 'RULES_CHANGED') { state.rules = error.data.rules; state.form.rules = false; return redraw([errorText(error.code), 'error']); }
  if (!error.code) console.error(error);
  return showError(error);
}
function redraw(notice) { state.notice = notice || null; render(); window.scrollTo({ top: 0 }); }
function showError(error) {
  root.querySelector('.alert')?.remove();
  const box = alertBox(errorText(error.code));
  root.querySelector('.card').prepend(box);
  box.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function card(title, intro, ...content) {
  const notice = state.notice;
  state.notice = null;
  return h('section', { class: 'card' }, h('h1', { tabIndex: -1 }, title), notice && alertBox(...notice), intro && h('p', { class: 'intro' }, intro), ...content);
}

function sessionTools() {
  return h('div', { class: 'tools' }, h('button', { type: 'button', class: 'link', onclick: async () => {
    if (!confirm(t(state.registration?.contactBy === 'NONE' ? 'leaveConfirmLink' : 'leaveConfirm'))) return;
    try { await api('session', 'DELETE'); forget(state.form.guests); state.form = newForm(); state.editing = false; state.access = null; state.code = null; state.registration = null; redraw(); } catch (error) { handleError(error); }
  } }, t('leave')));
}

/* ---------- pagine ---------- */
function recover() {
  const email = h('input', { type: 'email', autocomplete: 'email', inputMode: 'email', maxLength: 160 });
  return h('details', { class: 'card recover' }, h('summary', {}, t('haveStarted')), h('p', { class: 'intro' }, t('recoverText')), field('recover', t('email'), email),
    h('button', { type: 'button', class: 'btn ghost', onclick: event => {
      if (!email.value.includes('@')) { email.focus(); return; }
      const box = event.currentTarget.parentElement;
      busy(event.currentTarget, t('loading'), async () => {
        await api('resume-link', 'POST', { email: email.value });
        box.replaceChildren(h('summary', {}, t('haveStarted')), alertBox(t('recoverSent'), 'ok'));
      });
    } }, t('recover')));
}

function showRules() {
  const suffix = state.locale === 'en' ? 'En' : 'It', close = () => { sheet.close(); sheet.remove(); };
  const sheet = h('dialog', { class: 'sheet wide', 'aria-label': t('steps.rules'), oncancel: event => { event.preventDefault(); close(); }, onclick: event => { if (event.target === sheet) close(); } },
    h('div', { class: 'sheet-body' }, h('h2', { class: 'big' }, t('steps.rules')), h('p', { class: 'intro' }, t('rulesText')),
      h('div', { class: 'rules' }, state.rules.sections.map(section => h('article', {}, icon(ruleIcon(section.titleIt)), h('div', {}, h('h2', {}, section[`title${suffix}`]), h('p', {}, section[`text${suffix}`]))))),
      h('p', { class: 'version' }, t('rulesVersion', { v: state.rules.version }))),
    h('div', { class: 'sheet-foot' }, h('button', { type: 'button', class: 'btn primary', onclick: close }, t('close'))));
  document.body.append(sheet);
  sheet.showModal();
}

// Chi apre il link personale e non cambia le date non deve lasciare nome e recapiti.
const linked = form => Boolean(invite) && !state.askContact && !state.registration?.email && form.arrivalDate === invite.arrivalDate && form.departureDate === invite.departureDate;
const stayOf = form => linked(form) ? { ...form, name: '', email: '', phone: '' } : ({ ...form, contactBy: !form.phone.trim() ? 'EMAIL' : form.sms ? 'SMS' : 'WHATSAPP' });
const docTypeOf = guest => guest.passport ? 'PASSPORT' : 'ID_CARD'; // ID_CARD: qualsiasi documento con due facciate

function problems(form) {
  const errors = parseStay(stayOf(form), undefined, { linked: linked(form) }).errors;
  form.guests.slice(0, form.guestsCount).forEach((guest, i) => {
    const missing = missingSides(docTypeOf(guest), Object.keys(guest.sides));
    if (missing.length) errors[`guest${i + 1}`] = missing;
  });
  if (!form.rules) errors.rules = 'RULES_REQUIRED';
  return errors;
}

async function send(form, button) {
  if (!state.registration) await api('session', 'POST', { locale: state.locale }).then(data => { state.registration = data.registration; });
  await api('registration', 'PUT', { stay: stayOf(form), locale: state.locale, invite: invite?.token });
  const guests = form.guests.slice(0, form.guestsCount), waiting = guests.flatMap((guest, i) => Object.entries(guest.sides).filter(([, item]) => !item.sent).map(([side, item]) => [i + 1, side, item]));
  for (const [i, guest] of guests.entries()) await api('registration', 'PUT', { guest: { position: i + 1, docType: docTypeOf(guest) } });
  for (const [n, [position, side, item]] of waiting.entries()) {
    button.textContent = t('sendingPhoto', { n: n + 1, tot: waiting.length });
    await upload(position, side, item.blob);
    item.sent = true; // se la connessione cade, al nuovo tentativo si riparte da qui
  }
  button.textContent = t('sending');
  await api('submit', 'POST', { acceptRules: true, rulesVersion: state.rules.version, invite: invite?.token });
  forget(form.guests);
  state.form = null;
  state.editing = false;
  await reload();
  redraw();
}

function showProblems(found) {
  root.replaceChildren(...formPage(found));
  const bad = root.querySelector('.has-error');
  if (!bad) return;
  bad.scrollIntoView({ block: 'center' });
  bad.tabIndex = -1; // si porta l'attenzione sull'errore senza aprire la tastiera del telefono
  bad.focus({ preventScroll: true });
}

function formPage(errors = {}) {
  const form = state.form, today = todayInRome(), input = (name, props) => h('input', { maxLength: 160, value: form[name], oninput: event => { form[name] = event.target.value; }, ...props });
  const departure = input('departureDate', { type: 'date', min: form.arrivalDate ? shiftDate(form.arrivalDate, 1) : today, oninput: event => { form.departureDate = event.target.value; reach(); } });
  const arrival = input('arrivalDate', { type: 'date', min: shiftDate(today, -1), oninput: event => { form.arrivalDate = event.target.value; if (form.arrivalDate) departure.min = shiftDate(form.arrivalDate, 1); reach(); } });
  const boxes = form.guests.map((guest, i) => documentBox({ guest, position: i + 1, t, missing: errors[`guest${i + 1}`], onError: handleError }));
  const people = () => { boxes[1].hidden = form.guestsCount === 1; };
  people();
  const sms = h('label', { class: 'mini', hidden: !form.phone.trim() }, h('input', { type: 'checkbox', checked: form.sms, onchange: event => { form.sms = event.target.checked; } }), h('span', {}, t('sms')));
  const phone = input('phone', { type: 'tel', autocomplete: 'tel', inputMode: 'tel', maxLength: 24, oninput: event => { form.phone = event.target.value; sms.hidden = !form.phone.trim(); } });
  const link = (text, props) => h(props.href ? 'a' : 'button', { class: 'inline-link', ...props }, text);
  const contact = h('section', { class: 'contact' }, h('h2', {}, t('contactTitle')),
    field('name', t('name'), input('name', { type: 'text', autocomplete: 'name', autocapitalize: 'words', maxLength: 100 }), { error: errors.name }),
    h('div', { class: 'grid' }, field('email', t('email'), input('email', { type: 'email', autocomplete: 'email', inputMode: 'email' }), { error: errors.email }), field('phone', t('phone'), phone, { hint: t('phoneHint'), error: errors.phone })), sms);
  const again = state.registration ? sessionTools() : recover();
  // Se si cambiano le date del link, lo sblocco non è più immediato e i recapiti tornano necessari.
  const reach = () => { contact.hidden = linked(form); if (!state.registration) again.hidden = contact.hidden; };
  reach();
  const page = card(t('formTitle'), t('formText'),
    state.registration?.message && h('blockquote', {}, h('strong', {}, t('message')), h('p', {}, state.registration.message)),
    h('div', { class: 'grid two' }, field('arrivalDate', t('arrival'), arrival, { error: errors.arrivalDate }), field('departureDate', t('departure'), departure, { error: errors.departureDate })),
    invite && h('p', { class: 'dates-note' }, t('datesNote')),
    choices('guestsCount', [[1, t('one')], [2, t('two')]], form.guestsCount, value => { form.guestsCount = value; people(); }, t('guestsCount')),
    boxes,
    contact,
    h('div', { class: 'agree' },
      check('privacySeen', form.privacySeen, value => { form.privacySeen = value; }, [t('privacyLabel'), link(t('privacyLink'), { href: `/privacy-check-in${state.locale === 'en' ? '#en' : ''}`, target: '_blank', rel: 'noopener' })], errors.privacySeen),
      check('rules', form.rules, value => { form.rules = value; }, [t('rulesLabel'), link(t('rulesLink'), { type: 'button', onclick: showRules })], errors.rules)),
    h('button', { type: 'button', class: 'btn primary send', onclick: event => {
      const button = event.currentTarget, found = problems(form);
      if (!Object.keys(found).length) return busy(button, t('sending'), () => send(form, button));
      showProblems(found);
    } }, t('send')));
  return [page, again];
}

const showDate = iso => new Intl.DateTimeFormat(state.locale === 'it' ? 'it-IT' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

function statusPage() {
  if (state.access) return stayPage({ state, t, api, card, sessionTools, handleError });
  const r = state.registration, [title, text] = t(`status.${r.status}`), sent = r.status === 'SUBMITTED';
  const hero = { SUBMITTED: 'done', CHANGES_REQUESTED: 'pencil', CLOSED: 'heart' }[r.status] || 'chat';
  // A che punto siamo: il passaggio in corso è quello evidenziato.
  const timeline = sent && h('ol', { class: 'timeline' }, ['done', 'search', 'chat', 'key'].map((name, i) => h('li', { class: ['past', 'now'][i] || '', 'aria-current': i === 1 ? 'step' : null },
    icon(name, 'small'), h('div', {}, h('strong', {}, t('timeline')[i]), h('span', {}, i === 2 ? t(`notify.${r.contactBy || 'EMAIL'}`) : t('timelineText')[i])))));
  const page = card(title, text,
    r.message && h('blockquote', {}, h('strong', {}, t('message')), h('p', {}, r.message)),
    r.arrivalDate && h('p', { class: 'dates' }, icon('calendar', 'small'), `${showDate(r.arrivalDate)} → ${showDate(r.departureDate)}`), timeline,
    h('div', { class: 'actions' }, r.status === 'CHANGES_REQUESTED'
      ? h('button', { type: 'button', class: 'btn primary', onclick: () => { state.form = newForm(r); state.editing = true; redraw(); } }, t('fix'))
      : h('button', { type: 'button', class: 'btn ghost', onclick: event => busy(event.currentTarget, t('loading'), async () => { await reload(); render(); }) }, t('refresh'))),
    sessionTools());
  page.prepend(h('div', { class: `hero ${sent ? 'cheer' : ''}` }, icon(hero, 'big')));
  return page;
}

/* ---------- struttura ---------- */
function render() {
  document.documentElement.lang = state.locale;
  document.title = `${t('title')} | Marconi306`;
  document.querySelectorAll('[data-lang]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.lang === state.locale)));
  document.getElementById('help').textContent = t('help');
  document.getElementById('help').href = WHATSAPP;
  root.replaceChildren(...[editable() ? formPage() : statusPage()].flat());
}

document.querySelectorAll('[data-lang]').forEach(button => button.addEventListener('click', () => {
  state.locale = button.dataset.lang;
  try { localStorage.setItem('m306_lang', state.locale); } catch { /* memoria non disponibile */ }
  render();
}));

// Dopo l'invio la pagina si aggiorna da sola: ogni 20 secondi in attesa del riconoscimento, altrimenti ogni minuto.
let tick = 0;
async function poll(now) {
  const waiting = !state.editing && state.registration && !['DRAFT', 'CLOSED'].includes(state.registration.status);
  tick += 1;
  if (document.hidden || !waiting || (!now && state.access?.state !== 'IDENTITY' && tick % 3)) return;
  const view = () => JSON.stringify([state.registration?.status, state.access]), before = view();
  try { await reload(); if (view() !== before) render(); } catch (error) { if (error.code === 'SESSION_EXPIRED') handleError(error); }
}
setInterval(poll, 20000);
document.addEventListener('visibilitychange', () => poll(true));

(async () => {
  const token = new URLSearchParams(location.hash.slice(1)).get('riprendi');
  if (token) {
    history.replaceState(null, '', location.pathname);
    try {
      const { registration } = await api('session', 'POST', { resumeToken: token });
      state.locale = registration.locale;
    } catch (error) { state.notice = [errorText(error.code), 'error']; }
  }
  try {
    await reload();
    if (state.registration) state.notice = null; // la sessione del dispositivo è ancora valida
    render();
  } catch (error) { root.replaceChildren(h('section', { class: 'card' }, h('h1', {}, 'Marconi306'))); showError(error); }
})();
