# Privacy data flows

Status: v0.1 design, 2026-12-18. Source of truth for the privacy policy (`site/privacy.html`), the App Store privacy answers and the Google Play Data Safety form. If the code changes any flow below, update this file and the policy in the same pull request.

Sources: the design spec (`docs/superpowers/specs/2026-12-18-camera-aware-navigation-app-design.md`, sections 5 and 10a) and the v0.1 plan (Global Constraints and Tasks 6 to 11). Re-check this file against the merged code of `workers/relay` and `apps/mobile` before each release.

## Principles

- No accounts, no sign-in, no user IDs, no device IDs, no advertising IDs.
- No analytics, ads, crash-reporting SDKs, remote config or third-party tracking code, in the app or on the website.
- Camera alerts are computed on the phone. Your location is never sent anywhere to produce an alert.
- Anything you save (settings, Home, Work, recent searches) is stored on the phone only and can be cleared in Settings.
- Our own server, the relay, stores nothing and logs nothing.
- We never sell or share personal information for advertising.

We still talk to servers, like any map app. The table below lists every network request the app makes.

## Network flows

| #   | What leaves the phone                                                                                                                                                                  | When                                                          | Goes to                                                             | What the recipient sees                                                                                                                                                                                                          | Stored by us |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 1   | Route start, destination and any waypoints (coordinates). The start is normally your current location. A Privacy route also sends the positions of the public cameras to steer around. | When you preview a route, start navigation or are rerouted    | Our relay (Cloudflare Worker), then Stadia Maps (routing processor) | Relay: your IP address, used only as a SHA-256 hash in memory for rate limiting. Stadia: the coordinates (full precision, they are the trip), plus our API key. Requests reach Stadia from Cloudflare, not from your IP address. | No           |
| 2   | Search text you type, plus the map centre rounded to 0.01° (about 1 km) to rank nearby results                                                                                         | While you search (autocomplete after 3 characters, debounced) | Our relay, then Stadia Maps (geocoding processor)                   | Relay: your IP address, as an in-memory hash only. Stadia: the text, the rounded map centre and a US country filter.                                                                                                             | No           |
| 3   | The coordinates of a point you tap on the map                                                                                                                                          | Only when you tap a point to see its address                  | Our relay, then Stadia Maps (reverse geocoding)                     | Relay: your IP address, as an in-memory hash only. Stadia: the coordinates, rounded to 0.0001° (about 11 m).                                                                                                                     | No           |
| 4   | Requests for map tiles, fonts and icons for the area on screen                                                                                                                         | Whenever the map is shown                                     | OpenFreeMap (`tiles.openfreemap.org`), directly                     | Your IP address and which map tiles you load, which reveals the areas you look at. While the map follows you during a drive, that includes roughly where you are. Standard request headers such as the user agent.               | No           |
| 5   | A request for the nationwide camera dataset and its manifest. The file is the same for everyone and covers the whole US, so it reveals nothing about where you are.                    | On first launch and on periodic background refreshes          | GitHub Pages (`untamed-jr.github.io`), directly                     | Your IP address and standard request headers.                                                                                                                                                                                    | No           |
| 6   | Nothing, unless you choose to open a link (website, privacy policy, OpenStreetMap editor to report a missing camera, donation page)                                                    | When you tap the link                                         | Your browser, then that site                                        | Whatever that site normally collects, under its own policy.                                                                                                                                                                      | No           |

### The relay

