-- Self check-in, fase 1: accessi amministratore, sessioni, limiti, registro operazioni.
-- Solo nuove tabelle: nessuna modifica a bookings, booking_nights e pricing_rules.

CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  password_iterations INTEGER NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Dei token si conserva solo l'impronta SHA-256.
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  FOREIGN KEY (user_id) REFERENCES admin_users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_user ON admin_sessions(user_id);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

-- Il registro non deve contenere dati anagrafici, documenti o codici.
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_type TEXT NOT NULL CHECK(actor_type IN ('ADMIN','GUEST','SYSTEM')),
  actor_id TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_target ON audit_log(target_type, target_id);

-- Una registrazione vive da sola: booking_id è facoltativo e non crea mai prenotazioni.
CREATE TABLE IF NOT EXISTS checkin_registrations (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK(status IN ('DRAFT','SUBMITTED','CHANGES_REQUESTED','APPROVED','REJECTED','REVOKED','CLOSED')),
  locale TEXT NOT NULL DEFAULT 'it' CHECK(locale IN ('it','en')),
  arrival_date TEXT,
  departure_date TEXT,
  guests_count INTEGER CHECK(guests_count IS NULL OR guests_count IN (1,2)),
  booking_id TEXT,
  -- Riconoscimento dal vivo: senza questi campi le istruzioni di accesso restano chiuse.
  identity_verified_at TEXT,
  identity_verified_by TEXT,
  identity_method TEXT CHECK(identity_method IS NULL OR identity_method IN ('CAMERA','VIDEO_CALL','IN_PERSON')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK(arrival_date IS NULL OR departure_date IS NULL OR departure_date > arrival_date),
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL,
  FOREIGN KEY (identity_verified_by) REFERENCES admin_users(id)
);
CREATE INDEX IF NOT EXISTS idx_checkin_status ON checkin_registrations(status, arrival_date);
CREATE INDEX IF NOT EXISTS idx_checkin_booking ON checkin_registrations(booking_id);

CREATE TABLE IF NOT EXISTS checkin_tokens (
  token_hash TEXT PRIMARY KEY,
  registration_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('SESSION','RESUME')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  used_at TEXT,
  revoked_at TEXT,
  FOREIGN KEY (registration_id) REFERENCES checkin_registrations(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_checkin_tokens_registration ON checkin_tokens(registration_id);
