import { documentsStep, forgetDocuments } from './documents-step.js';
import { h } from './dom.js';
import { texts } from './i18n.js';
import { icon, ruleIcon } from './icons.js';
import { stayPage } from './stay.js';
import { COUNTRIES, missingSides, parseGuest, parseStay, shiftDate, todayInRome } from './validate.js';

const STEPS = ['stay', 'documents', 'guests', 'rules', 'review'];
const WHATSAPP = 'https://wa.me/393278562974';
const root = document.getElementById('app');
const state = { locale: 'it', registration: null, rules: null, step: null, accepted: false, notice: null, drafts: {}, prefill: {}, access: null, code: null };
try { state.locale = localStorage.getItem('m306_lang') || (navigator.language?.startsWith('it') ? 'it' : 'en'); } catch { /* memoria non disponibile */ }
if (!texts[state.locale]) state.locale = 'it';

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

async function reload() {
  const data = await api('registration');
  state.registration = data.registration;
  state.drafts = {};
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

function choices(name, options, value, onchange, { label, error } = {}) {
  return h('fieldset', { class: `choices ${error ? 'has-error' : ''}` }, h('legend', {}, label),
    h('div', { class: 'choice-row' }, options.map(([optionValue, text]) => h('label', { class: 'choice' },
      h('input', { type: 'radio', name, value: optionValue, checked: String(value) === String(optionValue), onchange: () => onchange(optionValue) }), h('span', {}, text)))),
    error && h('p', { class: 'field-error' }, errorText(error)));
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
  if (error.code === 'SESSION_EXPIRED') { state.registration = null; state.step = null; state.notice = [errorText(error.code), 'error']; return render(); }
  if (error.code === 'NOT_EDITABLE') { state.step = null; return reload().then(render, showError); }
  if (error.code === 'RULES_CHANGED') { state.rules = error.data.rules; state.accepted = false; state.notice = [errorText(error.code), 'error']; return go('rules'); }
  if (error.code === 'INCOMPLETE' && error.data?.step) { state.notice = [errorText(error.code), 'error']; return go(error.data.step); }
  if (!error.code) console.error(error);
  return showError(error);
}
function showError(error) {
  root.querySelector('.alert')?.remove();
  const box = alertBox(errorText(error.code));
  root.querySelector('.card').prepend(box);
  box.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function go(step) { state.step = step; render(); window.scrollTo({ top: 0 }); root.querySelector('h1')?.focus({ preventScroll: true }); }
const nextStep = () => go(STEPS[STEPS.indexOf(state.step) + 1]);

function card(title, intro, ...content) {
  const notice = state.notice;
  state.notice = null;
  const index = STEPS.indexOf(state.step);
  return h('section', { class: 'card' },
    index >= 0 && h('div', { class: 'progress' },
      h('p', {}, t('step', { n: index + 1, tot: STEPS.length })),
      h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 1, 'aria-valuemax': STEPS.length, 'aria-valuenow': index + 1 }, STEPS.map((_, i) => h('i', { class: i <= index ? 'on' : '' })))),
    h('h1', { tabIndex: -1 }, title), notice && alertBox(...notice), intro && h('p', { class: 'intro' }, intro), ...content);
}

function actions(label, onclick) {
  const index = STEPS.indexOf(state.step);
  return h('div', { class: 'actions' },
    h('button', { type: 'button', class: 'btn primary', onclick: event => onclick(event.currentTarget) }, label),
    index > 0 && h('button', { type: 'button', class: 'btn ghost', onclick: () => go(STEPS[index - 1]) }, t('back')));
}
function sessionTools() {
  return h('div', { class: 'tools' },
    state.registration?.email && h('button', { type: 'button', class: 'link', onclick: event => busy(event.currentTarget, t('loading'), async () => {
      await api('resume-link', 'POST', { email: state.registration.email });
      state.notice = [t('laterSent'), 'ok']; render(); window.scrollTo({ top: 0 });
    }) }, t('later')),
    h('button', { type: 'button', class: 'link', onclick: async () => {
      if (!confirm(t('leaveConfirm'))) return;
      try { await api('session', 'DELETE'); forgetDocuments(); state.prefill = {}; state.accepted = false; state.access = null; state.code = null; state.registration = null; state.step = null; render(); } catch (error) { handleError(error); }
    } }, t('leave')));
}

