-- Self check-in, fase 4: gestione dalla dashboard.
-- Della comunicazione ad Alloggiati Web resta solo il riferimento della ricevuta.
ALTER TABLE checkin_registrations ADD COLUMN alloggiati_receipt TEXT;
ALTER TABLE checkin_registrations ADD COLUMN alloggiati_sent_at TEXT;
ALTER TABLE checkin_registrations ADD COLUMN data_deleted_at TEXT;

-- Una prenotazione può avere una sola registrazione collegata.
DROP INDEX IF EXISTS idx_checkin_booking;
CREATE UNIQUE INDEX IF NOT EXISTS idx_checkin_booking ON checkin_registrations(booking_id) WHERE booking_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS checkin_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT
);
