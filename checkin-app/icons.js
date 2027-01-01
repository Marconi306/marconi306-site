// Icone disegnate per il check-in. «t» è la parte colorata, «m» quella che si muove quando l'icona entra nello schermo.
const DRAWINGS = {
  clock: ['sea', '<circle class="t" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><g class="m turn"><path d="M12 12V6.5"/></g><path d="M12 12l3.6 2.2"/>'],
  bed: ['clay', '<path class="t" d="M3 12h18v5H3z"/><path d="M3 19V6M21 19v-4.500a2.500 2.500 0 0 0-2.500-2.500H3M3 17h18"/><rect class="m rise" x="5.500" y="8.500" width="5" height="3.500" rx="1.200"/>'],
  people: ['sage', '<path class="t" d="M3 19c0-3.300 2.500-5.500 6-5.500s6 2.200 6 5.500z"/><circle cx="9" cy="8" r="3.300"/><path d="M3 19c0-3.300 2.500-5.500 6-5.500s6 2.200 6 5.500z"/><g class="m slide"><path d="M15.500 5a3 3 0 0 1 0 5.800M17.500 13.900c2.200.7 3.500 2.500 3.500 5.100h-2.500"/></g>'],
  smoke: ['clay', '<path class="t" d="M3 15h12v3H3z"/><path d="M3 15h12v3H3zM18 15v3M21 15v3"/><path class="m drift" d="M18 12c0-2.500-3-2-3-4.500M21 12c0-4-3.500-3-3.500-6"/><path d="M4 5l15 15"/>'],
  towel: ['sea', '<path class="t" d="M6 5h9v14H6z"/><path d="M3 5h18"/><g class="m sway"><path d="M6 5v14h9V5M6 15.500h9"/><path d="M15 5v9h3V5"/></g>'],
  plant: ['sage', '<path class="t" d="M7 15h10l-1.300 6H8.300z"/><path d="M7 15h10l-1.300 6H8.300z"/><g class="m sway"><path d="M12 15V8"/><path class="t" d="M12 9c0-3.500 2.200-5.500 6-5.500 0 3.700-2.200 5.500-6 5.500zM12 12c0-2.800-2-4.500-5.500-4.500 0 3 2 4.500 5.500 4.500z"/><path d="M12 9c0-3.500 2.200-5.500 6-5.500 0 3.700-2.200 5.500-6 5.500zM12 12c0-2.800-2-4.500-5.500-4.500 0 3 2 4.500 5.500 4.500z"/></g>'],
  tool: ['sun', '<g class="m sway"><path class="t" d="M14.500 6.500a4.500 4.500 0 0 1 5.800-1.200l-2.900 2.900.5 1.900 1.900.5 1-1a4.500 4.500 0 0 1-6 4.300L8.500 20.200a2.100 2.100 0 0 1-3-3l6.300-6.300a4.500 4.500 0 0 1 2.700-4.400z"/><path d="M14.500 6.500a4.500 4.500 0 0 1 5.800-1.200l-2.900 2.900.5 1.900 1.900.5 1-1a4.500 4.500 0 0 1-6 4.300L8.500 20.200a2.100 2.100 0 0 1-3-3l6.300-6.300a4.500 4.500 0 0 1 2.700-4.400z"/></g>'],
  coin: ['sun', '<g class="m flip"><circle class="t" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M15.500 8.500a4.500 4.500 0 1 0 0 7M7 11h6M7 13.500h5"/></g>'],
  paw: ['clay', '<path class="t" d="M12 12c2.800 0 5 2.700 5 5 0 1.800-1.300 2.500-2.700 2.500-1 0-1.500-.5-2.300-.5s-1.300.5-2.300.5C8.300 19.500 7 18.800 7 17c0-2.300 2.200-5 5-5z"/><g class="m rise"><path d="M12 12c2.800 0 5 2.700 5 5 0 1.800-1.300 2.500-2.700 2.500-1 0-1.500-.5-2.300-.5s-1.300.5-2.300.5C8.300 19.500 7 18.800 7 17c0-2.300 2.200-5 5-5z"/><circle cx="5.500" cy="11" r="1.600"/><circle cx="9.300" cy="7" r="1.700"/><circle cx="14.700" cy="7" r="1.700"/><circle cx="18.500" cy="11" r="1.600"/></g>'],
  moon: ['sea', '<g class="m sway"><path class="t" d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/></g><path d="M16 4v4M14 6h4"/>'],
  bin: ['sage', '<path class="t" d="M6 8h12l-1 12H7z"/><path d="M6 8h12l-1 12H7zM10 11.500v5M14 11.500v5"/><g class="m rise"><path d="M4 8h16M9.500 8V5h5v3"/></g>'],
  key: ['sun', '<g class="m sway"><circle class="t" cx="8" cy="12" r="4.500"/><circle cx="8" cy="12" r="4.500"/><path d="M12.500 12H21v3.500M17.500 12v3"/></g>'],
  leaf: ['sage', '<g class="m sway"><path class="t" d="M5 19C4 10 10 4.500 20 4.500 20 14 14.500 20 5 19z"/><path d="M5 19C4 10 10 4.500 20 4.500 20 14 14.500 20 5 19zM5 19l8-8"/></g>'],
  calendar: ['sage', '<path class="t" d="M4 6h16v4H4z"/><path d="M4 6h16v14H4zM4 10h16M8 3.500V7M16 3.500V7"/><path class="m rise" d="M8.500 15l2.300 2.300 4.700-4.600"/>'],
  card: ['clay', '<rect class="t" x="3" y="5" width="18" height="14" rx="1.500"/><rect x="3" y="5" width="18" height="14" rx="1.500"/><g class="m slide"><circle cx="8.500" cy="10.500" r="2"/><path d="M5.500 16c.3-1.700 1.400-2.500 3-2.500s2.700.8 3 2.500M14.500 9.500H18M14.500 13H18"/></g>'],
  chat: ['sea', '<g class="m rise"><path class="t" d="M12 4c5 0 9 3.200 9 7.500S17 19 12 19c-1.100 0-2.200-.2-3.200-.5L4 20.500l1.300-3.900C3.900 15.300 3 13.500 3 11.500 3 7.200 7 4 12 4z"/><path d="M12 4c5 0 9 3.200 9 7.500S17 19 12 19c-1.100 0-2.200-.2-3.200-.5L4 20.500l1.300-3.900C3.900 15.300 3 13.500 3 11.500 3 7.200 7 4 12 4zM8 11.500h.01M12 11.500h.01M16 11.500h.01"/></g>'],
  search: ['sun', '<g class="m slide"><circle class="t" cx="10.500" cy="10.500" r="6.500"/><circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.300 15.300L20.500 20.500"/></g>'],
  pencil: ['sun', '<g class="m sway"><path class="t" d="M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19z"/><path d="M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19zM14 6.500l3.500 3.500"/></g>'],
  heart: ['clay', '<g class="m beat"><path class="t" d="M12 20C5 15.500 3 12 3 8.800 3 6 5 4 7.500 4 9.500 4 11 5 12 6.800 13 5 14.500 4 16.500 4 19 4 21 6 21 8.800c0 3.200-2 6.700-9 11.200z"/><path d="M12 20C5 15.500 3 12 3 8.800 3 6 5 4 7.500 4 9.500 4 11 5 12 6.800 13 5 14.500 4 16.500 4 19 4 21 6 21 8.800c0 3.200-2 6.700-9 11.200z"/></g>'],
  camera: ['sage', '<path class="t" d="M4 7.500h3.500L9 5h6l1.500 2.500H20A1.500 1.500 0 0 1 21.500 9v9a1.500 1.500 0 0 1-1.500 1.500H4A1.500 1.500 0 0 1 2.500 18V9A1.500 1.500 0 0 1 4 7.500z"/><path d="M4 7.500h3.500L9 5h6l1.500 2.500H20A1.500 1.500 0 0 1 21.500 9v9a1.500 1.500 0 0 1-1.500 1.500H4A1.500 1.500 0 0 1 2.500 18V9A1.500 1.500 0 0 1 4 7.500z"/><circle class="m beat" cx="12" cy="13" r="3.600"/>'],
  pin: ['clay', '<g class="m rise"><path class="t" d="M12 21c-4.500-4.800-7-8-7-11.300a7 7 0 0 1 14 0c0 3.300-2.500 6.500-7 11.300z"/><path d="M12 21c-4.500-4.800-7-8-7-11.300a7 7 0 0 1 14 0c0 3.300-2.500 6.500-7 11.300z"/><circle cx="12" cy="9.700" r="2.500"/></g>'],
  shower: ['sea', '<path class="t" d="M6 11a6 6 0 0 1 12 0z"/><path d="M12 5V3M5 11h14M6 11a6 6 0 0 1 12 0"/><path class="m drift" d="M8 14.500v2M12 14.500v2M16 14.500v2M10 18.500v2M14 18.500v2"/>'],
  wifi: ['sea', '<path class="t" d="M12 19L3 9.500c5-4.600 13-4.600 18 0z"/><g class="m rise"><path d="M3 9.500c5-4.600 13-4.600 18 0M6 13c3.400-3 8.600-3 12 0M9 16.200c1.700-1.500 4.300-1.500 6 0M12 19.300h.01"/></g>'],
  info: ['sun', '<circle class="t" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path class="m rise" d="M12 11.500V16M12 8h.01"/>'],
  book: ['sage', '<path class="t" d="M12 6.500C9.500 5 6.500 4.500 3.500 5v13c3-.5 6 0 8.500 1.500z"/><path d="M12 6.500C9.500 5 6.500 4.500 3.500 5v13c3-.5 6 0 8.500 1.500zM12 6.500v13"/><path class="m slide" d="M12 6.500C14.500 5 17.500 4.500 20.500 5v13c-3-.5-6 0-8.500 1.500"/>'],
  done: ['sage', '<path class="draw" d="M6 12.500l4 4 8-8.500"/>']
};