/* ---------- pagine ---------- */
function welcome() {
  const email = h('input', { type: 'email', autocomplete: 'email', inputMode: 'email', maxLength: 160 });
  return [card(t('welcomeTitle'), t('welcomeText'),
    h('ul', { class: 'needs' }, ['calendar', 'card', 'chat'].map((name, i) => h('li', {}, icon(name, 'small'), t(`need${i + 1}`)))),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', onclick: event => busy(event.currentTarget, t('loading'), async () => {
      await api('session', 'POST', { locale: state.locale }); await reload(); go('stay');
    }) }, t('start')))),
  h('details', { class: 'card recover' }, h('summary', {}, t('haveStarted')), h('p', { class: 'intro' }, t('recoverText')), field('recover', t('email'), email),
    h('button', { type: 'button', class: 'btn ghost', onclick: event => {
      if (!email.value.includes('@')) { email.focus(); return; }
      const box = event.currentTarget.parentElement;
      busy(event.currentTarget, t('loading'), async () => {
        await api('resume-link', 'POST', { email: email.value });
        box.replaceChildren(h('summary', {}, t('haveStarted')), alertBox(t('recoverSent'), 'ok'));
      });
    } }, t('recover')))];
}

function stayStep(errors = {}, draft) {
  const r = state.registration;
  const d = state.drafts.stay = draft || state.drafts.stay || { arrivalDate: r.arrivalDate || '', departureDate: r.departureDate || '', guestsCount: r.guestsCount || '', email: r.email || '', phone: r.phone || '', contactBy: r.contactBy || 'WHATSAPP', privacySeen: Boolean(r.privacySeen) };
  const today = todayInRome();
  const departure = h('input', { type: 'date', value: d.departureDate, min: d.arrivalDate ? shiftDate(d.arrivalDate, 1) : today, oninput: e => { d.departureDate = e.target.value; } });
  const arrival = h('input', { type: 'date', value: d.arrivalDate, min: shiftDate(today, -1), oninput: e => { d.arrivalDate = e.target.value; if (e.target.value) departure.min = shiftDate(e.target.value, 1); } });
  const phone = field('phone', t('phone'), h('input', { type: 'tel', autocomplete: 'tel', inputMode: 'tel', maxLength: 24, value: d.phone, placeholder: '+39 …', oninput: e => { d.phone = e.target.value; } }), { hint: t('phoneHint'), error: errors.phone });
  phone.hidden = d.contactBy === 'EMAIL';
  return card(t('steps.stay'), t('stayText'),
    h('div', { class: 'grid' }, field('arrivalDate', t('arrival'), arrival, { error: errors.arrivalDate }), field('departureDate', t('departure'), departure, { error: errors.departureDate })),
    choices('guestsCount', [[1, t('one')], [2, t('two')]], d.guestsCount, value => { d.guestsCount = value; }, { label: t('guestsCount'), error: errors.guestsCount }),
    field('email', t('email'), h('input', { type: 'email', autocomplete: 'email', inputMode: 'email', maxLength: 160, value: d.email, oninput: e => { d.email = e.target.value; } }), { hint: t('emailHint'), error: errors.email }),
    choices('contactBy', ['WHATSAPP', 'SMS', 'EMAIL'].map(value => [value, t(`channel.${value}`)]), d.contactBy, value => { d.contactBy = value; phone.hidden = value === 'EMAIL'; }, { label: t('contactBy') }), phone,
    check('privacySeen', d.privacySeen, value => { d.privacySeen = value; }, [t('privacyLabel'), h('a', { href: `/privacy-check-in${state.locale === 'en' ? '#en' : ''}`, target: '_blank', rel: 'noopener' }, t('privacyLink'))], errors.privacySeen),
    actions(t('save'), button => {
      const parsed = parseStay(d);
      if (Object.keys(parsed.errors).length) return showStep(stayStep(parsed.errors, d));
      return busy(button, t('wait'), async () => { await api('registration', 'PUT', { stay: d, locale: state.locale }); await reload(); nextStep(); });
    }), sessionTools());
}

function countrySelect(value, onchange) {
  const names = new Intl.DisplayNames([state.locale], { type: 'region' });
  const list = COUNTRIES.map(code => [code, names.of(code)]).sort((a, b) => (b[0] === 'IT') - (a[0] === 'IT') || a[1].localeCompare(b[1], state.locale));
  return h('select', { onchange: e => onchange(e.target.value) }, h('option', { value: '' }, t('choose')), list.map(([code, name]) => h('option', { value: code, selected: code === value }, name)));
}

