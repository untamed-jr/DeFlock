# CarPlay navigation entitlement request

CarPlay navigation apps need Apple's **CarPlay Navigation** entitlement before any CarPlay code can
be built or tested on a device. The Account Holder requests it once, at
<https://developer.apple.com/contact/carplay/>, signed in to the organization's developer account.
Approval can take several weeks, so the request goes in during the US launch and the CarPlay
screens follow in a later 0.x release.

Android Auto is separate: Google reviews navigation apps for the Android for Cars App Library when
the app is published to a Play testing track with Android Auto support.

## Values for the form

The form's exact fields may change. These are the answers it asks for, in the form's usual order.

| Field                | Answer                                                     |
| -------------------- | ---------------------------------------------------------- |
| Entitlement / type   | CarPlay **Navigation** (turn-by-turn)                      |
| App name             | Sightroute                                                 |
| Bundle ID            | `app.sightroute`                                           |
| App Store Connect ID | 6848989187                                                 |
| Platform             | iOS                                                        |
| Current status       | Public beta on TestFlight; App Store release planned       |
| Countries            | United States                                              |
| Company / developer  | The LLC's legal name, as on the Apple Developer membership |

## Description of the app

> Sightroute is a free turn-by-turn navigation app for drivers in the United States. It plans
> driving routes, gives spoken turn-by-turn directions, reroutes automatically when the driver
> leaves the route, and alerts the driver as they approach automated license plate readers,
> speed cameras and red-light cameras. Drivers can also choose a "Privacy route" that avoids
> license plate readers where a reasonable detour exists. The app has no accounts, ads or
> tracking, and is free.

## How the app would use CarPlay

> On CarPlay, Sightroute would provide the same turn-by-turn navigation as on the phone, using
> the CarPlay navigation templates:
>
> - A map of the route and the car's position (CPMapTemplate), with maneuver panels showing the
>   next turn, distance and street name, and the trip's arrival time and remaining distance.
> - Trip previews before starting, so the driver can pick the fastest route or the Privacy route
>   (CPTrip / route choices).
> - Destination search and recent destinations through the CarPlay search and list templates.
> - Spoken turn-by-turn guidance and short, glanceable camera alerts as navigation alerts
>   (CPNavigationAlert), using the same wording as the phone app.
>
> Nothing on the CarPlay screen requires typing beyond the system search template, and there is
> no video, browsing or other content that would distract the driver.

## After approval

1. Apple adds `com.apple.developer.carplay-maps` to the App ID.
2. Regenerate the provisioning profile with `npx eas-cli credentials -p ios` (Build Credentials →
   set up again), so builds carry the entitlement.
3. Build the CarPlay scene (see the CarPlay App Programming Guide, "Navigation apps").
