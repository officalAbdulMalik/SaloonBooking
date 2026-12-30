# SaloonBooking handbook

Setting it up, using it, going live, and what is left.

## What it is and where the project stands

SaloonBooking lets people book a salon visit by seeing each salon’s day as one line: green is open, and you take a piece of it. The website and phone app are built and tested on a development computer. Neither is online yet, because that needs accounts only you can open.

| Part | Who uses it | State |
| --- | --- | --- |
| Website | Customers looking for a salon | Built |
| Salon panel, at `/panel` | Salon owners and their stylists | Built |
| Admin panel, at `/admin` | You, running the platform | Built |
| Phone app, in `mobile/` | Customers, stylists and owners | Built. The Android package builds. The iPhone version has not been built or tried, because that needs a Mac |
| Firebase sign-in | Everyone | Connected |
| Card payments | Customers and salons | Built, waiting for your Stripe account |
| Booking emails | Everyone | Built, waiting for your Resend account |
| Hosting and web address | Everyone | Waiting for you to choose |
| App Store and Google Play | Everyone | Waiting for your developer accounts |

The shortest way to being open is: put the website online, connect email, invite one real salon, then publish the app.

## Set up the website on your computer

You need [Node.js](https://nodejs.org) 22 or newer and [Git](https://git-scm.com). There is no database to install.

1. Get the code and start it.

```bash
git clone https://github.com/officalAbdulMalik/saloonbooking.git
cd saloonbooking
npm install
npm run dev
```

2. Open http://localhost:3000. The first page takes a few seconds while sample salons are made.
3. On the sign-in page, tap a sample person to look around.

| Sample person | What they see |
| --- | --- |
| Maya | A customer with visits, messages and saved looks |
| Ama | The owner of Copper & Comb |
| Leo | A stylist there, who sees only their own chair |
| Rana | The platform admin |

You can also make your own account with an email and password, or with Google. Those are real Firebase accounts.

Everything you do is kept in the `.data` folder. `npm run db:reset` throws it away and brings the sample data back. No settings file is needed on your own computer.

## Set up the phone app

The app gets everything from the website, so start the website first and leave it running.

1. Install [Flutter](https://docs.flutter.dev/get-started/install) 3.50 or newer. Add Xcode for iPhone (Mac only) or Android Studio for Android.
2. Run `flutter doctor` and fix what it lists.
3. Start an iPhone simulator or an Android emulator.
4. Run the app.

```bash
cd saloonbooking/mobile
flutter pub get
flutter run
```

5. Tap **Get started**, scroll down, and tap Maya, Ama or Leo.

**On a real phone**, the app has to find your computer. Put both on the same Wi-Fi, tap the server address at the bottom of the welcome screen, and type your computer’s address, such as `http://192.168.1.20:3000`. This works with `flutter run`. An app built for release on Android only talks to `https` addresses.

| If you see | Do this |
| --- | --- |
| “We couldn’t reach SaloonBooking” | Check the website is running, then check the server address on the welcome screen |
| No sample people on the sign-in screen | The app is talking to a real site. Samples only show in development |
| CocoaPods errors on a Mac | Run `cd ios && pod install`, then `flutter run` again |

## How each person uses it

### Customers, on the website or in the app

1. Search for a service and a time of day, or start from a look they like.
2. Pick a salon, one or more services, and a start on the green line. No account is needed until this point.
3. Sign in and confirm. If the salon asks for a deposit, pay it or the whole price on Stripe’s page. The time is held for 35 minutes meanwhile.
4. Move or cancel the visit, message the salon, or send it a photo.
5. Afterwards, leave a review with a photo and a tip.

When no time fits, they join the waitlist. If a gap opens, it is offered to one person at a time.

### Stylists

They see their own chair only: the day, their clients, open gaps, hours and time off. They check people in, finish visits and keep notes on each client.

### Salon owners

Owners see every chair and run the salon.

| Task | Website | App |
| --- | --- | --- |
| List a new salon | Yes | No |
| Calendar, bookings at the desk, gaps and time off | Yes | Yes |
| Menu, prices and who does what | Yes | Yes |
| Team, hours, pay shares and stylist logins | Yes | Yes |
| Salon page and photos | Yes | Yes |
| Booking rules, deposits and Stripe | Yes | Yes |
| Reports and spreadsheet download | Yes | Opens the website |

### You, the admin

The admin panel is on the website only. New salons wait there for you to approve them. You also handle reported reviews, look after customers and categories, read messages from the help page, and set your plan prices and company details.

## Put the website online

You need a host for the site, a Postgres database and a web address. Choose a host that keeps the site running all the time, because reminders, refunds and waitlist offers go out once a minute.

1. **Database.** Create a Postgres database that allows the `btree_gist` extension. Supabase and Neon both do. Copy its connection address.
2. **Host.** Connect the GitHub repository. The build command is `npm run build` and the start command is `npm start`.
3. **Settings.** Add the ones below in the host’s settings page. Never put them in the code, because the repository is public.
4. **Tables.** Run `npm run db:migrate` with `DATABASE_URL` set. Do this before the first start and after every update.
5. **Sign-in.** In the [Firebase console](https://console.firebase.google.com), open Authentication, Settings, Authorized domains, and add your web address. Google sign-in will not work there until you do.
6. **First sign-in.** Sign in with an address from `ADMIN_EMAILS`, open Settings, and fill in your company name, address and plan prices. The terms and privacy pages say they are drafts until then. Have a lawyer read both.

| Setting | Needed? | What it is |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Your Postgres connection address |
| `SITE_URL` | Yes | The address people visit, such as `https://example.com` |
| `ADMIN_EMAILS` | Yes | Who becomes an admin on signing in, separated by commas |
| `RESEND_API_KEY`, `EMAIL_FROM` | For emails | From [Resend](https://resend.com), after you confirm your domain there |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | For card payments | From Stripe, see below |
| `CRON_SECRET` | Only on hosts that sleep | A long random password |
| `FIREBASE_PROJECT_ID` and the other `FIREBASE_` settings | No | Only to use a different Firebase project |
| `DEMO_MODE` | Never | It opens the sample accounts to anyone |

### If you choose Vercel

Vercel sleeps between visits, so set `CRON_SECRET` and have `/api/cron` called every minute with the header `Authorization: Bearer <your secret>`. Its free plan only runs such jobs [once a day](https://vercel.com/docs/cron-jobs/usage-and-pricing), so you would need the Pro plan.

### Card payments with Stripe

1. Open a Stripe account and switch on [Connect](https://docs.stripe.com/connect), which lets each salon be paid directly.
2. Copy the secret key into `STRIPE_SECRET_KEY`.
3. Add a webhook to `https://your-site/api/stripe` for `checkout.session.completed` and `checkout.session.expired`. Copy its signing secret into `STRIPE_WEBHOOK_SECRET`.
4. Try it with Stripe’s test keys before the live ones.

Check your country first. Pakistan is not on [Stripe’s list](https://stripe.com/global), so a company registered there can’t open this account. Without Stripe everything else works, and customers pay at the salon. Prices are in US dollars.

## Publish the app

The website has to be online first, because the app is built for one address. The app’s id is `com.saloonbooking.app`. Settle on your final id before the first release, because it can’t change afterwards.

### Google Play

1. Open a [Play Console account](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en). It costs US$25 once.
2. Make your signing key and keep a copy somewhere safe.

```bash
keytool -genkey -v -keystore ~/upload-keystore.jks -keyalg RSA \
        -storetype JKS -keysize 2048 -validity 10000 -alias upload
```

3. Create `mobile/android/key.properties` with these four lines. Git ignores this file, so it stays on your computer.

```
storePassword=your password
keyPassword=your password
keyAlias=upload
storeFile=/Users/you/upload-keystore.jks
```

4. Build the package, then upload `build/app/outputs/bundle/release/app-release.aab`.

```bash
cd mobile
flutter build appbundle --dart-define=API_URL=https://example.com
```

5. Give `https://your-site/privacy` as the privacy page and `https://your-site/delete-account` as the account deletion page. Google [asks for both](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) ways to delete an account, in the app and on the web, and both are built.

A personal account made after 13 November 2023 must first run a closed test with [at least 12 testers for 14 days](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en). Start that early. The app already targets Android 16, which Google [requires of new apps](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en).

### App Store

1. Join the [Apple Developer Program](https://developer.apple.com/programs/enroll/), which has a yearly fee.
2. On a Mac, open `mobile/ios/Runner.xcworkspace` in Xcode and choose your team under Signing.
3. Build, then upload the file from `build/ios/ipa` with Apple’s Transporter app.

```bash
cd mobile
flutter build ipa --dart-define=API_URL=https://example.com
```

**One thing to settle before you submit to Apple:** an app that offers Google sign-in must also offer a sign-in that [lets people hide their email address](https://developer.apple.com/app-store/review/guidelines/). Sign in with Apple does that, but it isn’t built, because it needs your Apple account. The quick way around is to leave the Google button out of the iPhone version.

### Later updates

Raise the version in `mobile/pubspec.yaml`, for example from `1.0.0+1` to `1.0.1+2`. The number after the plus has to go up every time.

## How the project is built

The app holds no rules of its own. It asks the website’s server, which runs the same code for both, so a price or a cancellation rule can’t differ between them.

```mermaid
flowchart TD
  web["Website<br>customers, salon panel, admin panel"] --> server
  app["Phone app, in Flutter<br>customers, stylists and owners"] --> server
  server["Server, in Next.js<br>booking rules, waitlist, money, chat and photos"]
  server --> db["Postgres<br>everything we keep"]
  server --> fb["Firebase<br>who someone is"]
  server --> stripe["Stripe<br>cards and payouts"]
  server --> resend["Resend<br>booking emails"]
```


### Where things live

| Folder | What’s in it |
| --- | --- |
| `src/app` | The website’s pages, both panels and the addresses the app calls |
| `src/actions` | Everything a person can do, such as book, cancel or save the menu |
| `src/lib` | The rules. `availability.ts` finds open times, `booking.ts` makes and moves visits, `payments.ts` handles money |
| `src/lib/mobile.ts` | What each app screen shows |
| `db/migrations` | The database tables, one file for each change |
| `mobile/lib/screens` | The app’s screens. The ones starting with `work` are the salon side |
| `mobile/lib/theme.dart` | The app’s colours and text styles |
| `tests`, `e2e`, `mobile/test` | The tests |

### The rules worth knowing

- **Two people can’t get the same time.** The database itself refuses visits that overlap in one chair.
- **Developing time is free time.** While colour develops, the stylist can take a short service. A salon can turn this off.
- **Money goes to the salon.** Payments and tips go to the salon’s own Stripe account. SaloonBooking takes no cut, and Stripe’s card fees come out of your own Stripe balance, so allow for them in your plan prices.
- **Cancelling in time returns everything.** After the salon’s cut-off, or on a no-show, the salon keeps the deposit only. Someone who paid the full price gets the rest back.
- **Cards never touch our server.** People type them on Stripe’s page.
- **Photos are resized and lose their hidden details**, such as where they were taken, before they are kept.
- **Deleting an account is immediate.** The salon keeps the date and price of past visits without the name.

## Tests and common problems

Run these after any change. All of them passed on 30 December 2026, except one browser test for Google sign-in, which was skipped because the test computer can’t reach Google.

| Command | Where | What it checks |
| --- | --- | --- |
| `npm run typecheck` and `npm run lint` | Main folder | Mistakes in the code |
| `npm test` | Main folder | Rules for booking, money, emails and deleting accounts |
| `npm run build && npm run test:e2e` | Main folder | The website in a real browser, and everything the app asks of it. Run `npx playwright install chromium` once first |
| `flutter analyze` and `flutter test` | `mobile/` | The app’s screens and sign-in |

The app’s screens were also clicked through in a browser against sample data. It has not been tried on a real phone, so test these there first: Google sign-in, adding to the calendar, choosing a photo, and coming back from Stripe.

| Problem | Fix |
| --- | --- |
| “DATABASE\_URL is not set” | A live site needs a real database. Add the setting |
| A page fails after an update | Run `npm run db:migrate` |
| The Google window closes with an error | Add your address to Firebase’s authorized domains |
| No booking emails arrive | Check `RESEND_API_KEY` and `EMAIL_FROM`, then look at Messages in the admin panel |
| Payments stay “waiting” | Check the Stripe webhook address and secret. The site also asks Stripe itself every minute |
| Port 3000 is busy | Run `npm run dev -- -p 3001`, and give the app that address |
| Google Play refuses the package | It was signed with the test key. Add `key.properties` and build again |

## What is not built yet

| Missing | Why | What it needs |
| --- | --- | --- |
| Sign in with Apple | Needs your Apple account | An Apple Developer membership, then a small change. Needed for the App Store if Google sign-in stays |
| Notifications that pop up on the phone | Needs keys from Apple and Firebase | Firebase Messaging and an Apple push key. Until then news comes by email and under the bell |
| Signing in with a text message code, as one design screen shows | Texts cost money for each message | A paid Firebase plan. The app uses email and password, or Google |
| Distance to a salon | Salons have an address but no map position | A maps service to look addresses up |
| Saved cards | People type their card on Stripe’s page each time | More work with Stripe |
| Charging salons for a plan | Prices are shown, but nobody is billed | A decision on prices, then Stripe Billing |
| Other currencies and languages | Everything is in US dollars and English | A decision on where you will open first |

The salons, people and reviews in the sample data are made up, and the photos are free stock from [Pexels](https://www.pexels.com/license/).