function guestForm(draft, position, errors, refresh) {
  const d = draft.data, prefix = `${position}-`;
  const text = (name, label, extra = {}, options = {}) => field(name, label, h('input', { type: 'text', value: d[name] || '', maxLength: 80, autocomplete: 'off', oninput: e => { d[name] = e.target.value; }, ...extra }), { error: errors[name], prefix, ...options });
  const place = (country, placeName, province, label) => d[country] === 'IT' && h('div', { class: 'grid place' }, text(placeName, label), text(province, t('province'), { maxLength: 2, autocapitalize: 'characters' }, { hint: t('provinceHint') }));
  const country = (name, label, dependent) => field(name, label, countrySelect(d[name], value => { d[name] = value; if (dependent) refresh(`f-${prefix}${name}`); }), { error: errors[name], prefix });
  return h('div', { class: 'guest' }, h('h2', {}, t('guest', { n: position })),
    draft.read && h('p', { class: 'alert ok' }, t('prefilled')),
    h('div', { class: 'grid' }, text('lastName', t('lastName'), { autocapitalize: 'words' }), text('firstName', t('firstName'), { autocapitalize: 'words' })),
    choices(`sex${position}`, [['F', t('F')], ['M', t('M')]], d.sex, value => { d.sex = value; }, { label: t('sex'), error: errors.sex }),
    h('div', { class: 'grid' }, field('birthDate', t('birthDate'), h('input', { type: 'date', value: d.birthDate || '', max: todayInRome(), oninput: e => { d.birthDate = e.target.value; } }), { error: errors.birthDate, prefix }), country('citizenship', t('citizenship'))),
    country('birthCountry', t('birthCountry'), true), place('birthCountry', 'birthPlace', 'birthProvince', t('birthPlace')),
    text('docNumber', t('docNumber'), { maxLength: 20, autocapitalize: 'characters', spellcheck: false }),
    country('issueCountry', t('issueCountry'), true), place('issueCountry', 'issuePlace', 'issueProvince', t('issuePlace')));
}

function guestsStep(errors = {}, drafts) {
  const r = state.registration;
  drafts ||= state.drafts.guests || Array.from({ length: r.guestsCount }, (_, i) => {
    const saved = r.guests.find(guest => guest.position === i + 1);
    const read = !saved?.data && state.prefill[i + 1];
    return { read: Boolean(read), data: { ...(saved?.data || read || {}) } };
  });
  state.drafts.guests = drafts;
  const refresh = focusId => { showStep(guestsStep(errors, drafts), false); document.getElementById(focusId)?.focus(); };
  return card(t('steps.guests'), t('guestsText'), drafts.map((draft, i) => guestForm(draft, i + 1, errors[i + 1] || {}, refresh)),
    actions(t('save'), button => {
      const found = {};
      drafts.forEach((draft, i) => {
        const list = parseGuest(draft.data).errors;
        if (Object.keys(list).length) found[i + 1] = list;
      });
      if (Object.keys(found).length) return showStep(guestsStep(found, drafts));
      return busy(button, t('wait'), async () => {
        for (const [i, draft] of drafts.entries()) await api('registration', 'PUT', { guest: { position: i + 1, data: draft.data } });
        await reload(); nextStep();
      });
    }), sessionTools());
}

function rulesStep(error) {
  const suffix = state.locale === 'en' ? 'En' : 'It';
  return card(t('steps.rules'), t('rulesText'),
    h('div', { class: 'rules' }, state.rules.sections.map(section => h('article', {}, icon(ruleIcon(section.titleIt)), h('div', {}, h('h2', {}, section[`title${suffix}`]), h('p', {}, section[`text${suffix}`]))))),
    h('p', { class: 'version' }, t('rulesVersion', { v: state.rules.version })),
    check('rules', state.accepted, value => { state.accepted = value; if (value && error) showStep(rulesStep(), false); }, t('rulesAccept'), error),
    actions(t('next'), () => state.accepted ? nextStep() : showStep(rulesStep('RULES_REQUIRED'))), sessionTools());
}

const documentsPage = () => documentsStep({ state, t, api, upload, card, choices, actions, sessionTools, reload, redraw: render, busy, handleError, nextStep, showStep });

