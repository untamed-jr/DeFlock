# Camera-aware navigation app: design

Status: **approved by owner** · 2026-12-18 · name **Sightroute**

> **Superseded in part (2026-12-18):** the routing and search provider is now **Geoapify**, not Stadia Maps, because Stadia's terms don't allow proxying. The app still speaks Valhalla and Pelias; the relay translates them for Geoapify and can still pass them through to a self-hosted Valhalla and Pelias. Mentions of Stadia below are the original decision. See `workers/relay/README.md` and `docs/architecture.md`.

## 1. Intent and why

A free iOS and Android navigation app for everyday US drivers. Its job:

1. Show automated license plate reader (ALPR) cameras, such as Flock Safety units, plus speed and red-light cameras, on a clean, modern map.
2. Warn the driver as they approach one.
3. On request, plan routes that go around them.

It should feel easier and calmer to use than Apple Maps, Google Maps or Waze.

The owner's motivation is public-interest: help people keep their movements private and avoid camera tickets, with "no strings attached". The app is free forever:

- no accounts, ads, analytics or tracking SDKs, and no data sold;
- anything saved stays on the phone;
- an optional donation link lives outside the app (website and GitHub) and says plainly that the app is otherwise free.

Store positioning is **privacy and awareness**, not evading police or enforcement. Flock ALPRs read plates and don't issue speeding tickets. Speed and red-light cameras do, which is why they are a second camera layer.

## 2. Goals

- **G1 Map.** Fast vector map (light and dark), search (places and addresses), current location and a camera layer. Cameras are grouped at low zoom; tapping one shows its type, direction and source.
- **G2 Alerts, computed on the phone.** Warnings by sound, voice and vibration when approaching a camera.
  - They work with or without an active route.
  - They work in the background while a drive or navigation session is active.
  - They respect the camera's facing direction where the data has it.
  - Alert distance and which camera types alert are user-configurable.
- **G3 Routing.** Car routing with alternatives.
  - An **Avoid cameras** switch, remembered between sessions, plans the route with the fewest cameras within a sensible detour limit.
  - Route preview compares the routes, for example: "Fastest: 24 min, 6 cameras" and "Camera-free: 29 min, 0 cameras".
- **G4 Turn-by-turn navigation.**
  - Voice guidance, a maneuver banner, ETA and remaining distance.
  - Detects when the driver leaves the route and reroutes, keeping the avoid setting.
  - The camera alert card overlays the guidance.
- **G5 Foldables are first-class.** iPhone Duo (all fold states and its vertical navigation controls) and Android foldables.
  - Layout adapts by window size class: compact, medium (single-pane), and expanded (map plus side panel).
  - In tabletop or half-open posture the map sits above the fold and guidance and controls sit below.
  - Nothing interactive sits under the hinge.
  - Works on regular phones too.
- **G6 Store-ready.** Passes App Store and Google Play review.
  - Accurate privacy labels and Data Safety form.
  - A privacy policy and support page hosted on GitHub Pages.
  - Store copy, screenshots, icon and feature graphic.
  - TestFlight and the Play closed track first.
- **G7 Open source, done properly.**
  - Public repo with a README (logo and badges), Apache-2.0 licence with a NOTICE crediting untamed-jr, and OSM/ODbL attribution.
  - CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, issue and PR templates.
  - CI covering lint, typecheck, tests and the format check.
  - Conventional Commits, a CHANGELOG and GitHub Releases.

## 3. Non-goals (for now)

