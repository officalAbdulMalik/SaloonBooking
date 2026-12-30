-- A visit that is being paid for holds its chair time until pay_by, then lets go.
ALTER TABLE bookings DROP CONSTRAINT bookings_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_status_check CHECK (status IN ('unpaid','pending','confirmed','arrived','done','no_show','cancelled'));
ALTER TABLE bookings ADD COLUMN pay_by timestamptz;

-- One deposit per booking. refund_due is written together with the cancellation, so a refund can't be forgotten if the payment service is down.
CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES bookings ON DELETE CASCADE,
  session_id text NOT NULL UNIQUE,
  url text NOT NULL,
  intent_id text,
  cents int NOT NULL CHECK (cents > 0),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','expired','refund_due','refunded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_status ON payments (status);

ALTER TABLE salons ADD COLUMN stripe_account text;
ALTER TABLE salons ADD COLUMN takes_deposits boolean NOT NULL DEFAULT false;

-- Emails are written here first and sent afterwards. dedupe_key stops the same news going out twice.
CREATE TABLE outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key text NOT NULL UNIQUE,
  email text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  link text NOT NULL DEFAULT '',
  link_label text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','sent','failed','skipped')),
  attempts int NOT NULL DEFAULT 0,
  try_after timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX outbox_waiting ON outbox (try_after) WHERE status IN ('queued','sending');
CREATE INDEX outbox_recent ON outbox (created_at DESC);

CREATE TABLE conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  customer_seen_at timestamptz NOT NULL DEFAULT now(),
  salon_seen_at timestamptz NOT NULL DEFAULT now(),
  last_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (salon_id, user_id)
);
CREATE INDEX conversations_user ON conversations (user_id);

CREATE TABLE chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('customer','salon')),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chat_messages_conversation ON chat_messages (conversation_id, created_at);

-- Uploaded photos, already shrunk, served from /media/<id>.
CREATE TABLE images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid REFERENCES salons ON DELETE CASCADE,
  user_id uuid REFERENCES users ON DELETE CASCADE,
  bytes bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((salon_id IS NULL) <> (user_id IS NULL))
);
CREATE INDEX images_salon ON images (salon_id);
CREATE INDEX images_user ON images (user_id);

-- A stylist's own login is tied to one chair.
ALTER TABLE memberships ADD COLUMN stylist_id uuid UNIQUE REFERENCES stylists ON DELETE CASCADE;
ALTER TABLE memberships ADD CONSTRAINT memberships_stylist CHECK ((role = 'stylist') = (stylist_id IS NOT NULL));
CREATE TABLE stylist_invites (
  stylist_id uuid PRIMARY KEY REFERENCES stylists ON DELETE CASCADE,
  salon_id uuid NOT NULL REFERENCES salons ON DELETE CASCADE,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stylist_invites_email ON stylist_invites (email);

ALTER TABLE platform_settings ADD COLUMN company_name text NOT NULL DEFAULT '';
ALTER TABLE platform_settings ADD COLUMN company_address text NOT NULL DEFAULT '';
ALTER TABLE platform_settings ADD COLUMN solo_price_cents int CHECK (solo_price_cents >= 0);
ALTER TABLE platform_settings ADD COLUMN salon_price_cents int CHECK (salon_price_cents >= 0);
