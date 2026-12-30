CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin')),
  photo text,
  area text NOT NULL DEFAULT '',
  hair jsonb NOT NULL DEFAULT '{}',
  prefs jsonb NOT NULL DEFAULT '{}',
  paused boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE login_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  code_hash text NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  used boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_codes_email ON login_codes (email, created_at);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE salons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  area text NOT NULL,
  address text NOT NULL,
  about text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  categories text[] NOT NULL DEFAULT '{}',
  photo text,
  gallery text[] NOT NULL DEFAULT '{}',
  timezone text NOT NULL DEFAULT 'America/New_York',
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','live','paused','declined')),
  listed boolean NOT NULL DEFAULT true,
  min_notice_min int NOT NULL DEFAULT 120,
  max_ahead_days int NOT NULL DEFAULT 56,
  cancel_hours int NOT NULL DEFAULT 24,
  auto_confirm boolean NOT NULL DEFAULT true,
  offer_waitlist boolean NOT NULL DEFAULT true,
  open_developing boolean NOT NULL DEFAULT true,
  deposit_rule text NOT NULL DEFAULT 'long' CHECK (deposit_rule IN ('none','long','all')),
  deposit_cents int NOT NULL DEFAULT 3000 CHECK (deposit_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  salon_id uuid NOT NULL REFERENCES salons ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner','stylist')),
  PRIMARY KEY (user_id, salon_id)
);

CREATE TABLE stylists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons ON DELETE CASCADE,
  name text NOT NULL,
  title text NOT NULL DEFAULT '',
  photo text,
  commission_pct int NOT NULL DEFAULT 45 CHECK (commission_pct BETWEEN 0 AND 100),
  active boolean NOT NULL DEFAULT true,
  position int NOT NULL DEFAULT 0
);
CREATE INDEX stylists_salon ON stylists (salon_id);

-- One working stretch per weekday. Minutes after midnight, in the salon's own time zone.
CREATE TABLE stylist_hours (
  stylist_id uuid NOT NULL REFERENCES stylists ON DELETE CASCADE,
  weekday int NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_min int NOT NULL CHECK (start_min BETWEEN 0 AND 1440),
  end_min int NOT NULL CHECK (end_min BETWEEN 0 AND 1440),
  PRIMARY KEY (stylist_id, weekday),
  CHECK (end_min > start_min)
);

CREATE TABLE services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL,
  price_cents int NOT NULL CHECK (price_cents >= 0),
  apply_min int NOT NULL CHECK (apply_min > 0),
  develop_min int NOT NULL DEFAULT 0 CHECK (develop_min >= 0),
  finish_min int NOT NULL DEFAULT 0 CHECK (finish_min >= 0),
  active boolean NOT NULL DEFAULT true,
  position int NOT NULL DEFAULT 0
);
CREATE INDEX services_salon ON services (salon_id);

CREATE TABLE stylist_services (
  stylist_id uuid NOT NULL REFERENCES stylists ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES services ON DELETE CASCADE,
  PRIMARY KEY (stylist_id, service_id)
);

CREATE TABLE clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons ON DELETE CASCADE,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (salon_id, user_id)
);

CREATE TABLE bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref text NOT NULL UNIQUE,
  salon_id uuid NOT NULL REFERENCES salons ON DELETE CASCADE,
  stylist_id uuid NOT NULL REFERENCES stylists,
  client_id uuid NOT NULL REFERENCES clients ON DELETE CASCADE,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  title text NOT NULL,
  service_ids uuid[] NOT NULL,
  lines jsonb NOT NULL,
  parts jsonb NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  total_cents int NOT NULL,
  deposit_cents int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending','confirmed','arrived','done','no_show','cancelled')),
  late_cancel boolean NOT NULL DEFAULT false,
  source text NOT NULL DEFAULT 'search' CHECK (source IN ('search','link','desk','waitlist')),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
CREATE INDEX bookings_salon_time ON bookings (salon_id, starts_at);
CREATE INDEX bookings_user_time ON bookings (user_id, starts_at);
CREATE INDEX bookings_client ON bookings (client_id);

CREATE TABLE waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES services ON DELETE CASCADE,
  day date NOT NULL,
  from_min int NOT NULL,
  to_min int NOT NULL,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','offered','accepted','passed','left')),
  offer_stylist_id uuid REFERENCES stylists ON DELETE SET NULL,
  offer_starts_at timestamptz,
  offer_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (to_min > from_min)
);
CREATE INDEX waitlist_salon ON waitlist (salon_id, day, status);

-- Every minute a stylist cannot be booked: hands-on work, blocked time, and waitlist holds.
-- Developing time is left out when the salon opens it, which is what lets a short service fit inside.
-- The constraint makes two overlapping rows impossible, whatever the application does.
CREATE TABLE chair_time (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stylist_id uuid NOT NULL REFERENCES stylists ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  booking_id uuid REFERENCES bookings ON DELETE CASCADE,
  waitlist_id uuid REFERENCES waitlist ON DELETE CASCADE,
  reason text NOT NULL DEFAULT '',
  CHECK (ends_at > starts_at),
  CONSTRAINT chair_time_no_overlap EXCLUDE USING gist (
    stylist_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  )
);
CREATE INDEX chair_time_booking ON chair_time (booking_id);

CREATE TABLE reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES bookings ON DELETE CASCADE,
  salon_id uuid NOT NULL REFERENCES salons ON DELETE CASCADE,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  rating int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  tags text[] NOT NULL DEFAULT '{}',
  body text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'live' CHECK (status IN ('live','reported','removed')),
  report_reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reviews_salon ON reviews (salon_id);

CREATE TABLE saved (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('salon','look')),
  key text NOT NULL,
  PRIMARY KEY (user_id, kind, key)
);

CREATE TABLE contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  booking_ref text NOT NULL DEFAULT '',
  body text NOT NULL,
  answered boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE platform_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  fee_pct numeric(5,2) NOT NULL DEFAULT 5,
  offer_hold_min int NOT NULL DEFAULT 10,
  support_email text NOT NULL DEFAULT ''
);
INSERT INTO platform_settings DEFAULT VALUES;