- Runs on Cloudflare Workers as the Worker `sightroute-relay` (`sightroute-relay.<account>.workers.dev`; `TODO(owner)`: the final URL depends on the Cloudflare account subdomain or a custom domain).
- Stadia Maps still receives the route points and search text, but not who sent them: it sees a Cloudflare address.
- Requires the header `X-Sightroute-Client`. This is one shared token built into every copy of the app. It identifies the app, not you.
- Builds a fresh upstream request with only an allow-list of body and query fields, the headers `accept` (and `content-type` on routes) and our own `api_key`. Your IP address, user agent, language, cookies, the app token and all other client headers are dropped before the request goes to Stadia Maps. Waypoint labels such as names and streets are dropped too.
- Rounds the search bias to 2 decimal places and reverse-geocode points to 4 decimal places (about 11 m). Route points keep full precision. Limits search text to 200 characters and route bodies to 32 KB.
- Rate-limits with the Workers Rate Limiting binding (60 requests per minute per client). The key is a SHA-256 hash of the IP address, held in memory at the Cloudflare location for the 60-second window and never written anywhere. A hash is pseudonymous, not anonymous.
- Has Workers logs, observability and Logpush turned off, and contains no logging statements.
- Responds with `cache-control: no-store`.
- Cloudflare operates the network the relay runs on and processes connection data (such as IP addresses) to deliver and protect traffic, under its own privacy policy. We do not enable any Cloudflare feature that records request contents for us.

### Processors and third parties

| Party       | Role                                                    | Data                                                      | Policy                                                                                |
| ----------- | ------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Stadia Maps | Processor for routing, search and reverse geocoding     | Flows 1 to 3, without your IP address                     | https://stadiamaps.com/privacy-policy/                                                |
| Cloudflare  | Hosts the relay                                         | Your IP address and the request in transit                | https://www.cloudflare.com/privacypolicy/                                             |
| OpenFreeMap | Map tile host                                           | Flow 4: IP address and tile requests                      | https://openfreemap.org/privacy/                                                      |
| GitHub      | Hosts the camera dataset and the website (GitHub Pages) | Flow 5 and website visits: IP address and request headers | https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement |

We do not control how long these providers keep their own operational logs. The privacy policy links to each one rather than making promises on their behalf.

## Stays on the phone

| Data                                                  | Where                                      | How to remove                                                          |
| ----------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------- |
| Precise location (GPS)                                | Memory, while the app is in use            | Not stored. Location permission is "While Using" only, never "Always". |
| Camera alerts, distance checks, route matching        | Computed in memory                         | Not stored                                                             |
| Settings (units, theme, alert options, Privacy route) | AsyncStorage, key `sightroute.settings.v1` | Settings, then reset, or uninstall                                     |
| Home, Work and up to 20 recent searches               | AsyncStorage                               | Settings, then "Clear recent searches & favorites", or uninstall       |
| Camera dataset (public OpenStreetMap data)            | App files                                  | Uninstall                                                              |
| Voice prompts                                         | Generated by the phone's text-to-speech    | Not stored                                                             |

- Background location runs only during an active drive or navigation session that you start. iOS shows the location indicator; Android shows a persistent notification.
- Alerts are local notifications created on the phone. The app does not register for push notifications.

## Outside the app

- **App stores.** Apple and Google may give us aggregated install statistics, and crash reports from people who chose to share them with developers in their device settings. These come under Apple's and Google's own policies. We add no SDK for this.
- **Website.** `untamed-jr.github.io/DeFlock/` is static HTML with no cookies, scripts, analytics, external fonts or third-party requests. GitHub, as host, receives visitors' IP addresses.
- **Email.** If you email support, we receive your address and message, and use them only to reply.
- **Donations.** Optional and handled entirely by a third-party platform (not chosen yet). We never see card details.

## What this means for the store forms

- **App Store privacy label:** "Data Not Collected". Route endpoints, search text and tapped points are sent to a service provider only to fulfil the request the user made. They are not stored, not linked to the user and not used for tracking.
- **Google Play Data Safety:** location (approximate and precise) and search text are "processed ephemerally", not "shared" and not "collected" in the stored sense. Data is encrypted in transit (HTTPS). No data deletion request flow is needed because nothing is retained, but describe the on-device clear option.
- Verify the wording against Apple's and Google's current definitions before each submission (see `store/privacy-labels.md` and `store/data-safety.md`).

## Open items

- `TODO(owner)`: support email (placeholder `support@sightroute.app`), donation platform, legal entity name and address.
- Re-verify flows 1 to 3 against the merged `workers/relay` code, and flows 4 and 5 against `apps/mobile`, before the 0.1.0 release.
