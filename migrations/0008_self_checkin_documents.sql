-- Self check-in, fase 3: elenco dei documenti. Le immagini sono cifrate nell'archivio
-- privato R2; qui resta solo il riferimento, che non contiene dati dell'ospite.
CREATE TABLE IF NOT EXISTS checkin_documents (
  registration_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK(position IN (1,2)),
  side TEXT NOT NULL CHECK(side IN ('FRONT','BACK','BOTH')),
  object_key TEXT NOT NULL UNIQUE,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (registration_id, position, side),
  FOREIGN KEY (registration_id) REFERENCES checkin_registrations(id) ON DELETE CASCADE
);
