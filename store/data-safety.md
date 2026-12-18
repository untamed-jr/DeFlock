# Google Play Data safety form (Play Console → Policy → App content → Data safety)

Google's form works differently from Apple's label. Data that leaves the device must be **entered
in the form even when it is only processed ephemerally**. Data that is processed ephemerally is
then **not shown** in the store listing's Data safety section. The answers below enter the two
data types the relay passes on, mark them ephemeral, and should produce a listing that shows no
data collected and no data shared. The data flows are described in `docs/privacy-data-flows.md`.

Source: Google's [Data safety help page](https://support.google.com/googleplay/android-developer/answer/10787469),
read 2026-12-18.

## Google's definitions that decide this

- **Collect:** "'Collect' means transmitting data from your app off a user's device."
- **Ephemeral processing:** "accessing and using it while the data is only stored in memory and
  retained for no longer than necessary to service the specific request in real-time." Google
  says such data "needs to be included in your form response" but "will not be disclosed in your
  app's Data safety section on Google Play". Data used for advertising or profiling never counts
  as ephemeral.
- **Sharing:** "'Sharing' refers to transferring user data collected from your app to a third
  party." It excludes transfers to a **service provider**, an entity "that processes it on behalf
  of the developer" under the developer's instructions.
- **Not in scope:** data "only processed locally on the user's device and not sent off device",
  and end-to-end encrypted data.
- **Location:** approximate means "an area greater than or equal to 3 square kilometers"; precise
  means "an area less than 3 square kilometers". Rounding to 0.01° (about 1.1 km × 0.9 km in the
  US) is still **precise** under Google's definition, even though Apple would call it coarse.

## Answers

### Data collection and security

| Question                                                              | Answer                                                                        | Reasoning                                                                                                                                    |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Does your app collect or share any of the required user data types?   | **Yes**                                                                       | Route endpoints and search text leave the device through the relay. They are processed ephemerally, but Google still wants them in the form. |
| Is all of the user data collected by your app encrypted in transit?   | **Yes**                                                                       | The app talks to the relay, OpenFreeMap and GitHub Pages over HTTPS only; the relay calls Stadia over HTTPS.                                 |
| Which account creation methods does your app support?                 | **My app does not allow users to create an account**                          | No accounts.                                                                                                                                 |
| Do you provide a way for users to request that their data is deleted? | **No** (or the "data is not retained" explanation if Play Console offers one) | Nothing is retained off the device. On-device data can be cleared in Settings → Clear recent searches & favorites.                           |

### Data types

Mark these two types as collected. Leave every other type unchecked.

**Location → Precise location**

| Question                            | Answer                                                                                                    |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Collected / shared                  | Collected: Yes. Shared: **No** (the relay and Stadia are service providers working on our instructions).  |
| Is this data processed ephemerally? | **Yes**                                                                                                   |
| Is collection required or optional? | **Optional**: only sent when the user asks for a route. The map, camera layer and alerts work without it. |
| Why is it collected?                | **App functionality**                                                                                     |

**App activity → In-app search history** ("Information about what a user has searched for in
your app")

| Question                            | Answer                                                        |
| ----------------------------------- | ------------------------------------------------------------- |
| Collected / shared                  | Collected: Yes. Shared: **No** (service providers, as above). |
| Is this data processed ephemerally? | **Yes**                                                       |
| Is collection required or optional? | **Optional**: search is a feature the user chooses to use.    |
| Why is it collected?                | **App functionality**                                         |

### Not collected (why each other type is unchecked)

- **Live GPS location used for alerts and guidance:** processed only on the device, so it is out
  of scope. This includes location updates the app receives in the background during a trip
  (iOS `location` mode, Android location foreground service): they are never sent anywhere.
- **Favorites, recent searches, settings:** stored only on the device.
- **Device or other IDs, app info and performance (crash logs, diagnostics), app interactions,
  personal info, financial info, messages, photos, contacts, calendar, health, files, audio:**
  the app has no crash reporter, analytics or advertising ID, and never reads these.
- **Permissions are not data collection.** The manifest declares fine and coarse location, the
  location foreground service and `POST_NOTIFICATIONS` (asked once, at trip start on Android 13+,
  so the trip notification is visible). Background location, microphone, overlay and storage
  permissions are blocked in `app.config.ts`.
- **IP address seen by OpenFreeMap and GitHub Pages:** these are ordinary web requests for
  public files (map tiles and the nationwide camera dataset). We receive nothing, and OpenFreeMap
  says its access logs hold "No IP addresses and no URLs". The privacy policy discloses both.

## Condition to keep these answers true

"Processed ephemerally" holds while the relay keeps no logs and Stadia does not retain request
content. Stadia's privacy policy says it processes API data as a processor under its Data
Processing Addendum, which fits Google's service provider exemption for **sharing**. It does not
say how long API request logs are kept. If the owner learns that Stadia keeps request content
(`docs/owner-setup.md`, Stadia step), answer **No** to "processed ephemerally" for both types.
They would then appear in the listing as collected, optional, for app functionality, and not
shared.
