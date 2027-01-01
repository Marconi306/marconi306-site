import { h } from './dom.js?v=2dfe26db9c';
import { icon, ruleIcon, sectionIcon } from './icons.js?v=2dfe26db9c';
import { qrMatrix } from './vendor/qr.js';

// Pagina dell'ospite approvato: accesso (quando è aperto) e guida al soggiorno.
export function stayPage({ state, t, api, card, sessionTools, handleError }) {
  const { access } = state, r = state.registration, suffix = state.locale === 'en' ? 'En' : 'It', open = access.reserved;
  const text = (item, name) => item[`${name}${suffix}`];
  const date = value => new Intl.DateTimeFormat(state.locale === 'it' ? 'it-IT' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${value.slice(0, 10)}T00:00:00Z`));
  const moment = value => t('stay.moment', { date: date(value), time: value.slice(11) });
  const whatsapp = (person, message = '') => `https://wa.me/${person.phone.replace(/\D/g, '')}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
  // Un link alla Home diventa tre link diretti: locali, spiagge e spostamenti.
  const outside = (href, label) => h('a', { class: 'link', href, target: '_blank', rel: 'noopener' }, label);
  const links = link => !link ? null : /^https:\/\/(www\.)?marconi306\.it\/?$/.test(link)
    ? h('div', { class: 'places' }, ['locali', 'spiagge', 'trasporti'].map(id => outside(`/#${id}`, t(`stay.places.${id}`))))
    : outside(link, link.includes('google.com/maps') ? t('stay.map') : t('stay.open'));
  const contacts = (message, primary) => h('div', { class: 'contacts' }, access.contacts.map(person => h('a', { class: `btn ${primary ? 'primary' : 'ghost'}`, href: whatsapp(person, message), target: '_blank', rel: 'noopener' }, t('stay.write', { name: person.name }))));

  // Posizione e ingrandimento scelti dai proprietari nella dashboard.
  const picture = item => {
    const image = h('img', { src: item.photo.startsWith('foto-') ? `/api/checkin/photo?name=${item.photo}` : `/assets/img/${item.photo}`, alt: text(item, 'title'), loading: 'lazy' });
    if (item.crop) { image.style.objectPosition = image.style.transformOrigin = `${item.crop.x}% ${item.crop.y}%`; image.style.transform = `scale(${item.crop.zoom})`; }
    return h('div', { class: 'photo' }, image);
  };
  const entry = item => h('article', { class: 'entry' },
    item.photo && picture(item),
    h('div', {}, h('h3', {}, text(item, 'title')), h('p', {}, text(item, 'text')), links(item.link)));

  /* ---------- accesso ---------- */
  const blocks = [];
  if (access.state === 'IDENTITY') {
    blocks.push(card(t('stay.identityTitle'), null, h('p', { class: 'dates' }, `${date(r.arrivalDate)} → ${date(r.departureDate)}`),
      h('p', {}, t('stay.identityText')), h('p', { class: 'intro' }, t('stay.identityHint', { from: moment(access.from) })),
      contacts(t('stay.arrivedMessage'), true)));
  } else if (access.state === 'SCHEDULED') {
    blocks.push(card(t('stay.scheduledTitle'), null, h('p', {}, t('stay.scheduledText')), h('p', { class: 'opening' }, icon('calendar', 'small'), h('span', {}, moment(access.from))), h('p', { class: 'intro' }, t('stay.scheduledHint'))));
  } else if (access.state === 'ENDED') {
    blocks.push(card(t('stay.endedTitle'), t('stay.endedText')));
  } else {
    blocks.push(card(t('stay.openTitle'), t('stay.openText', { until: moment(access.until) }), codeBox(), videoBox(), h('ol', { class: 'steps' }, open.sections.flatMap(section => section.items).map(item => h('li', {}, entry(item))))));
  }

  // Il primo riquadro dice subito, con un'icona, a che punto siamo.
  const hero = { SCHEDULED: 'done', OPEN: 'key', ENDED: 'heart' }[access.state] || 'chat';
  blocks[0].classList.add('arrival');
  blocks[0].prepend(h('div', { class: `hero ${['SCHEDULED', 'OPEN'].includes(access.state) ? 'cheer' : ''}` }, icon(hero, 'big')));

  function codeBox() {
    if (!open.codeReady) return h('p', { class: 'alert error' }, t('stay.codeMissing'));
    const value = h('output', { class: 'code' }), hide = () => { state.code = null; draw(); };
    const button = h('button', { type: 'button', class: 'btn primary', onclick: async () => {
      if (state.code) return hide();
      button.disabled = true;
      try { state.code = (await api('access', 'POST', {})).mailboxCode; draw(); } catch (error) { handleError(error); } finally { button.disabled = false; }
    } });
    const draw = () => { value.textContent = state.code || '• • • •'; value.classList.toggle('hidden-code', !state.code); button.textContent = t(state.code ? 'stay.hideCode' : 'stay.showCode'); };
    draw();
    return h('div', { class: 'code-box' }, h('span', {}, t('stay.codeLabel')), value, button);
  }

  function videoBox() {
    if (!open.videos.length) return null;
    let current = open.videos.find(item => item.lang === state.locale) || open.videos[0];
    const source = item => `/api/checkin/video?lang=${item.lang}&v=${encodeURIComponent(item.version)}`;
    const player = h('video', { controls: true, playsInline: true, preload: 'metadata', src: source(current), 'aria-label': t('stay.video') });
    const problem = h('p', { class: 'field-error', hidden: true }, t('stay.videoError'));
    player.addEventListener('error', () => { problem.hidden = false; });
    const other = open.videos.length > 1 && h('button', { type: 'button', class: 'link', onclick: () => {
      current = open.videos.find(item => item !== current); problem.hidden = true; player.src = source(current); other.textContent = label();
    } });
    const label = () => t(open.videos.find(item => item !== current).lang === 'it' ? 'stay.videoIt' : 'stay.videoEn');
    if (other) other.textContent = label();
    return h('div', { class: 'video-box' }, h('h2', {}, t('stay.video')), player, problem, other);
  }

  /* ---------- Wi-Fi ---------- */
  if (open?.wifi) {
    const { name, password } = open.wifi, escape = value => value.replace(/([\\;,:"])/g, '\\$1');
    const copy = h('button', { type: 'button', class: 'btn primary', onclick: async () => {
      try { await navigator.clipboard.writeText(password); } catch {
        // Browser senza accesso agli appunti: si seleziona il testo, pronto da copiare.
        getSelection().selectAllChildren(secret); return;
      }
      copy.textContent = t('stay.copied'); setTimeout(() => { copy.textContent = t('stay.copy'); }, 2500);
    } }, t('stay.copy'));
    const secret = h('strong', { class: 'wifi-password' }, password);
    const qr = h('canvas', { role: 'img', 'aria-label': t('stay.qr') }), cells = qrMatrix(`WIFI:T:WPA;S:${escape(name)};P:${escape(password)};;`), unit = 6, edge = 4;
    qr.width = qr.height = (cells.length + edge * 2) * unit;
    const ink = qr.getContext('2d');
    ink.fillStyle = '#fff'; ink.fillRect(0, 0, qr.width, qr.height); ink.fillStyle = '#242424';
    cells.forEach((row, y) => row.forEach((dark, x) => { if (dark) ink.fillRect((x + edge) * unit, (y + edge) * unit, unit, unit); }));
    blocks.push(h('section', { class: 'card', id: 'wifi' }, h('h2', { class: 'with-icon' }, icon('wifi', 'small'), 'Wi-Fi'), h('dl', { class: 'wifi' }, h('div', {}, h('dt', {}, t('stay.network')), h('dd', {}, name)), h('div', {}, h('dt', {}, 'Password'), h('dd', {}, secret))),
      h('div', { class: 'actions' }, copy), h('details', { class: 'qr' }, h('summary', {}, t('stay.qrOpen')), h('p', { class: 'intro' }, t('stay.qrHint')), qr)));
  }

  /* ---------- guida ---------- */
  const fold = (title, name, ...content) => {
    const sign = icon(name, 'small');
    // All'apertura l'icona si anima di nuovo.
    return h('details', { class: 'fold', ontoggle: event => { if (!event.target.open) return; sign.classList.remove('seen'); void sign.offsetWidth; sign.classList.add('seen'); } }, h('summary', {}, sign, h('span', {}, title)), ...content);
  };
  const showGuide = access.state !== 'ENDED';
  if (showGuide) {
    blocks.push(h('section', { class: 'card guide' }, h('h2', {}, t('stay.guide')), h('p', { class: 'intro' }, t('stay.guideText')),
      access.rules && fold(t('steps.rules'), 'book', h('div', { class: 'rules' }, access.rules.sections.map(section => h('article', {}, icon(ruleIcon(section.titleIt)), h('div', {}, h('h3', {}, text(section, 'title')), h('p', {}, text(section, 'text'))))))),
      access.sections.map(section => fold(text(section, 'title'), section.kind === 'ARRIVAL' ? 'pin' : sectionIcon(section.titleIt), section.items.map(entry)))));
  }
  blocks.push(h('section', { class: 'card' }, h('h2', { class: 'with-icon' }, icon('chat', 'small'), t('stay.help')), h('p', { class: 'intro' }, t('stay.helpText')), contacts('', false), sessionTools()));
  return blocks;
}
