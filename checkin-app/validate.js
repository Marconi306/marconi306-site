// Regole di validazione condivise: usate dalla pagina e, in modo vincolante, dal server.
export const COUNTRIES = ('AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW').split(' ');
export const DOC_TYPES = ['ID_CARD', 'PASSPORT', 'DRIVING_LICENCE'];
export const MAX_NIGHTS = 90;

export function todayInRome() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
export function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function shiftDate(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
const clean = (value, max) => String(value ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export const CONTACT_BY = ['WHATSAPP', 'SMS', 'EMAIL'];
// Accetta il numero come lo scrive l'ospite; un cellulare italiano può essere senza prefisso.
export function cleanPhone(value) {
  const digits = String(value ?? '').replace(/[\s().\-/]/g, '').replace(/^00/, '+');
  return /^3\d{8,9}$/.test(digits) ? `+39${digits}` : digits.slice(0, 20);
}

// Con il link personale («linked») nome e recapiti non servono: lo sblocco è immediato e il nome è sul documento.
export function parseStay(input, today = todayInRome(), { linked = false } = {}) {
  const value = {
    arrivalDate: String(input?.arrivalDate || ''), departureDate: String(input?.departureDate || ''),
    guestsCount: Number(input?.guestsCount), name: clean(input?.name, 100), email: clean(input?.email, 160).toLowerCase(),
    contactBy: CONTACT_BY.includes(input?.contactBy) ? input.contactBy : 'EMAIL', phone: cleanPhone(input?.phone)
  };
  if (value.contactBy === 'EMAIL') value.phone = ''; // non serve: non si conserva
  const anonymous = linked && !value.name && !value.email;
  if (anonymous) { value.contactBy = 'NONE'; value.phone = ''; }
  const errors = {};
  if (!isDate(value.arrivalDate)) errors.arrivalDate = 'REQUIRED';
  else if (value.arrivalDate < shiftDate(today, -1)) errors.arrivalDate = 'ARRIVAL_PAST';
  else if (value.arrivalDate > shiftDate(today, 550)) errors.arrivalDate = 'DATE_TOO_FAR';
  if (!isDate(value.departureDate)) errors.departureDate = 'REQUIRED';
  else if (!errors.arrivalDate && value.departureDate <= value.arrivalDate) errors.departureDate = 'DEPARTURE_ORDER';
  else if (!errors.arrivalDate && value.departureDate > shiftDate(value.arrivalDate, MAX_NIGHTS)) errors.departureDate = 'STAY_TOO_LONG';
  if (![1, 2].includes(value.guestsCount)) errors.guestsCount = 'REQUIRED';
  if (!anonymous && !/\p{L}/u.test(value.name)) errors.name = 'REQUIRED';
  if (!anonymous && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(value.email)) errors.email = 'EMAIL_INVALID';
  if (!['EMAIL', 'NONE'].includes(value.contactBy) && !/^\+[1-9]\d{7,14}$/.test(value.phone)) errors.phone = value.phone && !value.phone.startsWith('+') ? 'PHONE_PREFIX' : 'PHONE_INVALID';
  if (input?.privacySeen !== true) errors.privacySeen = 'PRIVACY_REQUIRED';
  return { value, errors };
}

// Campi richiesti dalla schedina alloggiati (D.M. 7 gennaio 2013): niente di più.
export function parseGuest(input, today = todayInRome()) {
  const value = {
    lastName: clean(input?.lastName, 50), firstName: clean(input?.firstName, 50),
    sex: String(input?.sex || ''), birthDate: String(input?.birthDate || ''),
    birthCountry: String(input?.birthCountry || ''), birthPlace: clean(input?.birthPlace, 80), birthProvince: clean(input?.birthProvince, 2).toUpperCase(),
    citizenship: String(input?.citizenship || ''),
    docNumber: clean(input?.docNumber, 20).toUpperCase().replace(/\s/g, ''),
    issueCountry: String(input?.issueCountry || ''), issuePlace: clean(input?.issuePlace, 80), issueProvince: clean(input?.issueProvince, 2).toUpperCase()
  };
  const errors = {};
  for (const field of ['lastName', 'firstName']) if (!/\p{L}/u.test(value[field])) errors[field] = 'REQUIRED';
  if (!['M', 'F'].includes(value.sex)) errors.sex = 'REQUIRED';
  if (!isDate(value.birthDate)) errors.birthDate = 'REQUIRED';
  else if (value.birthDate > today || value.birthDate < shiftDate(today, -44000)) errors.birthDate = 'BIRTH_INVALID';
  for (const field of ['birthCountry', 'citizenship', 'issueCountry']) if (!COUNTRIES.includes(value[field])) errors[field] = 'REQUIRED';
  if (!/^[A-Z0-9\-/]{4,20}$/.test(value.docNumber)) errors.docNumber = 'DOC_NUMBER_INVALID';
  for (const [country, place, province] of [['birthCountry', 'birthPlace', 'birthProvince'], ['issueCountry', 'issuePlace', 'issueProvince']]) {
    if (value[country] === 'IT') {
      if (!/\p{L}/u.test(value[place])) errors[place] = 'REQUIRED';
      if (!/^[A-Z]{2}$/.test(value[province])) errors[province] = 'PROVINCE_INVALID';
    } else { value[place] = ''; value[province] = ''; }
  }
  return { value, errors };
}

// Il passaporto ha una sola pagina utile; gli altri documenti hanno due facciate.
export function missingSides(docType, sides) {
  if (!DOC_TYPES.includes(docType)) return ['TYPE'];
  if (sides.includes('BOTH')) return [];
  return (docType === 'PASSPORT' ? ['FRONT'] : ['FRONT', 'BACK']).filter(side => !sides.includes(side));
}
