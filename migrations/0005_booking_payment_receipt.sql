ALTER TABLE bookings ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'UNSPECIFIED';
ALTER TABLE bookings ADD COLUMN payment_due_date TEXT;
ALTER TABLE bookings ADD COLUMN payment_reference TEXT;
ALTER TABLE bookings ADD COLUMN receipt_name TEXT;
ALTER TABLE bookings ADD COLUMN receipt_address TEXT;
ALTER TABLE bookings ADD COLUMN receipt_tax_id TEXT;
