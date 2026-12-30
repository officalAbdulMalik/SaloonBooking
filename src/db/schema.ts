import { boolean, customType, date, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { Part } from "@/lib/availability";

// Mirrors db/migrations. Change the database there first, then here.
const id = () => uuid("id").primaryKey().defaultRandom();
const at = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export type Hair = { type?: string; lastColour?: string; patchTest?: string; allergies?: string; chair?: string };
export type Prefs = { reminders?: boolean; waitlist?: boolean; trim?: boolean; offers?: boolean };
export type Line = { name: string; cents: number };

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull(),
  name: text("name").notNull().default(""),
  phone: text("phone").notNull().default(""),
  role: text("role").$type<"customer" | "admin">().notNull().default("customer"),
  photo: text("photo"),
  area: text("area").notNull().default(""),
  hair: jsonb("hair").$type<Hair>().notNull().default({}),
  prefs: jsonb("prefs").$type<Prefs>().notNull().default({}),
  paused: boolean("paused").notNull().default(false),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull(),
  expiresAt: at("expires_at").notNull(),
});

export const appCodes = pgTable("app_codes", {
  codeHash: text("code_hash").primaryKey(),
  userId: uuid("user_id").notNull(),
  challenge: text("challenge").notNull(),
  expiresAt: at("expires_at").notNull(),
});

export type SalonStatus = "waiting" | "live" | "paused" | "declined";
export const salons = pgTable("salons", {
  id: id(),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  area: text("area").notNull(),
  address: text("address").notNull(),
  about: text("about").notNull().default(""),
  phone: text("phone").notNull().default(""),
  categories: text("categories").array().notNull().default([]),
  photo: text("photo"),
  gallery: text("gallery").array().notNull().default([]),
  timezone: text("timezone").notNull().default("America/New_York"),
  status: text("status").$type<SalonStatus>().notNull().default("waiting"),
  listed: boolean("listed").notNull().default(true),
  minNoticeMin: integer("min_notice_min").notNull().default(120),
  maxAheadDays: integer("max_ahead_days").notNull().default(56),
  cancelHours: integer("cancel_hours").notNull().default(24),
  autoConfirm: boolean("auto_confirm").notNull().default(true),
  offerWaitlist: boolean("offer_waitlist").notNull().default(true),
  openDeveloping: boolean("open_developing").notNull().default(true),
  depositRule: text("deposit_rule").$type<"none" | "long" | "all">().notNull().default("long"),
  depositCents: integer("deposit_cents").notNull().default(3000),
  stripeAccount: text("stripe_account"),
  /** True once Stripe says this salon can receive money. */
  takesDeposits: boolean("takes_deposits").notNull().default(false),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const memberships = pgTable(
  "memberships",
  {
    userId: uuid("user_id").notNull(),
    salonId: uuid("salon_id").notNull(),
    role: text("role").$type<"owner" | "stylist">().notNull().default("owner"),
    stylistId: uuid("stylist_id"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.salonId] })],
);

export const stylists = pgTable("stylists", {
  id: id(),
  salonId: uuid("salon_id").notNull(),
  name: text("name").notNull(),
  title: text("title").notNull().default(""),
  photo: text("photo"),
  commissionPct: integer("commission_pct").notNull().default(45),
  active: boolean("active").notNull().default(true),
  position: integer("position").notNull().default(0),
});

export const stylistHours = pgTable(
  "stylist_hours",
  {
    stylistId: uuid("stylist_id").notNull(),
    weekday: integer("weekday").notNull(),
    startMin: integer("start_min").notNull(),
    endMin: integer("end_min").notNull(),
  },
  (t) => [primaryKey({ columns: [t.stylistId, t.weekday] })],
);