const showDate = iso => new Intl.DateTimeFormat(state.locale === 'it' ? 'it-IT' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

function reviewStep() {
  const r = state.registration;
  const nights = Math.round((new Date(r.departureDate) - new Date(r.arrivalDate)) / 86400000);
  const block = (step, title, rows) => h('div', { class: 'summary' }, h('div', { class: 'summary-head' }, h('h2', {}, title), h('button', { type: 'button', class: 'link', 'aria-label': `${t('edit')}: ${title}`, onclick: () => go(step) }, t('edit'))),
    h('dl', {}, rows.map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value)))));
  return card(t('steps.review'), t('reviewText'),
    block('stay', t('steps.stay'), [[t('arrival'), showDate(r.arrivalDate)], [t('departure'), `${showDate(r.departureDate)} · ${nights === 1 ? t('night') : t('nights', { n: nights })}`], [t('email'), r.email], ...(r.phone ? [[t(`channel.${r.contactBy}`), r.phone]] : [])]),
    r.guests.slice(0, r.guestsCount).map(guest => block('guests', t('guest', { n: guest.position }), guest.data ? [
      [t('lastName'), guest.data.lastName], [t('firstName'), guest.data.firstName], [t('birthDate'), showDate(guest.data.birthDate)], [guest.docType ? t(guest.docType) : t('docType'), guest.data.docNumber]] : [])),
    block('documents', t('steps.documents'), Array.from({ length: r.guestsCount }, (_, i) => [t('guest', { n: i + 1 }), r.documents.filter(item => item.position === i + 1).map(item => t(item.side)).join(', ')])),
    actions(t('send'), button => busy(button, t('sending'), async () => {
      if (!state.accepted) { state.notice = [errorText('RULES_REQUIRED'), 'error']; return go('rules'); }
      await api('submit', 'POST', { acceptRules: true, rulesVersion: state.rules.version });
      forgetDocuments(); state.step = null; await reload(); render(); window.scrollTo({ top: 0 });
    })), sessionTools());
}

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
      ? h('button', { type: 'button', class: 'btn primary', onclick: () => go(STEPS[0]) }, t('fix'))
      : h('button', { type: 'button', class: 'btn ghost', onclick: event => busy(event.currentTarget, t('loading'), async () => { await reload(); render(); }) }, t('refresh'))),
    sessionTools());
  page.prepend(h('div', { class: `hero ${sent ? 'cheer' : ''}` }, icon(hero, 'big')));
  return page;
}

/* ---------- struttura ---------- */
function showStep(node, focusError = true) {
  root.replaceChildren(node);
  if (focusError) {
    const bad = root.querySelector('.has-error input, .has-error select');
    bad?.focus({ preventScroll: true });
    bad?.closest('.has-error').scrollIntoView({ block: 'center' });
  }
}

function firstOpenStep() {
  const r = state.registration;
  if (!r.arrivalDate || !r.email || !r.privacySeen) return 'stay';
  for (let n = 1; n <= r.guestsCount; n += 1) {
    if (missingSides(r.guests.find(guest => guest.position === n)?.docType, r.documents.filter(item => item.position === n).map(item => item.side)).length) return 'documents';
  }
  if (r.guests.filter(guest => guest.data).length < r.guestsCount) return 'guests';
  return state.accepted ? 'review' : 'rules';
}

function render() {
  document.documentElement.lang = state.locale;
  document.title = `${t('title')} | Marconi306`;
  document.querySelectorAll('[data-lang]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.lang === state.locale)));
  document.getElementById('help').textContent = t('help');
  document.getElementById('help').href = WHATSAPP;
  const r = state.registration;
  if (!r) { root.replaceChildren(...[welcome()].flat()); return; }
  if (!state.step && r.status === 'DRAFT') state.step = firstOpenStep();
  const page = state.step ? { stay: stayStep, documents: documentsPage, guests: guestsStep, rules: rulesStep, review: reviewStep }[state.step] : statusPage;
  root.replaceChildren(...[page()].flat());
}

document.querySelectorAll('[data-lang]').forEach(button => button.addEventListener('click', () => {
  state.locale = button.dataset.lang;
  try { localStorage.setItem('m306_lang', state.locale); } catch { /* memoria non disponibile */ }
  render();
}));

// Dopo l'invio la pagina si aggiorna da sola: ogni 20 secondi in attesa del riconoscimento, altrimenti ogni minuto.
let tick = 0;
async function poll(now) {
  const waiting = !state.step && state.registration && !['DRAFT', 'CLOSED'].includes(state.registration.status);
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