// Il regolamento si modifica dalla dashboard: l'icona si sceglie dal titolo, così vale anche per le voci nuove.
const RULES = [
  [/arriv|partenz|orari|check-?(in|out)/i, 'clock'], [/fum/i, 'smoke'], [/asciugaman|lenzuol|biancheria/i, 'towel'], [/cortil|giardin|estern|piant/i, 'plant'], [/tass|pagament|contant/i, 'coin'],
  [/guast|dann|smarri|riparaz/i, 'tool'], [/animal|cani|gatt/i, 'paw'], [/silenzi|rumor|quiete|notte/i, 'moon'], [/rifiut|raccolta/i, 'bin'], [/chiav|cassett/i, 'key'], [/ospit|visit|fest/i, 'people'], [/camera|stanza|letto/i, 'bed']
];
export const ruleIcon = title => RULES.find(([words]) => words.test(title || ''))?.[1] || 'leaf';

// Stessa regola per la guida: le sezioni nuove prendono l'icona più vicina al loro titolo.
const SECTIONS = [
  [/arriv|indirizz|posizion|parchegg|dove/i, 'pin'], [/chiav|cassett|access|entrar/i, 'key'], [/bagno|docci/i, 'shower'], [/wi-?fi|internet/i, 'wifi'], [/informaz|utili|consigl/i, 'info'], ...RULES
];
export const sectionIcon = title => SECTIONS.find(([words]) => words.test(title || ''))?.[1] || 'leaf';

const watcher = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('seen'); watcher.unobserve(entry.target); }
}, { threshold: .6 }) : null;

export function icon(name, extra = '') {
  const [tone, drawing] = DRAWINGS[name], tile = document.createElement('span');
  tile.className = `icon tone-${tone} ${extra}`.trim();
  tile.setAttribute('aria-hidden', 'true');
  const svg = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg>`, 'image/svg+xml').documentElement;
  tile.append(document.importNode(svg, true));
  watcher?.observe(tile);
  return tile;
}
