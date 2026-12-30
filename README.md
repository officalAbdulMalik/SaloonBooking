# SaloonBooking

Book a salon visit by seeing each salon's day as one line. Green is open, and you take a piece of it.

One app holds four parts:

| Part | Where | Who |
| --- | --- | --- |
| Website | `/`, `/looks`, `/for-salons`, `/about`, `/help`, `/list-your-salon` | Everyone |
| Booking | `/find`, `/salons/...`, `/bookings`, `/you` | Customers. On a phone it has a tab bar and can be added to the home screen |
| Salon panel | `/panel` | Salon owners |
| Admin panel | `/admin` | People who run SaloonBooking |

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer. There is no database to install.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The first page takes a few seconds while sample salons are created in `.data/`. On the sign-in page, tap one of the sample people:

- **Maya**, a customer
- **Ama**, who owns Copper & Comb
- **Rana**, the platform admin

You can also sign in with any email. No email is sent while developing, so the code appears on the page. `npm run db:reset` brings the sample data back.

## Check it

```bash
npm run typecheck
npm run lint
npm test                # booking rules, against an in-memory Postgres
npm run build && npm run test:e2e   # real browser, needs `npx playwright install chromium` once
```

## How booking works

- A service has hands-on time, developing time and finishing time. While colour develops the stylist is free, so short services can book into that gap. A salon can turn this off.
- `src/lib/availability.ts` works out which starts fit. It is plain arithmetic with no database, and both the browser and the server use it.
- `src/lib/booking.ts` makes, moves and cancels visits. The database itself refuses overlapping chair time (`chair_time_no_overlap` in `db/migrations`), so two people can't get the same slot.
- When a visit is cancelled, the gap is offered to the waitlist and held for a few minutes, then passed to the next person.
- Visits still open after their end time count as finished.

## Put it online

Set these where you host it (see `.env.example`):

| Name | What for |
| --- | --- |
| `DATABASE_URL` | A Postgres database that allows the `btree_gist` extension. Run `npm run db:migrate` against it before the first start and after each update |
| `ADMIN_EMAILS` | Emails that become admins when they sign in |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sends the sign-in codes. Nobody can sign in on a live site without these |

Then `npm run build` and `npm start`. Never set `DEMO_MODE` on a real site: it opens the sample accounts to anyone.

## Not built yet

- Online payments and deposits. Customers pay at the salon
- Reminder and waitlist messages. Waitlist offers show in My bookings. Message choices are saved but nothing is sent
- Google and Apple sign-in, chat between salons and customers, separate logins for each stylist
- Uploading a salon's own photos
- Terms, privacy policy and prices. `[YOUR PRICE]` on `/for-salons` is waiting for yours

Photos are free stock from [Pexels](https://www.pexels.com/license/). The salons, people and reviews in the sample data are made up.