- **Later releases:** CarPlay and Android Auto (target 0.3 or later; CarPlay needs Apple's navigation entitlement application).
- **Out of scope:**
  - live traffic (it would need crowd data we refuse to collect; ETAs use the routing engine's speed model);
  - transit;
  - fully offline routing;
  - countries outside the US;
  - in-app camera reporting (a "Report a missing camera" link opens the OpenStreetMap editor or DeFlock's submission page instead);
  - iPad layouts (the app is iPhone-only on iOS for now and runs on iPad in compatibility mode).

## 4. Anti-goals (failure even if it "works")

- Any analytics, ads, crash-reporting SDK that sends identifiers, or third-party tracking.
- Storing or logging user locations or searches on any server, including our own relay.
- Copy, screens or names that read as "evade police" or "beat the law", or that use the "Flock" or "DeFlock" marks in the app name or icon.
- Guilt-trip or dark-pattern donation prompts. No donate button inside the app for now, because Apple has rejected outside tip links under 3.1.1.
- A cluttered, Waze-style busy UI.
- Distracting the driver: alerts must be glanceable and audible; no reading required while moving.

## 5. Constraints

- **Platforms:** iOS (iPhone) and Android phones and foldables. iOS builds must compile with the **iOS 27.1 SDK / Xcode 27.1** for full iPhone Duo support. Android targets the API level Play currently requires.
- **Stack (owner-approved defaults):**
  - Expo (SDK 58 is current) with React Native (new architecture) and TypeScript in strict mode.
  - MapLibre React Native for the map.
  - OpenFreeMap vector tiles (free, no key).
  - Valhalla routing and geocoding through Stadia Maps, called only via our Cloudflare Worker relay.
- **Provider flexibility:** the relay must not lock us into Stadia. It speaks the Valhalla and Pelias API shapes, so the upstream can become self-hosted Valhalla, or Stadia's paid plan if their free plan rules us out (it is for non-commercial use).
- **Camera data:** OpenStreetMap only.
  - ALPR: `man_made=surveillance` with `surveillance:type=ALPR`.
  - Speed: `highway=speed_camera` and `enforcement=maxspeed` relations.
  - Red-light: `enforcement=traffic_signals`.
  - We don't scrape DeFlock's CDN, because there's no permission. ODbL means attribution in the app and on the site, and derived datasets published under ODbL.
- **Privacy:** only route origin and destination, waypoints and search text leave the device, through the relay.
  - The relay stores nothing, logs nothing (Workers logs and observability off) and strips client IPs and headers before going upstream.
  - Rate limiting uses Cloudflare's in-memory rate-limit binding only.
  - Settings, favorites and recent searches are kept on-device and can be cleared in Settings.
- **Permissions:** location "While Using" only (never "Always").
  - iOS: background location mode, active only during a drive or navigation session, with the system indicator.
  - Android: a foreground service with a persistent notification during sessions.
- **Licence and tooling:**
  - Apache-2.0 for code; ODbL for data.
  - Prettier and ESLint; Node 22.
  - npm workspaces monorepo.
- **Versioning (owner's rule):**
  - While unreleased: 0.1.0, 0.2.0 for feature milestones, and 0.1.1, 0.1.2 for fixes.
  - Final candidates are tagged `v1.0.0-rc.N`, then App Store and Play production get 1.0.0.
  - Store version strings stay plain numbers; build numbers auto-increment.
  - Driven by release-please with Conventional Commits, set so `feat` bumps the minor and `fix` bumps the patch while below 1.0.
- **Builds:**
  - Android on EAS cloud.
  - iOS on EAS cloud if it offers an Xcode 27.1 image. Otherwise `eas build --local` on GitHub Actions' free macOS runners (public repo) with the Xcode 27 image, or the owner's Mac.
  - Submission to TestFlight and the Play internal/closed track is triggered by the owner.
- **Paid generation:** Higgsfield may be used for marketing art. Quote first, and report the balance before and after.

## 6. Approaches considered

| Area                    | Options                                                                              | Chosen                                     | Why                                                                                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App framework           | Expo/React Native · Flutter · two native apps                                        | **Expo/RN + TS**                           | One codebase, cloud iOS builds without a Mac, strong MapLibre bindings, and native modules where needed (foldable posture). Native apps would double the work; Flutter's MapLibre and foldable story is weaker. |
| Routing                 | Hosted Valhalla (Stadia) behind our relay · self-hosted Valhalla · on-device routing | **Stadia behind relay, provider-agnostic** | Free to start. Supports excluding locations and polygons. The relay hides the key and keeps it no-log. Self-hosting is the escape hatch. On-device needs gigabytes of graph data per region.                    |
| Camera checks           | Server-side · on-device                                                              | **On-device**                              | Location never leaves the phone for alerts, works offline, and is simpler to make private.                                                                                                                      |
| Camera dataset delivery | Live Overpass queries from the app · nightly prebuilt dataset                        | **Nightly prebuilt dataset**               | Overpass isn't for app traffic. A nightly GitHub Action builds a compact, versioned dataset split by region and publishes it to GitHub Pages. The app downloads a region once and updates it in the background. |
| Donations               | In-app IAP tip jar · external link in app · website and README only                  | **Website and README only**                | Lowest review risk. An IAP tip jar can come later.                                                                                                                                                              |

## 7. The design as the user meets it

**First launch.** Three short onboarding cards:

1. "See the cameras on your drive."
2. "Route around them, or just get warned."
3. "Free forever. No account. Your trips stay on your phone."

Then the location permission explainer, then the system prompt. If the user declines, the app still works as a map and planner.

**Home (map).**

- Full-bleed map centered on the user, with camera markers color-coded by type.
- A floating search bar at the top.
- Bottom-right buttons for recenter, layers (camera types, light/dark) and **Drive** (alerts only, no route).
- Top-right: a small badge with the number of cameras within about 1 mile.

**Search.** Recent searches (on-device) and Home and Work shortcuts. Results come from the relay's autocomplete.

**Route preview.**

- 1–3 route cards: duration, distance and a camera-count chip.
- An **Avoid cameras** switch at the top, defaulting to the last choice.
- When avoiding, the card shows "Avoids 7 of 9 cameras · +5 min". Cameras still on a route are highlighted on the line.
- **Go** starts navigation.

**Navigation.**

- Big maneuver banner at the top: arrow, distance and street.
- Bottom bar: ETA, time left, distance left, and an end button.
- **Camera approaching** card: type icon, distance counting down, a chime and a voice line ("License plate camera ahead, 500 feet"), and haptics.
- Off-route detection triggers a reroute.
- Mute button.
- Keeps working in the background.

**Settings.**

- Alerts: sound, voice, vibration, alert distance, camera types.
- Units, map theme, keep screen awake.
- Clear recent searches and favorites.
- Camera data status ("Updated 2 days ago · 48,212 cameras · Refresh").
- About: open source, licences, OSM attribution, privacy policy link, "Free forever, no catch", and a link to the website, where the donate link lives.

**Foldables.**

- Unfolded: the map plus a side panel for search, route list and turn list.
- Half-folded (tabletop): the map in the top half and the guidance and turn list in the bottom half.
- iPhone Duo: adopts Apple's resizable-layout guidance; nothing important under the hinge or camera reserved regions; supports its vertical navigation controls where the SDK allows.

## 8. Architecture (high level)

```
apps/mobile          Expo app (TS): map, search, routing UI, nav engine, alert engine, settings, foldable layouts
modules/fold-posture Local Expo module: iOS hinge/posture (iOS 27.1 SDK; compile-guarded) + Android Jetpack WindowManager
packages/core        Pure TS, unit-tested: geo math, camera-near-route matching, direction checks, alert state machine,
                     route scoring/avoidance loop, dataset decode
workers/relay        Cloudflare Worker: /v1/route, /v1/search, /v1/autocomplete, /v1/reverse → upstream (Stadia/Valhalla);
                     no logs, header stripping, rate limit, CORS off, key in Worker secret
tools/camera-data    Overpass → normalize → validate → regional chunks (JSON + gzip) + manifest; nightly GitHub Action → Pages
site/                Static GitHub Pages site: landing, privacy policy, terms, support, donate, data/ (camera dataset)
store/               Store copy (App Store + Play), screenshots, feature graphic, review notes, privacy-label answers
docs/                Specs, architecture, release process, account setup guide for the owner
```

**Camera-avoidance loop (in `packages/core`, called by the app).**

1. Request the route with alternatives.
2. Score each route by the cameras within about 25 m of its line whose facing direction matches the travel direction (unknown direction counts as matching).
3. If avoiding: exclude the hit cameras (Valhalla `exclude_locations`, or small `exclude_polygons` where supported) and re-request, up to N rounds.
4. Keep the best route by fewest cameras, as long as its time is within the detour cap (default +35% or +15 min, user-adjustable).
5. Report how many cameras were avoided and how many remain.

## 9. Quality bar

- Unit tests for everything in `packages/core`, the relay and the data tool.
- CI runs format check, lint, typecheck and tests on every PR. A dependency audit blocks known high-severity vulnerabilities.
- Accessibility: Dynamic Type and font scaling, VoiceOver and TalkBack labels, 44 pt touch targets, WCAG AA contrast, and Reduce Motion respected.
- Pre-submission compliance pass against the App Store and Play rules (privacy manifest, permission strings, Data Safety).

## 10. Left to the builder

- Library picks within the stack: state management, storage, the TTS wrapper, and whether to adopt Ferrostar's navigation core versus a small in-house nav engine.
- Exact thresholds (alert distances, off-route tolerance, detour cap) with sensible defaults.
- The visual design system: one accent color, calm, high contrast, dark-first while driving.
- Dataset format details and region split.

## 10a. Builder's calls (settled after review; owner may override)

- **What leaves the device, stated honestly.** The promise is "nothing stored, nothing sold, no accounts". The app does still talk to servers, like any map app:
  - **Map tiles** come straight from OpenFreeMap. They see your IP and the map areas you load. Proxying tiles would blow past free relay limits. Disclosed in the privacy policy. Offline map packs come later.
  - **Camera dataset** is one nationwide file (a few MB, compressed) from GitHub Pages, so downloading it reveals nothing about your region. Delta updates come later.
  - **Search location bias** sends map-center coordinates rounded to about 1 km, through the relay. "Reverse geocode" is only used when you tap a point.
- **Relay abuse and cost control.** No device attestation, which conflicts with the no-tracking stance. Instead:
  - an app header token;
  - in-memory per-IP rate limits (nothing persisted);
  - autocomplete debounced at 300 ms, starting from 3 characters;
  - at most 3 avoidance rounds per route request.
- **Degraded mode.**
  - If the relay or quota fails, the map, camera layer and alerts keep working, because they're all on the device.
  - Routing shows a clear "Routing temporarily unavailable" state.
  - If only the avoidance rounds fail, the app offers the fastest route and labels its camera count.
  - When "fewest cameras" can't reach zero, the route card says so: "3 cameras can't be avoided on this trip".
- **Foldables.** Adaptive layouts by window size, and keeping clear of the hinge, are required for 0.1. Hinge-posture effects and Duo vertical controls are best-effort. If Expo can't reach the iOS 27.1 APIs yet, they won't block TestFlight.

## 11. Owner decisions (2026-12-18)

- **Name:** Sightroute. App IDs: iOS bundle ID `app.sightroute`, Android package `app.sightroute`. These are permanent after the first store upload. A bundle ID doesn't require owning the domain.
- **Developer accounts:** organization (owner's LLC) for both Apple and Google. That needs a D-U-N-S number, which can take weeks, so it's on the critical path for TestFlight. It also exempts Google Play from the 12-tester / 14-day rule.
- **Cost:** $0 to start. Accept Stadia Starter ($20/month) at launch if the free plan doesn't qualify.
- **Domain:** deferred until the owner has tested the app. Until then, the site, privacy policy and dataset live on GitHub Pages. Store listing URLs can be changed later. Keep the repo name for now (renaming mid-build risks breaking tooling); revisit at launch.
- **Devices:** the owner has an iPhone Duo and no Android device. Android is verified on emulators, plus volunteer testers later.
- **Avoid option** is named **Privacy route**: "a route with no plate-reader cameras". By default it avoids ALPR. A setting, "Also avoid speed & red-light cameras", is off by default; speed and red-light cameras always alert. (Builder's call; keeps review risk low while honoring the "no cameras" intent.)
- **Still open (not blocking):** donation platform; support email (placeholder until decided).
