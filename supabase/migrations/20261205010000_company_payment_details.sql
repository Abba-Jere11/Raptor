-- Centralized Raptors company, correspondence and Zelle details.
-- Banking values remain restricted to private site_settings and secure documents.

ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS zelle_email text CHECK (zelle_email IS NULL OR (zelle_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND char_length(zelle_email) <= 254)),
  ADD COLUMN IF NOT EXISTS business_address text CHECK (business_address IS NULL OR char_length(business_address) <= 500),
  ADD COLUMN IF NOT EXISTS correspondence_address text CHECK (correspondence_address IS NULL OR char_length(correspondence_address) <= 500);

UPDATE site_settings
SET
  legal_name = 'Raptors Auto Group LLC',
  city = 'Seattle',
  bank_name = 'Bank of America, N.A.',
  account_name = 'Raptors Auto Group LLC',
  account_number = '138136976352',
  routing = '026009593',
  swift = 'BOFAUS3N',
  bank_address = '222 Broadway, New York, NY 10038',
  zelle_email = 'thedoubleraptor@gmail.com',
  business_address = '3016 NE 140th St, Seattle, Washington 98125, USA',
  correspondence_address = '101 Skyline Dr, Arlington, Wisconsin, USA',
  updated_at = now()
WHERE singleton = true;