export const services = pgTable("services", {
  id: id(),
  salonId: uuid("salon_id").notNull(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  priceCents: integer("price_cents").notNull(),
  applyMin: integer("apply_min").notNull(),
  developMin: integer("develop_min").notNull().default(0),
  finishMin: integer("finish_min").notNull().default(0),
  active: boolean("active").notNull().default(true),
  position: integer("position").notNull().default(0),
});

export const stylistServices = pgTable(
  "stylist_services",
  { stylistId: uuid("stylist_id").notNull(), serviceId: uuid("service_id").notNull() },
  (t) => [primaryKey({ columns: [t.stylistId, t.serviceId] })],
);

export const clients = pgTable("clients", {
  id: id(),
  salonId: uuid("salon_id").notNull(),
  userId: uuid("user_id"),
  name: text("name").notNull(),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: at("created_at").notNull().defaultNow(),
});

export type BookingStatus = "unpaid" | "pending" | "confirmed" | "arrived" | "done" | "no_show" | "cancelled";
export type BookingSource = "search" | "link" | "desk" | "waitlist";
export const bookings = pgTable("bookings", {
  id: id(),
  ref: text("ref").notNull(),
  salonId: uuid("salon_id").notNull(),
  stylistId: uuid("stylist_id").notNull(),
  clientId: uuid("client_id").notNull(),
  userId: uuid("user_id"),
  title: text("title").notNull(),
  serviceIds: uuid("service_ids").array().notNull(),
  lines: jsonb("lines").$type<Line[]>().notNull(),
  parts: jsonb("parts").$type<Part[]>().notNull(),
  startsAt: at("starts_at").notNull(),
  endsAt: at("ends_at").notNull(),
  totalCents: integer("total_cents").notNull(),
  depositCents: integer("deposit_cents").notNull().default(0),
  status: text("status").$type<BookingStatus>().notNull().default("confirmed"),
  payBy: at("pay_by"),
  lateCancel: boolean("late_cancel").notNull().default(false),
  source: text("source").$type<BookingSource>().notNull().default("search"),
  note: text("note").notNull().default(""),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const waitlist = pgTable("waitlist", {
  id: id(),
  salonId: uuid("salon_id").notNull(),
  userId: uuid("user_id").notNull(),
  serviceId: uuid("service_id").notNull(),
  day: date("day", { mode: "string" }).notNull(),
  fromMin: integer("from_min").notNull(),
  toMin: integer("to_min").notNull(),
  status: text("status").$type<"waiting" | "offered" | "accepted" | "passed" | "left">().notNull().default("waiting"),
  offerStylistId: uuid("offer_stylist_id"),
  offerStartsAt: at("offer_starts_at"),
  offerExpiresAt: at("offer_expires_at"),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const chairTime = pgTable("chair_time", {
  id: id(),
  stylistId: uuid("stylist_id").notNull(),
  startsAt: at("starts_at").notNull(),
  endsAt: at("ends_at").notNull(),
  bookingId: uuid("booking_id"),
  waitlistId: uuid("waitlist_id"),
  reason: text("reason").notNull().default(""),
});

export const reviews = pgTable("reviews", {
  id: id(),
  bookingId: uuid("booking_id").notNull(),
  salonId: uuid("salon_id").notNull(),
  userId: uuid("user_id"),
  rating: integer("rating").notNull(),
  tags: text("tags").array().notNull().default([]),
  body: text("body").notNull().default(""),
  photo: text("photo"),
  status: text("status").$type<"live" | "reported" | "removed">().notNull().default("live"),
  reportReason: text("report_reason").notNull().default(""),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const saved = pgTable(
  "saved",
  {
    userId: uuid("user_id").notNull(),
    kind: text("kind").$type<"salon" | "look">().notNull(),
    key: text("key").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind, t.key] })],
);

export const contactMessages = pgTable("contact_messages", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  bookingRef: text("booking_ref").notNull().default(""),
  body: text("body").notNull(),
  answered: boolean("answered").notNull().default(false),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const platformSettings = pgTable("platform_settings", {
  id: integer("id").primaryKey().default(1),
  feePct: numeric("fee_pct", { precision: 5, scale: 2 }).notNull().default("5"),
  offerHoldMin: integer("offer_hold_min").notNull().default(10),
  supportEmail: text("support_email").notNull().default(""),
  companyName: text("company_name").notNull().default(""),
  companyAddress: text("company_address").notNull().default(""),
  soloPriceCents: integer("solo_price_cents"),
  salonPriceCents: integer("salon_price_cents"),
});

export const payments = pgTable("payments", {
  id: id(),
  bookingId: uuid("booking_id").notNull(),
  sessionId: text("session_id").notNull(),
  url: text("url").notNull(),
  intentId: text("intent_id"),
  cents: integer("cents").notNull(),
  /** The most the salon may keep if they cancel late or don't come. */
  keepCents: integer("keep_cents"),
  /** What goes back, when that isn't all of it. */
  refundCents: integer("refund_cents"),
  status: text("status").$type<"open" | "paid" | "expired" | "refund_due" | "refunded">().notNull().default("open"),
  createdAt: at("created_at").notNull().defaultNow(),
  updatedAt: at("updated_at").notNull().defaultNow(),
});

export const tips = pgTable("tips", {
  id: id(),
  bookingId: uuid("booking_id").notNull(),
  stylistId: uuid("stylist_id").notNull(),
  sessionId: text("session_id").notNull(),
  cents: integer("cents").notNull(),
  status: text("status").$type<"open" | "paid" | "expired">().notNull().default("open"),
  createdAt: at("created_at").notNull().defaultNow(),
  updatedAt: at("updated_at").notNull().defaultNow(),
});

export const outbox = pgTable("outbox", {
  id: id(),
  dedupeKey: text("dedupe_key").notNull(),
  email: text("email").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  link: text("link").notNull().default(""),
  linkLabel: text("link_label").notNull().default(""),
  status: text("status").$type<"queued" | "sending" | "sent" | "failed" | "skipped">().notNull().default("queued"),
  attempts: integer("attempts").notNull().default(0),
  tryAfter: at("try_after").notNull().defaultNow(),
  expiresAt: at("expires_at"),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const conversations = pgTable("conversations", {
  id: id(),
  salonId: uuid("salon_id").notNull(),
  userId: uuid("user_id").notNull(),
  customerSeenAt: at("customer_seen_at").notNull().defaultNow(),
  salonSeenAt: at("salon_seen_at").notNull().defaultNow(),
  lastAt: at("last_at").notNull().defaultNow(),
});

export type Side = "customer" | "salon";
export const chatMessages = pgTable("chat_messages", {
  id: id(),
  conversationId: uuid("conversation_id").notNull(),
  side: text("side").$type<Side>().notNull(),
  body: text("body").notNull(),
  photo: text("photo"),
  createdAt: at("created_at").notNull().defaultNow(),
});

const bytea = customType<{ data: Uint8Array }>({ dataType: () => "bytea" });
export const images = pgTable("images", {
  id: id(),
  salonId: uuid("salon_id"),
  userId: uuid("user_id"),
  bytes: bytea("bytes").notNull(),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const stylistInvites = pgTable("stylist_invites", {
  stylistId: uuid("stylist_id").primaryKey(),
  salonId: uuid("salon_id").notNull(),
  email: text("email").notNull(),
  createdAt: at("created_at").notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Salon = typeof salons.$inferSelect;
export type Stylist = typeof stylists.$inferSelect;
export type Service = typeof services.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type WaitlistRow = typeof waitlist.$inferSelect;
