export type Look = { key: string; name: string; group: string; photo: string; min: number; fromCents: number; service: string; about: string; pos: string };

/** The look book. `service` is what a salon would call it, which is how a look finds who does it. */
export const LOOKS: Look[] = [
  { key: "bob", name: "Blonde blunt bob", group: "Short", photo: "/photos/look-bob.jpg", min: 165, fromCents: 15800, service: "Root colour", about: "Colour first, then one straight line at the jaw. Needs a trim every six weeks.", pos: "center 25%" },
  { key: "curls", name: "Curl cut and shape", group: "Curls", photo: "/photos/look-curls.jpg", min: 90, fromCents: 7200, service: "Curl cut", about: "Cut dry, curl by curl, so the shape is right when you leave.", pos: "50% 12%" },
  { key: "fade", name: "Skin fade", group: "Short", photo: "/photos/look-fade.jpg", min: 45, fromCents: 3000, service: "Skin fade", about: "Down to the skin at the sides with the length left on top.", pos: "90% 40%" },
  { key: "waves", name: "Balayage waves", group: "Colour", photo: "/photos/look-waves.jpg", min: 165, fromCents: 18500, service: "Balayage", about: "Hand-painted lights that grow out softly. Good for four months.", pos: "50% 25%" },
  { key: "braid", name: "Long braids", group: "Updos and braids", photo: "/photos/look-braid.jpg", min: 240, fromCents: 19000, service: "Long braids", about: "Knotless, waist length. Bring a book and something to eat.", pos: "60% 60%" },
  { key: "bun", name: "Event updo", group: "Updos and braids", photo: "/photos/look-bun.jpg", min: 75, fromCents: 8000, service: "Event updo", about: "Pinned to last from the photos to the last song.", pos: "center 10%" },
];
export const LOOK_GROUPS = ["Colour", "Curls", "Short", "Updos and braids"];

export const CATEGORIES: { name: string; services: string[]; icon: string }[] = [
  { name: "Hair", services: ["Cut and finish", "Restyle", "Curl cut", "Blow dry", "Event updo", "Long braids"], icon: "cut" },
  { name: "Colour", services: ["Root colour", "Balayage", "Gloss"], icon: "star" },
  { name: "Barber", services: ["Skin fade", "Scissor cut", "Beard trim"], icon: "user" },
  { name: "Nails", services: ["Gel manicure", "Pedicure"], icon: "heart" },
  { name: "Skin", services: ["Facial", "Waxing"], icon: "clock" },
  { name: "Brows and lashes", services: ["Brow lamination", "Lash lift"], icon: "grid" },
  { name: "Massage", services: ["Deep tissue massage", "Swedish massage"], icon: "check" },
];
export const CATEGORY_NAMES = CATEGORIES.map((c) => c.name);

export const REVIEW_TAGS = ["On time", "Listened well", "Great chat", "Calm", "Lasted for days"];
