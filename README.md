# SaloonBooking

Book a salon visit by seeing each salon's day as one line. Green is open, and you take a piece of it.

One web app holds four parts, and a Flutter app for iPhone and Android sits beside it in [`mobile/`](mobile/README.md). The [handbook](docs/handbook.md) covers setup, daily use, going live and publishing the app, step by step.

| Part | Where | Who |
| --- | --- | --- |
| Website | `/`, `/looks`, `/for-salons`, `/about`, `/help`, `/list-your-salon` | Everyone |
| Booking | `/find`, `/salons/...`, `/bookings`, `/messages`, `/you` | Customers. On a phone it has a tab bar and can be added to the home screen |
| Salon panel | `/panel` | Salon owners. Stylists they invite see their own chair only |
| Admin panel | `/admin` | People who run SaloonBooking |
| Phone app | `mobile/` | Customers, stylists and salon owners. Talks to this app at `/api/mobile` |

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer. There is no database to install.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The first page takes a few seconds while sample salons are created in `.data/`. On the sign-in page, tap one of the sample people:

- **Maya**, a customer
- **Ama**, who owns Copper & Comb
- **Leo**, a stylist there with their own login
- **Rana**, the platform admin

You can also create your own account with an email and password, or use Google. Both go through Firebase. `npm run db:reset` brings the sample data back.

## Check it

```bash
npm run typecheck
npm run lint
npm test                # rules for booking, deposits, emails and chat, against an in-memory Postgres
npm run build && npm run test:e2e   # real browser, needs `npx playwright install chromium` once
```

## How booking works

- A service has hands-on time, developing time and finishing time. While colour develops the stylist is free, so short services can book into that gap. A salon can turn this off.
- `src/lib/availability.ts` works out which starts fit. It is plain arithmetic with no database, and both the browser and the server use it.
- `src/lib/booking.ts` makes, moves and cancels visits. The database itself refuses overlapping chair time (`chair_time_no_overlap` in `db/migrations`), so two people can't get the same slot.
- When a visit is cancelled, the gap is offered to the waitlist and held for a few minutes, then passed to the next person.
- Firebase Authentication checks who someone is. The server verifies its signed answer, then starts its own session (`src/lib/firebase.ts`). Only confirmed email addresses get in. Everything else stays in Postgres.
- Emails are written to the `outbox` table in the same step as the change they describe, then sent, and tried again if sending fails. The admin panel lists them under Messages.
- With a deposit, the time is held for 35 minutes while the customer pays on Stripe's page. The money goes to the salon's Stripe account. It is sent back if the customer cancels inside the salon's free window, if the salon cancels, or if it arrives after the hold ran out. Customers can pay the whole price instead; after a late cancellation or a no-show the salon keeps the deposit only.
- A finished visit can be tipped once, by card. Tips go to the salon, marked for the stylist.
- People delete their own account at `/delete-account` or in the app (`src/lib/erase.ts`). Salons keep the visit without the name.
- Uploaded photos are resized and kept in the database.
- Visits still open after their end time count as finished.

## Put it online

Set these where you host it (see `.env.example`):

| Name | What for |
| --- | --- |
| `DATABASE_URL` | A Postgres database that allows the `btree_gist` extension. Run `npm run db:migrate` against it before the first start and after each update |
| `ADMIN_EMAILS` | Emails that become admins when they sign in |
| `SITE_URL` | The address people visit, such as `https://example.com`. Every link in an email uses it |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sends booking emails through [Resend](https://resend.com). Firebase sends the sign-in ones itself |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Deposits, through [Stripe Connect](https://docs.stripe.com/connect). Point a webhook for the `checkout.session` events at `/api/stripe`. Without these, customers pay at the salon |
| `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_APP_ID` | Only to use a different [Firebase](https://console.firebase.google.com) project from the one in `src/lib/env.ts` |
| `CRON_SECRET` | Only for hosts that sleep between requests, such as Vercel. Call `/api/cron` every minute with `Authorization: Bearer <secret>`. Elsewhere reminders and retries run by themselves |

Then `npm run build` and `npm start`. Never set `DEMO_MODE` on a real site: it opens the sample accounts to anyone.

In the Firebase console, add your site's address under Authentication, Settings, Authorized domains. Google sign-in won't work on it until you do.

Sign in as an admin and open Settings to add your plan prices, company name and address. The terms and privacy pages say they are drafts until the company details are there. Have a lawyer read both before you open.

Stripe Connect needs a company in a [country Stripe supports](https://stripe.com/global). Prices and deposits are in US dollars.

## Not built

- Text messages
- Sign in with Apple. Apple asks for it, or something like it, in an app that offers Google sign-in
- Billing salons for a plan
- App Store and Google Play listings. The phone app is ready to build, but publishing needs your own Apple and Google developer accounts
- Push notifications in the phone app. News arrives by email and under the bell

Photos are free stock from [Pexels](https://www.pexels.com/license/). The salons, people and reviews in the sample data are made up.
