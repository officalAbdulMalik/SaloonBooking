-- Photos in reviews and in messages.
ALTER TABLE reviews ADD COLUMN photo text;
ALTER TABLE chat_messages ADD COLUMN photo text;

-- Somebody who pays the whole price up front still only risks the deposit. keep_cents is the most a salon may keep
-- after a late cancellation or a missed visit, and refund_cents is what goes back when that isn't everything.
ALTER TABLE payments ADD COLUMN keep_cents int CHECK (keep_cents >= 0);
ALTER TABLE payments ADD COLUMN refund_cents int CHECK (refund_cents > 0);

-- Tips are paid through Stripe to the salon, marked for the stylist who earned them. Trying again makes a new row.
CREATE TABLE tips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings ON DELETE CASCADE,
  stylist_id uuid NOT NULL REFERENCES stylists ON DELETE CASCADE,
  session_id text NOT NULL UNIQUE,
  cents int NOT NULL CHECK (cents > 0),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tips_booking ON tips (booking_id);
CREATE INDEX tips_stylist ON tips (stylist_id, updated_at);
CREATE INDEX tips_open ON tips (created_at) WHERE status = 'open';
