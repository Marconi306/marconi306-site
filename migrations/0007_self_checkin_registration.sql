-- Self check-in, fase 2: dati della registrazione e regolamento con versioni.
-- contact_enc e data_enc sono cifrati (AES-256-GCM) dall'applicazione.

ALTER TABLE checkin_registrations ADD COLUMN contact_enc TEXT;
ALTER TABLE checkin_registrations ADD COLUMN email_hash TEXT;
ALTER TABLE checkin_registrations ADD COLUMN privacy_version TEXT;
ALTER TABLE checkin_registrations ADD COLUMN privacy_seen_at TEXT;
ALTER TABLE checkin_registrations ADD COLUMN rules_version INTEGER;
ALTER TABLE checkin_registrations ADD COLUMN rules_accepted_at TEXT;
ALTER TABLE checkin_registrations ADD COLUMN submitted_at TEXT;
ALTER TABLE checkin_registrations ADD COLUMN review_message TEXT;
ALTER TABLE checkin_registrations ADD COLUMN reviewed_at TEXT;
ALTER TABLE checkin_registrations ADD COLUMN reviewed_by TEXT;
CREATE INDEX IF NOT EXISTS idx_checkin_email ON checkin_registrations(email_hash);

CREATE TABLE IF NOT EXISTS checkin_guests (
  registration_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK(position IN (1,2)),
  doc_type TEXT CHECK(doc_type IS NULL OR doc_type IN ('ID_CARD','PASSPORT','DRIVING_LICENCE')),
  data_enc TEXT,
  PRIMARY KEY (registration_id, position),
  FOREIGN KEY (registration_id) REFERENCES checkin_registrations(id) ON DELETE CASCADE
);

-- Ogni pubblicazione crea una nuova versione: quelle accettate restano consultabili.
CREATE TABLE IF NOT EXISTS house_rules (
  version INTEGER PRIMARY KEY AUTOINCREMENT,
  content TEXT NOT NULL,
  published_at TEXT NOT NULL DEFAULT (datetime('now')),
  published_by TEXT
);

INSERT INTO house_rules (content) VALUES ('[
{"titleIt":"Arrivo e partenza","textIt":"Il check-in è possibile dalle 15:00 alle 21:00, il check-out entro le 11:00. Se prevedi un orario diverso, scrivici in anticipo: faremo il possibile per aiutarti.","titleEn":"Arrival and departure","textEn":"Check-in is available from 3:00 pm to 9:00 pm, check-out by 11:00 am. If you expect a different time, please let us know in advance: we will do our best to help."},
{"titleIt":"La camera","textIt":"Marconi306 è una camera matrimoniale con bagno privato, non un appartamento: non è disponibile una cucina.","titleEn":"The room","textEn":"Marconi306 is a double room with a private bathroom, not an apartment: there is no kitchen."},
{"titleIt":"Ospiti","textIt":"Per la sicurezza di tutti, l''accesso è riservato alle persone registrate. Non sono previste feste o eventi.","titleEn":"Guests","textEn":"For everyone''s safety, access is reserved for registered guests. Parties and events are not permitted."},
{"titleIt":"Fumo","textIt":"Gli ambienti interni sono senza fumo. Puoi fumare nello spazio esterno.","titleEn":"Smoking","textEn":"All indoor areas are smoke-free. You are welcome to smoke in the outdoor area."},
{"titleIt":"Asciugamani","textIt":"Gli asciugamani della struttura sono pensati per la camera e il bagno: ti chiediamo di non usarli all''esterno o in spiaggia.","titleEn":"Towels","textEn":"Our towels are intended for the room and bathroom: please do not use them outdoors or at the beach."},
{"titleIt":"Il cortile","textIt":"L''ingresso della camera è privato. Il cortile è anche uno spazio di servizio: i proprietari possono accedervi per raggiungere i ripostigli, conferire i rifiuti, innaffiare le piante e svolgere la normale manutenzione, sempre con attenzione alla tua tranquillità.","titleEn":"The courtyard","textEn":"The entrance to your room is private. The courtyard is also a service area: the owners may use it to reach the storage rooms, dispose of waste, water the plants and carry out ordinary maintenance, always with care for your peace and quiet."},
{"titleIt":"Guasti, danni e smarrimenti","textIt":"Se qualcosa non funziona, si rompe o va smarrito, avvisaci subito: risolveremo insieme nel modo più semplice.","titleEn":"Faults, damage and lost items","textEn":"If something stops working, breaks or goes missing, please tell us straight away: we will sort it out together."},
{"titleIt":"Tassa di soggiorno","textIt":"La tassa di soggiorno (1 € per persona per notte, salvo esenzioni) si lascia in contanti in camera al momento della partenza.","titleEn":"City tax","textEn":"The city tax (€1 per person per night, unless exempt) is left in cash in the room when you depart."}
]');
