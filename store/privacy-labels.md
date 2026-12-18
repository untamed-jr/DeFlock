# App Store privacy label (App Store Connect → App Privacy)

**Answer: "No, we do not collect data from this app"**, which shows "Data Not Collected" on the
App Store, provided the two conditions in the last section hold. The reasoning follows, so the
answer can be re-checked whenever the app changes.

Source: Apple's [App privacy details](https://developer.apple.com/app-store/app-privacy-details/)
page, read 2026-12-18. The data flows are described in `docs/privacy-data-flows.md`.

## Apple's definitions that decide this

- **Collect:** "'Collect' refers to transmitting data off the device in a way that allows you
  and/or your third-party partners to access it for a period longer than what is necessary to
  service the transmitted request in real time."
- **Not collected:** "Data that is processed only on device is not 'collected' and does not need
  to be disclosed."
- **Sent but not retained:** "if an authentication token or IP address is sent on a server call
  and not retained, or if data is sent to your servers then immediately discarded after servicing
  the request, you do not need to disclose this in your answers in App Store Connect."
- **Third-party partners** are "analytics tools, advertising networks, third-party SDKs, or other
  external vendors whose code you've added to your app." Sightroute adds no such code.
- **Precise vs coarse location:** precise is "the same or greater resolution as a latitude and
  longitude with three or more decimal places"; coarse is lower resolution than that.

## Every flow, and why none of it is "collected"

| Data                                                                     | Where it goes                                                                                                                       | Kept?                                                                                                                                                  | Collected under Apple's definition?                                                                                       |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Live location (GPS fixes)                                                | Nowhere. Alerts, off-route checks and navigation progress run on the phone. Background updates during a trip stay on the phone too. | On the phone only, in memory during a drive                                                                                                            | No: "processed only on device".                                                                                           |
| Route start, end and via points (precise coordinates)                    | App → our Cloudflare Worker relay → Stadia Maps (Valhalla routing)                                                                  | The relay keeps nothing: no logs, no storage, Workers observability off; the client IP and headers are stripped before the upstream call               | No: sent to service one request and discarded.                                                                            |
| Search text and map-center bias (bias rounded to 2 decimals, about 1 km) | App → relay → Stadia Maps (Pelias geocoding)                                                                                        | Same as above                                                                                                                                          | No, for the same reason.                                                                                                  |
| IP address and map area of loaded tiles                                  | App → OpenFreeMap tile servers directly                                                                                             | OpenFreeMap's privacy policy says access logs hold "No IP addresses and no URLs". Error logs may hold them briefly, and logs are deleted after 7 days. | No: we do not receive or retain it, and OpenFreeMap is not code in our app. It is disclosed in the privacy policy anyway. |
| IP address when downloading the camera dataset (at app start)            | App → GitHub Pages                                                                                                                  | One nationwide file, so the request reveals nothing about where the user is                                                                            | No: not retained by us; reveals no user data.                                                                             |
| Favorites, recent searches, settings                                     | Stay on the phone (AsyncStorage). Settings can clear them.                                                                          | On the phone only                                                                                                                                      | No: never transmitted.                                                                                                    |
| Crash reports, analytics, identifiers                                    | None. No crash SDK, no analytics, no advertising identifier                                                                         | n/a                                                                                                                                                    | No.                                                                                                                       |

So every question in the questionnaire ("Contact info", "Location", "Search history",
"Identifiers", "Usage data", "Diagnostics" and the rest) is answered **No**, and the app is not
used for tracking. The App Tracking Transparency prompt is not needed.

## Permissions and background use (for the questionnaire's context)

Declared in `app.config.ts` and checked with `expo prebuild`: iOS location "When In Use" only and
background modes exactly `location` and `audio`; no microphone, motion or "Always". Android:
fine and coarse location, a location foreground service, and notifications (so the trip
notification shows). Background location happens only during a trip the user starts and never
leaves the phone, so it does not change any answer on this page. See
`docs/privacy-data-flows.md` and `docs/background-location.md`.

## Conditions for "Data Not Collected" (check before each submission)

1. **The relay stays log-free.** `workers/relay/wrangler.toml` keeps `observability.enabled =
false` and `logpush = false`, the source has no `console.log`, and the relay forwards no
   client headers. If any of that changes, redo this page.
2. **Stadia does not retain request content beyond serving it.** Stadia's privacy policy says
   API customers are covered by its Data Processing Addendum, under which it acts as a processor,
   and that the website's server logs are kept "approximately 7-14 days". It does not say whether
   API request content (coordinates, search text) is logged. **The owner should ask Stadia**
   (`docs/owner-setup.md`, Stadia step) whether routing and geocoding request bodies or query
   strings are logged and for how long. The relay sends no IP address, device ID or account
   identifier upstream, so even if Stadia logged a request, it could not be linked to a person.

## Conservative fallback (if condition 2 can't be confirmed)

If Stadia keeps request content in logs, those requests arguably count as "collected", because
a vendor has access to them longer than real time. Then declare:

| Data type                       | Purpose           | Linked to the user? | Used for tracking? | Why                                    |
| ------------------------------- | ----------------- | ------------------- | ------------------ | -------------------------------------- |
| Location → **Precise Location** | App Functionality | **No**              | No                 | Route endpoints are exact coordinates. |
| Search History                  | App Functionality | **No**              | No                 | Typed search text.                     |

"Not linked" is accurate because no identifier, account, IP address or device ID travels with
the request: the relay builds a fresh request with only `content-type` (routes) and `accept` headers. The
label would then read "Data Not Linked to You: Location, Search History", which is still honest
and still short.

Update `site/privacy.html` (owned by the site task) if the answer changes.
