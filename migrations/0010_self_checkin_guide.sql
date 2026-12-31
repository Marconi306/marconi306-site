-- Self check-in, fase 5: accesso protetto e guida digitale.
-- Codice della cassetta e password Wi-Fi si inseriscono solo dalla dashboard e restano cifrati.
-- Orari personalizzati per singola registrazione (ora italiana, AAAA-MM-GGTHH:MM); se vuoti valgono quelli generali.
ALTER TABLE checkin_registrations ADD COLUMN access_from TEXT;
ALTER TABLE checkin_registrations ADD COLUMN access_until TEXT;
-- Prima volta in cui l'ospite ha visto il codice.
ALTER TABLE checkin_registrations ADD COLUMN access_seen_at TEXT;

-- I testi iniziali della guida non sono in questo repository, che e' pubblico: stanno solo nel database e si modificano dalla dashboard.
