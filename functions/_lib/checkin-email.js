import { escapeHtml, sendResendEmail } from './email.js';

// Le email non contengono mai documenti, dati anagrafici o codici: solo stato e link.
const guestTexts = {
  it: {
    RESUME: ['Riprendi il tuo check-in', 'Ecco il link per continuare la registrazione da dove l’avevi lasciata.', 'Riprendi la registrazione'],
    SUBMITTED: ['Registrazione ricevuta', 'Grazie, abbiamo ricevuto la tua registrazione. Ti scriveremo appena l’avremo verificata.', 'Controlla lo stato'],
    APPROVED: ['Registrazione approvata', 'La tua registrazione è completa. Apri la pagina del check-in per vedere i prossimi passi.', 'Apri il tuo check-in'],
    IDENTITY_VERIFIED: ['Identità confermata', 'Grazie, il riconoscimento è completato. Nella pagina del check-in trovi le istruzioni di accesso o l’orario in cui compariranno.', 'Apri le istruzioni'],
    CHANGES_REQUESTED: ['Manca un ultimo dettaglio', 'Per completare la registrazione ci serve una piccola integrazione. Trovi tutte le indicazioni nella pagina del check-in.', 'Completa la registrazione'],
    REJECTED: ['Registrazione non approvata', 'Non abbiamo potuto approvare la registrazione. Apri la pagina per i dettagli oppure scrivici su WhatsApp.', 'Vedi i dettagli'],
    REVOKED: ['Accesso sospeso', 'L’autorizzazione di accesso è stata sospesa. Scrivici su WhatsApp per qualsiasi chiarimento.', 'Vedi i dettagli'],
    note: 'Il link è personale, vale 48 ore e si può usare una sola volta. Se scade, puoi richiederne un altro dalla pagina del check-in.'
  },
  en: {
    RESUME: ['Resume your check-in', 'Here is the link to continue your registration from where you left off.', 'Resume registration'],
    SUBMITTED: ['Registration received', 'Thank you, we have received your registration. We will write to you as soon as we have checked it.', 'Check the status'],
    APPROVED: ['Registration approved', 'Your registration is complete. Open the check-in page to see the next steps.', 'Open your check-in'],
    IDENTITY_VERIFIED: ['Identity confirmed', 'Thank you, the identity check is complete. The check-in page shows your entry instructions, or the time they will appear.', 'Open the instructions'],
    CHANGES_REQUESTED: ['One last detail', 'We need a small addition to complete your registration. You will find all the details on the check-in page.', 'Complete registration'],
    REJECTED: ['Registration not approved', 'We were unable to approve your registration. Open the page for details or message us on WhatsApp.', 'View details'],
    REVOKED: ['Access suspended', 'Your access authorisation has been suspended. Message us on WhatsApp if you have any questions.', 'View details'],
    note: 'This link is personal, valid for 48 hours and can be used once. If it expires, you can request a new one from the check-in page.'
  }
};

function layout(title, text, label, url, note = '', after = '') {
  return `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#242424;max-width:600px;margin:auto;padding:24px;background:#fffdf9">
    <p style="letter-spacing:.15em;color:#5f704f;font-weight:bold;font-size:12px">MARCONI306</p>
    <h1 style="font-family:Georgia,serif;font-weight:500;font-size:28px">${escapeHtml(title)}</h1>
    <p style="white-space:pre-line">${escapeHtml(text)}</p>
    <p style="margin:28px 0"><a href="${escapeHtml(url)}" style="background:#5f704f;color:#fff;padding:14px 22px;text-decoration:none;font-weight:bold">${escapeHtml(label)}</a></p>
    ${after && `<p style="white-space:pre-line">${escapeHtml(after)}</p>`}
    <p style="color:#6e665b;font-size:13px">${escapeHtml(note)}</p></div>`;
}

export async function emailGuest(env, { to, locale, kind, origin, token }) {
  const texts = guestTexts[locale] || guestTexts.it;
  const [title, text, label] = texts[kind];
  // Il token sta dopo "#": non arriva nei registri del server né nell'intestazione Referer.
  const url = `${origin}/check-in#riprendi=${token}`;
  return sendResendEmail(env, {
    to, subject: `${title} – Marconi306`, html: layout(title, text, label, url, texts.note),
    text: `${title}\n\n${text}\n\n${url}\n\n${texts.note}\n\nMarconi306`, reply_to: env.BOOKING_NOTIFICATION_EMAIL || undefined
  }, crypto.randomUUID());
}

// Primo invito: link generico, messaggio scritto o controllato dal proprietario.
export async function emailInvite(env, { to, locale, message, origin }) {
  const page = `${origin}/check-in`, url = message.match(/\S+\/check-in(?:#soggiorno=[\w.-]+)?/g)?.find(link => link.startsWith(page)) || page, [title, label] = locale === 'en' ? ['Your online check-in', 'Start check-in'] : ['Il tuo check-in online', 'Inizia il check-in'];
  // Il pulsante prende il posto del link nel messaggio.
  const [before, ...rest] = message.split(url);
  return sendResendEmail(env, {
    to, subject: `${title} – Marconi306`, html: layout(title, before.replace(/👉\s*$/u, '').trim(), label, url, '', rest.join(url).trim()),
    text: message.includes(url) ? message : `${message}\n\n${url}`, reply_to: env.BOOKING_NOTIFICATION_EMAIL || undefined
  }, crypto.randomUUID());
}

export async function emailOwner(env, { to, arrivalDate, again, automatic, reason, origin }) {
  const title = again ? 'Integrazione ricevuta' : automatic ? 'Self check-in ricevuto e approvato' : 'Nuovo self check-in da verificare';
  const text = `Arrivo previsto: ${arrivalDate.split('-').reverse().join('/')}.${reason ? ` Non si è sbloccata da sola: ${reason} Aprila e approvala tu.` : ''} Dati e documenti si consultano solo nella dashboard.`;
  const url = `${origin}/admin/`;
  return sendResendEmail(env, { to, subject: `${title} – Marconi306`, html: layout(title, text, 'Apri la dashboard', url), text: `${title}\n\n${text}\n\n${url}` }, crypto.randomUUID());
}
