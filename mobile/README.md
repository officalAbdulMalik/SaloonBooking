# SaloonBooking phone app

A Flutter app for iPhone and Android, in the same design as the website. It uses the same accounts, bookings and rules, because everything it does goes through the website's server.

| Side | Tabs | Who |
| --- | --- | --- |
| Customer | Home, Find, Looks, Bookings, You | Anyone. People can look around before they sign in |
| Salon | My day, Clients, Gaps, Hours | Stylists see their own chair. Owners can switch between chairs |

## Run it

1. Install [Flutter](https://docs.flutter.dev/get-started/install) 3.50 or newer, with Xcode for iPhone or Android Studio for Android.
2. Start the website from the folder above this one: `npm install`, then `npm run dev`.
3. Start a simulator or emulator, then:

```bash
cd mobile
flutter pub get
flutter run
```

On the sign-in screen, tap Maya, Ama or Leo to look around with sample data.

**On a real phone**, the app has to find your computer. Connect both to the same Wi-Fi, tap the server address at the bottom of the welcome screen, and type your computer's address, such as `http://192.168.1.20:3000`.

## Build it for people to use

The website has to be online first. Give the app its address, and the server line disappears from the welcome screen:

```bash
flutter build appbundle --dart-define=API_URL=https://example.com   # Google Play
flutter build ipa --dart-define=API_URL=https://example.com         # App Store, on a Mac
```

Release builds only talk to `https` addresses on Android. Before publishing, describe your own signing key in `android/key.properties` ([how](../docs/handbook.md#publish-the-app)) and add your Apple team in Xcode. The app's id is `com.saloonbooking.app`. Pick your final one before the first release, because it can't change afterwards.

## Check it

```bash
flutter analyze
flutter test
```

The server side is covered by `e2e/mobile.spec.ts` in the main project.

## How it fits together

- `lib/api.dart` holds the session and every call to the server. Reading a screen is `get`, doing something is `act`. After each change, open screens fetch themselves again.
- `lib/widgets/ribbon.dart` draws a day as one line. `lib/theme.dart` has the colours and text styles.
- `lib/screens/` has the screens. `work.dart`, `work_hours.dart` and `work_manage.dart` are the salon side.
- On the server, `src/lib/mobile.ts` answers each screen, and `src/app/api/mobile/act` runs the same actions the website uses, so a rule only lives in one place.
- Times are minutes after midnight on the salon's own clock. The server does the time zone work.
- Email and password go straight to Firebase. Google sign-in opens the website in a browser sheet and comes back with a code that only this app can use. The session is kept in the phone's secure storage.
- Deposits, full payments and tips open Stripe's own page. The app notices when the money arrives.

## Not in the app

- Push notifications, saved cards and sign in with Apple
- Listing a new salon, reports and the admin panel. Those are on the website
