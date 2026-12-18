# Sightroute v0.1 Implementation Plan

> **Note (2026-12-18, after the build):** this plan is the record of how the work was split up. The code is the source of truth for interfaces, signatures, settings and behavior. The Interfaces blocks below were the contract while building and are out of date in places (for example, camera types now have separate map and alert settings, and the dataset format gained an operator table). Read the code, and `docs/architecture.md`, for what exists now.

> **Note (2026-12-18, later):** the relay's upstream moved from Stadia Maps to Geoapify (Stadia's terms don't allow proxying). Mentions of Stadia below are historical; see `workers/relay/README.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Sightroute 0.1.0, a free iOS/Android navigation app. It shows plate-reader (ALPR), speed and red-light cameras, alerts on the device when you approach them, and plans "Privacy routes" that avoid ALPRs. The repo, site, store kit and releases are open source.

**Architecture:**

- npm-workspaces monorepo.
- Pure-TypeScript `packages/core` holds all geo, alert, routing and parsing logic, unit-tested with Vitest.
- The Expo app (`apps/mobile`) is a thin UI over core.
- A Cloudflare Worker (`workers/relay`) proxies routing and geocoding to Valhalla/Pelias (Stadia) with no logs.
- A Node CLI (`tools/camera-data`) builds the nationwide camera dataset from OpenStreetMap nightly and publishes it with the static site (`site/`) on GitHub Pages.

**Tech Stack:**

- Node 22, npm 10 workspaces, TypeScript (strict), Prettier 3, ESLint (flat config), Vitest.
- App: Expo SDK 58 (React Native 0.89, React 19.3), expo-router, @maplibre/maplibre-react-native 11, zustand 5, expo-location / expo-task-manager / expo-speech / expo-haptics / expo-audio / expo-file-system / expo-keep-awake.
- Relay: Wrangler 4. Releases: release-please. Builds: EAS.

**Spec:** `docs/superpowers/specs/2026-12-18-camera-aware-navigation-app-design.md` (read it before any task).

## Global Constraints

- **Name and IDs:**
  - App name "Sightroute"; iOS bundle ID and Android package `app.sightroute`; URL scheme `sightroute`.
  - Never use "Flock" or "DeFlock" in the app name, icon, store title or UI branding. Descriptive mentions ("works with cameras such as Flock Safety ALPRs") are allowed only in docs and README.
- **Copy:**
  - Copy is privacy and awareness; never "evade", "beat", "avoid police" or "avoid tickets".
  - The avoid option is called **Privacy route**.
- **No tracking anywhere:**
  - no analytics, ads, crash SDKs or remote config;
  - no server-side storage or logs of user data;
  - user data (settings, favorites, recents) lives on the device only, and Settings can clear it.
- **Network traffic:**
  - Location permission is "When In Use" only; never request "Always".
  - Only route endpoints and search text, plus map-center bias rounded to 0.01°, go through the relay.
  - Tiles come from OpenFreeMap: `https://tiles.openfreemap.org/styles/liberty` (light) and `https://tiles.openfreemap.org/styles/dark` (dark).
  - Camera data comes from `https://untamed-jr.github.io/sightroute/data/cameras.v1.json` (plus `manifest.json`).
- **Data rules:**
  - US only.
  - OSM attribution "© OpenStreetMap contributors" must be visible on the map and on the About screen.
  - The dataset is published under ODbL.
- **Avoidance limits:**
  - Privacy route avoids `alpr` by default; the setting `avoidEnforcementCameras` (default false) adds `speed` and `red_light`.
  - Defaults: detour cap of +35% duration **or** +900 s, whichever is larger; at most 3 avoidance rounds; route-to-camera buffer of 25 m.
- **Alert defaults:**
  - Alert distance 500 m on roads below 45 mph, 800 m otherwise. Repeat once at 150 m.
  - Re-arm a camera after the user is 100 m past it.
  - Off-route threshold is 40 m plus GPS accuracy, held for 2 consecutive fixes.
- **Versions:**
  - Root `package.json` version starts at `0.0.0`; release-please cuts `0.1.0`.
  - `feat` bumps the minor and `fix` bumps the patch while below 1.0.
  - App `version` comes from the root package; build numbers come from EAS remote versioning.
- **Repo rules:**
  - Conventional Commits.
  - Prettier formatting (`printWidth 100`, `singleQuote true`, `trailingComma all`).
  - `npm run check` (format:check, lint, typecheck, test) must pass before each commit.

## Review Focus

1. **Dense camera areas.** The avoidance loop must stop after 3 rounds and still return the best route, with `unavoidableCount` above 0 instead of throwing (planner test `stops after maxRounds and reports unavoidable`).
2. **GPS jitter at low speed or while stopped.** Off-route detection and alerts must not fire on a single noisy fix (progress test `requires 2 consecutive off-route fixes`; alert test `ignores fixes with accuracy > 100 m`).
3. **No network, or the relay down.** The map, camera layer and alerts keep working from the bundled or cached dataset. Routing shows "Routing temporarily unavailable" (relay client test `maps network failure to RelayUnavailableError`; app falls back to the bundled dataset).
4. **Two cameras at one intersection, or a camera on a parallel road.** Each camera alerts once per pass. A camera whose facing direction is perpendicular to travel doesn't alert (alert-engine test `dedupes per camera and skips perpendicular`).
5. **Antimeridian, malformed or partial OSM elements, and duplicate nodes.** The data tool skips them with a count in the build report and never crashes (data-tool test `skips malformed elements and dedupes by id`).

---

## File Structure

```
package.json, package-lock.json, .nvmrc, .editorconfig, .prettierrc.json, .prettierignore,
eslint.config.mjs, tsconfig.base.json, LICENSE (Apache-2.0), NOTICE (credit + ODbL/OSM), README.md, CHANGELOG.md,
CONTRIBUTING.md, SECURITY.md, CODE_OF_CONDUCT.md, release-please-config.json, .release-please-manifest.json
.github/workflows/{ci,pages,camera-data,release-please,relay-deploy,eas-build}.yml,
.github/ISSUE_TEMPLATE/*, .github/pull_request_template.md, .github/dependabot.yml
packages/core/src/{types,geo,polyline,spatial,direction,match,planner,progress,alerts,valhalla,pelias,dataset,format,index}.ts + tests/*.test.ts
tools/camera-data/src/{overpass,normalize,build,cli}.ts + tests/
workers/relay/src/{index,upstream,ratelimit,sanitize}.ts + tests/, wrangler.toml
apps/mobile/ (Expo app; layout in Tasks 6–12)
apps/mobile/modules/fold-posture/ (local Expo module; autolinked from the app's modules/ dir)
site/ (static: index.html, privacy.html, terms.html, support.html, assets/, data/ generated)
store/ (copy, review notes, privacy answers, screenshot specs), brand/ (logo SVGs, icon sources)
docs/{architecture,owner-setup,release,privacy-data-flows}.md
```

---

### Task 1: Monorepo foundation (lead does this; everything else depends on it)

**Files:** every root file listed above except README, CHANGELOG and the workflows other than `ci.yml`. Plus `packages/core/{package.json,tsconfig.json,vitest.config.ts,src/index.ts}` and `apps/mobile` created with `create-expo-app` (tabs-free blank TS template plus expo-router), with **all** app dependencies installed up front so later tasks never touch `package.json`.

- [ ] Create the workspace root: `"workspaces": ["apps/*","packages/*","workers/*","tools/*","modules/*"]`. Scripts: `format`, `format:check`, `lint`, `typecheck`, `test`, `check`.
- [ ] Scaffold the Expo app. Set `app.config.ts` per the Global Constraints:
  - name, slug `sightroute`, bundle ID and package;
  - `ios.supportsTablet: false`;
  - `ios.infoPlist`: `NSLocationWhenInUseUsageDescription`, `UIBackgroundModes: ["location","audio"]`;
  - Android permissions: `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS`;
  - `extra.relayUrl` from `EXPO_PUBLIC_RELAY_URL`, `extra.dataUrl`;
  - plugins: expo-router, expo-location, @maplibre/maplibre-react-native, expo-build-properties.
- [ ] Install every app dependency named in the Tech Stack, plus `@gorhom/bottom-sheet`, `react-native-reanimated`, `react-native-gesture-handler`, `react-native-safe-area-context` and `react-native-svg`.
- [ ] Add `ci.yml` (Node 22: `npm ci`, `npm run check`) and `eas.json` (profiles: development, preview, production; `appVersionSource: remote`; `autoIncrement` on production).
- [ ] Verify with `npm run check` (green) and `npx expo config --type public` in `apps/mobile` (prints `app.sightroute`). Then commit.

### Task 2: Core types, geo and polyline

**Files:** `packages/core/src/{types,geo,polyline,format}.ts`, `tests/{geo,polyline,format}.test.ts`

**Produces (exact):**

```ts
export type LatLng = { lat: number; lon: number };
export type CameraType = 'alpr' | 'speed' | 'red_light';
export interface Camera { id: string; lat: number; lon: number; type: CameraType; directions?: number[]; operator?: string; brand?: string }
export type Units = 'imperial' | 'metric';
export type ManeuverType = 'depart'|'arrive'|'straight'|'slight_left'|'left'|'sharp_left'|'slight_right'|'right'|'sharp_right'|'uturn'|'merge'|'ramp'|'exit'|'roundabout'|'fork'|'other';
export interface Maneuver { type: ManeuverType; instruction: string; verbalPre?: string; verbalPost?: string; streetNames: string[]; beginShapeIndex: number; endShapeIndex: number; lengthMeters: number; timeSeconds: number }
export interface Route { id: string; shape: LatLng[]; distanceMeters: number; durationSeconds: number; maneuvers: Maneuver[]; summary: string }
export interface RouteRequest { origin: LatLng; destination: LatLng; via?: LatLng[]; excludeLocations?: LatLng[]; alternates?: number; units?: Units }
export interface RouteProvider { route(req: RouteRequest, signal?: AbortSignal): Promise<Route[]> }
export interface Place { id: string; name: string; label: string; lat: number; lon: number; category?: string }
// geo.ts
haversineMeters(a: LatLng, b: LatLng): number
bearingDegrees(a: LatLng, b: LatLng): number            // 0..360, 0 = north
angleDiffDegrees(a: number, b: number): number           // 0..180
projectToSegment(p: LatLng, a: LatLng, b: LatLng): { distanceMeters: number; t: number; point: LatLng }
cumulativeDistances(shape: LatLng[]): number[]
// polyline.ts
decodePolyline(encoded: string, precision?: number /*default 6*/): LatLng[]
encodePolyline(points: LatLng[], precision?: number): string
// format.ts
formatDistance(meters: number, units: Units): string      // "0.3 mi", "500 ft", "1.2 km", "300 m"
formatDuration(seconds: number): string                   // "1 h 5 min", "12 min", "<1 min"
spokenDistance(meters: number, units: Units): string      // "500 feet", "a quarter mile", "300 meters"
```

Tests:

- `haversineMeters({lat:0,lon:0},{lat:0,lon:1})` ≈ 111195 ±1.
- bearing from (0,0) to (1,0) = 0; to (0,1) = 90.
- `angleDiffDegrees(350,10) = 20`.
- `projectToSegment` midpoint gives t = 0.5.
- Polyline round-trips at precision 6 to 1e-6; decodes Valhalla's sample `"_p~iF~ps|U_ulLnnqC_mqNvxq`@"` at precision 5 to Google's documented points.
- Format cases: imperial below 0.1 mi gives feet rounded to 50; metric below 1 km gives meters rounded to 10.

### Task 3: Spatial index, direction and route matching

**Files:** `packages/core/src/{spatial,direction,match}.ts`, `tests/{spatial,direction,match}.test.ts`

**Produces:**

```ts
class CameraIndex { constructor(cameras: Camera[], cellDegrees?: number /*0.01*/); near(p: LatLng, radiusMeters: number): Camera[]; within(bbox: {minLat:number;minLon:number;maxLat:number;maxLon:number}): Camera[]; get size(): number }
isRelevantToTravel(camera: Camera, travelBearing: number, toleranceDeg?: number /*60*/): boolean
  // true if no directions; else any direction within tol of travelBearing OR travelBearing+180
interface RouteCameraHit { camera: Camera; shapeIndex: number; distanceAlongMeters: number }
camerasOnRoute(shape: LatLng[], index: CameraIndex, opts?: { bufferMeters?: number /*25*/; types?: CameraType[] }): RouteCameraHit[]  // sorted by distanceAlong, deduped by camera id
```

Tests:

- `near` excludes points just outside the radius and works across cell borders.
- A perpendicular camera (facing 90° on a road heading 0°) is not relevant; one facing 180° is.
- A camera 20 m off the line is a hit and one 40 m off is not.
- A camera near two segments yields a single hit.
- The type filter works.

### Task 4: Valhalla and Pelias adapters

**Files:** `packages/core/src/{valhalla,pelias}.ts`, `tests/fixtures/{valhalla-route.json,pelias-autocomplete.json}`, tests

**Produces:**

```ts
buildValhallaRequest(req: RouteRequest): Record<string, unknown>
  // costing "auto", directions_options {units: miles|kilometers}, alternates, exclude_locations [{lat,lon}], id
parseValhallaResponse(json: unknown): Route[]
  // trip + alternates[]; shape precision 6; maneuver type map from Valhalla's integer types
parsePeliasFeatures(json: unknown): Place[]
roundForPrivacy(p: LatLng, decimals?: number /*2*/): LatLng
```

Tests:

- Fixture parses to N routes with the correct distance in meters (Valhalla's `length` × 1609.344 for miles).
- Maneuver types map correctly (Valhalla type 10 → `right`, 15 → `left`, 4 → `arrive`).
- Malformed JSON throws `TypeError('Invalid Valhalla response')`.
- Pelias features map name, label and coordinates.

### Task 5: Planner, progress, alerts and dataset codec

**Files:** `packages/core/src/{planner,progress,alerts,dataset,index}.ts`, tests

**Produces:**

```ts
interface ScoredRoute extends Route { hits: RouteCameraHit[]; cameraCount: number }
interface PlannedRoutes { routes: ScoredRoute[]; recommendedId: string; mode: 'fastest'|'privacy'; avoidedCount: number; unavoidableCount: number; baselineCameraCount: number }
planRoutes(provider: RouteProvider, req: RouteRequest, index: CameraIndex,
  opts: { privacy: boolean; avoidTypes: CameraType[]; maxRounds?: 3; detourRatio?: 1.35; detourSeconds?: 900; signal?: AbortSignal }): Promise<PlannedRoutes>
interface RouteProgress { shapeIndex: number; snapped: LatLng; offsetMeters: number; distanceAlongMeters: number; remainingMeters: number; remainingSeconds: number; maneuverIndex: number; distanceToManeuverMeters: number }
snapToRoute(route: Route, p: LatLng, hintIndex?: number): RouteProgress
createOffRouteDetector(opts?: { thresholdMeters?: 40; consecutive?: 2 }): (progress: RouteProgress, accuracyMeters: number) => boolean
interface Fix { lat: number; lon: number; accuracy: number; heading?: number; speed?: number; timestamp: number }
type AlertEvent = { kind: 'approach'|'reminder'|'passed'; camera: Camera; distanceMeters: number }
createAlertEngine(index: CameraIndex, opts: { types: CameraType[]; distanceMeters?: number; reminderMeters?: 150; rearmMeters?: 100 }): { update(fix: Fix): AlertEvent[]; reset(): void }
interface CompactDataset { v: 1; t: string; c: Array<[string, number, number, 0|1|2, number[]?]> } // lat/lon ×1e6 ints; 0 alpr 1 speed 2 red_light
encodeDataset(cams: Camera[], generatedAt: string): CompactDataset
decodeDataset(c: CompactDataset): { generatedAt: string; cameras: Camera[] }
```

**Planner algorithm:**

1. Request with `alternates: 2`, then score each route.
2. If `privacy` is set and the best route has hits of `avoidTypes`: repeat up to `maxRounds` times, each round adding all hit cameras to `excludeLocations` (cumulative) and re-requesting.
3. Pool all routes and drop any over the cap, where cap = max(fastest × detourRatio, fastest + detourSeconds).
4. Recommend the one with the fewest avoid-type cameras, tie-broken by duration.
5. If no route has been requested, return the fastest.

`avoidedCount` = baseline − recommended count; `unavoidableCount` = the recommended count.

Speed-aware alert distance: with speed ≥ 20 m/s, use `max(distanceMeters, 800)`.

The alert engine:

- ignores fixes with accuracy > 100 m;
- considers only cameras ahead, meaning the bearing to the camera is within 60° of the heading (use the heading from the fix, or the bearing from the last fix);
- applies `isRelevantToTravel`.

`index.ts` re-exports everything.

Tests:

- Planner with a fake provider: returns a camera-free alternate within the cap; drops an alternate over the cap; `stops after maxRounds and reports unavoidable`; makes no extra requests when `privacy` is false.
- `requires 2 consecutive off-route fixes`.
- Snapping mid-route gives the correct remaining distance within 1%.
- The alert engine `dedupes per camera and skips perpendicular`, `ignores fixes with accuracy > 100 m`, emits a reminder at 150 m, and re-arms after passing.
- The dataset round-trips exactly.

### Task 6: Camera dataset tool and nightly publish

**Files:** `tools/camera-data/src/{overpass,normalize,build,cli}.ts`, tests and fixture, `.github/workflows/camera-data.yml`, `.github/workflows/pages.yml`

**Overpass query** (US area, `[out:json][timeout:900]`):

- `node["man_made"="surveillance"]["surveillance:type"="ALPR"]`
- `node["highway"="speed_camera"]`
- `node["enforcement"="maxspeed"]` and `relation["enforcement"~"maxspeed|traffic_signals"]`: device member nodes, using the relation's type.
- `node["highway"="traffic_signals"]["enforcement"="traffic_signals"]`

Endpoint: `https://overpass-api.de/api/interpreter` with a polite User-Agent "Sightroute-data-builder (github.com/untamed-jr/sightroute)".

**Normalize:**

- `id` = `osm-n{id}`.
- Type mapping as above.
- `directions` parsed from `direction` or `camera:direction` (numbers, `;`-lists or cardinals N/NE/…).
- `operator` and `brand` copied.
- Skip elements without coordinates, or with lat/lon outside [-90, 90] / [-180, 180]; dedupe by id.

**Build:**

- Writes `site/data/cameras.v1.json`, the compact JSON.
- Writes `site/data/manifest.json`: `{version:1, generatedAt, count, countsByType, sha256, bytes, license:"ODbL-1.0", attribution:"© OpenStreetMap contributors"}`.
- Prints a report.

**CLI:** `npm run build -w tools/camera-data -- --out site/data [--fixture path]`. The bundled app snapshot is written to `apps/mobile/assets/data/cameras.v1.camdata` (same bytes; the extension keeps Metro from parsing it as a JS module) with `--app-snapshot`.

**Workflows:**

- `camera-data.yml`: nightly cron `17 7 * * *` plus manual dispatch. Builds the data and uploads it as an artifact, then calls the pages workflow.
- `pages.yml`: builds `site/` plus data and deploys to GitHub Pages (actions/deploy-pages). Runs on push to main when `site/**` changes, and on dispatch.

**Tests:** `skips malformed elements and dedupes by id`; cardinal direction parsing (`NE` → 45, `"90;270"` → [90, 270]); relation devices typed correctly.

### Task 7: Privacy relay Worker

**Files:** `workers/relay/{package.json,wrangler.toml,tsconfig.json,vitest.config.ts}`, `src/{index,upstream,ratelimit,sanitize}.ts`, `tests/relay.test.ts`, `.github/workflows/relay-deploy.yml`

**Routes:**

| Method and path                        | Upstream                                         |
| -------------------------------------- | ------------------------------------------------ |
| `GET /v1/health`                       | none: returns `{ok:true}`                        |
| `POST /v1/route`                       | Valhalla JSON body → `${UPSTREAM_BASE}/route/v1` |
| `GET /v1/autocomplete?text=&lat=&lon=` | `${UPSTREAM_BASE}/geocoding/v1/autocomplete`     |
| `GET /v1/search?text=&lat=&lon=`       | `/geocoding/v1/search`                           |
| `GET /v1/reverse?lat=&lon=`            | `/geocoding/v1/reverse`                          |

**Rules:**

- Requires the header `X-Sightroute-Client: <APP_TOKEN>`; otherwise 401.
- Upstream gets the API key appended (`api_key`) from secret `UPSTREAM_API_KEY`.
- **No** client headers are forwarded: build a fresh `Headers` with only `content-type` and `accept`.
- Bias coordinates are rounded to 2 decimals. `boundary.country=US` is added.
- `text` is limited to 200 chars; the body to 32 KB; `exclude_locations` to 50 entries.
- Rate limit uses the Workers Rate Limiting binding `RL` (60 req/min per IP), with the IP used only as an in-memory key. Over the limit returns 429.
- Upstream failure returns 502 `{error:"upstream_unavailable"}`.
- Response headers: `cache-control: no-store`.

**`wrangler.toml`:**

- `observability.enabled = false`, `logpush = false`, no `console.log` anywhere in src.
- Vars: `UPSTREAM_BASE = "https://api.stadiamaps.com"`. Secrets: `UPSTREAM_API_KEY`, `APP_TOKEN`.

**Tests** (Vitest with a stubbed `fetch`):

- 401 without the header.
- Strips `cf-connecting-ip`, `user-agent` and `x-forwarded-for` from the upstream request.
- Rounds the bias.
- Rejects an oversized body.
- 502 on upstream failure.
- Route passthrough is correct.

**Deploy workflow:** manual dispatch running `wrangler deploy` with `CLOUDFLARE_API_TOKEN` from secrets.

### Task 8: App shell: theme, state, i18n, onboarding, settings, about

**Files** (in `apps/mobile/src/`): `app/_layout.tsx`, `app/onboarding.tsx`, `app/settings.tsx`, `app/about.tsx`, `theme/{tokens,useTheme}.ts`, `state/{settings,places}.ts`, `i18n/en.ts`, `components/{Button,Card,Sheet,IconButton,Toggle,ListRow,Screen}.tsx`

**Produces:**

- `useSettings()`, a persisted zustand store keyed `sightroute.settings.v1` in AsyncStorage. Fields:
  - `{ units: Units; theme: 'system'|'light'|'dark'; alertTypes: CameraType[]; mapCameraTypes: CameraType[]; alertSound: boolean; alertVoice: boolean; alertHaptics: boolean; alertDistanceMeters: number; privacyRouteDefault: boolean; avoidEnforcementCameras: boolean; keepAwake: boolean; onboarded: boolean }`
  - Defaults: imperial, system, all types, all types, true, true, true, 500, true, false, true, false. `alertTypes` (Settings) chooses what alerts; `mapCameraTypes` (Map layers) chooses what the maps draw and the nearby list counts. Neither changes the other.
  - Actions `set(partial)` and `resetAll()`.
- `usePlaces()`: `{ recents: Place[] (max 20); home?: Place; work?: Place; addRecent; setHome; setWork; clearAll }`, persisted on the device.
- `useTheme()` returns tokens. The palette:
  - one accent `#1F8A70` (teal), alert color `#E5484D`, speed `#F5A524`, red-light `#E5484D`, ALPR `#7C5CFF`;
  - dark background `#0B0F14`, light background `#FFFFFF`;
  - 8 pt spacing scale, radius 14, minimum touch target 44.
- All UI strings live in `i18n/en.ts` with no inline literals. The copy follows the spec (onboarding cards, "Free forever. No account. Your trips stay on your phone.").

**Screens:**

- Onboarding (3 cards, then a location explainer that calls `requestForegroundPermissionsAsync` only).
- Settings, with all the fields above plus "Clear recent searches & favorites" and camera data status from Task 9.
- About: version, open source link, licences, OSM attribution, privacy policy link, "Free forever. No ads, no tracking, no accounts.", and the website link.

**Tests** (jest-expo plus @testing-library/react-native): settings persist and `resetAll` restores the defaults; onboarding completes and sets `onboarded`.

### Task 9: Map home and camera layer

**Files:** `apps/mobile/src/app/index.tsx`, `src/map/{MapScreen,CameraLayer,RouteLayer,styles,useUserLocation}.tsx`, `src/data/{cameras,useCameraIndex}.ts`, `assets/icons/{alpr,speed,red_light}.png`

**Produces:**

- `loadCameras(): Promise<{ generatedAt; cameras: Camera[]; source: 'download'|'cache'|'bundled' }>`. It reads the cached file, then the bundled asset. A background refresh compares the manifest `sha256` and downloads when it differs, using `expo-file-system`.
- `useCameraIndex(): { index: CameraIndex | null; status }`.
- `<CameraLayer cameras visibleTypes onPress />`: a clustered GeoJSON ShapeSource whose symbol icons are tinted by type.
- `<RouteLayer routes selectedId hits />`.

**Home screen:**

- full-bleed MapLibre map with the light or dark style;
- floating search bar that navigates to `/search`;
- buttons: recenter, layers (type toggles and theme) and **Drive**;
- a nearby-count badge (within 1609 m);
- a camera detail bottom sheet showing type, direction, operator and source "OpenStreetMap", plus a "Report a missing camera" link to `https://www.openstreetmap.org/edit`;
- OSM attribution.

**Test:** `loadCameras` falls back to the bundled asset when the network fails (mock file-system and fetch).

### Task 10: Search, route preview and Privacy route

**Files:** `apps/mobile/src/api/relay.ts`, `src/app/search.tsx`, `src/app/route.tsx`, `src/routing/usePlannedRoutes.ts`, `src/components/RouteCard.tsx`

**Produces:**

- `createRelayClient(baseUrl: string, token: string)`. It returns a `RouteProvider` plus `{ autocomplete(text, near?): Promise<Place[]>; search(text, near?): Promise<Place[]>; reverse(p): Promise<Place|null> }`.
  - It uses core's adapters and `roundForPrivacy`.
  - On network failure or 5xx it throws `RelayUnavailableError`.
- `usePlannedRoutes(dest: Place, privacy: boolean)`. It calls `planRoutes` and returns `{ data?: PlannedRoutes; error?: 'unavailable'|'no_route'; loading }`.

**Screens:**

- Search: debounced 300 ms autocomplete starting at 3 characters, with recents and Home/Work rows.
- Route preview:
  - a **Privacy route** toggle, defaulting to the setting;
  - 1–3 route cards: duration, distance and camera chip;
  - "Avoids X of Y cameras · +N min" or "N cameras can't be avoided on this trip";
  - **Go** opens `/navigate`.

**Test:** relay client test `maps network failure to RelayUnavailableError`; RouteCard renders the avoided and unavoidable copy.

### Task 11: Navigation, background location and alerts

**Files:** `apps/mobile/src/app/navigate.tsx`, `src/nav/{locationTask,useNavigation,voice,ManeuverBanner,TripBar}.tsx`, `src/alerts/{useCameraAlerts,AlertCard,sounds}.tsx`, `assets/sounds/{chime,soft}.wav`

**Produces:**

- `startTripTracking(onFix: (f: Fix)=>void): Promise<() => void>`:
  - Prefer `watchPositionAsync` with `BestForNavigation`.
  - Keep updates in the background:
    - iOS: `UIBackgroundModes` location plus `showsBackgroundLocationIndicator`, through `startLocationUpdatesAsync` with `foregroundService` on Android and `activityType: AutomotiveNavigation`.
    - **Must not request "Always".** If expo-location requires it for background updates on iOS, fall back to foreground-only on iOS and note it in docs/architecture.md.
- `useNavigation(route)`: progress through core's `snapToRoute`, off-route detection, reroute through `planRoutes` with the same privacy setting, and arrival detection within 30 m of the destination.
- `useCameraAlerts(index, settings)`: wraps `createAlertEngine` and plays the chime (expo-audio), speaks "{type} camera ahead, {spokenDistance}" (expo-speech, ducking other audio) and fires haptics.
- **Drive mode** runs alerts without a route.
- Keep-awake is applied according to the setting.

**Screen:** a maneuver banner (arrow, distance, street), a trip bar (ETA, time left, distance left, End), an AlertCard overlay, a mute button and a recenter button.

**Test:** voice line for an ALPR at 152 m in imperial = "License plate camera ahead, 500 feet".

### Task 12: Foldables (iPhone Duo and Android foldables)

**Files:** `apps/mobile/modules/fold-posture/{expo-module.config.json,package.json,index.ts,src/FoldPostureModule.ts,android/.../FoldPostureModule.kt,ios/FoldPostureModule.swift}`, `apps/mobile/src/layout/{useLayoutMode,AdaptiveShell}.tsx`

**Produces:**

- `useFoldPosture(): { posture: 'flat'|'half_open'|'closed'|'unknown'; hinge?: { x; y; width; height; orientation: 'vertical'|'horizontal' } }`.
  - Android: Jetpack WindowManager `FoldingFeature`.
  - iOS: the iOS 27.1 hinge API inside `#if compiler(>=6.4)` plus an availability check, otherwise `unknown`. Don't hardcode device names.
- `useLayoutMode(): { width: 'compact'|'medium'|'expanded'; tabletop: boolean; hingeRect?: Rect }`. Breakpoints are 600 and 840 dp.
- `<AdaptiveShell map={…} panel={…} />`:
  - compact: an overlay sheet;
  - expanded: the map plus a 360 dp side panel;
  - tabletop: the map on top and the panel below;
  - never places content inside `hingeRect`.
- Wire it into home, search, route preview and navigate.

**Tests:** `useLayoutMode` maps dimensions and posture to the correct mode (pure function `computeLayoutMode`).

### Task 13: Brand, site, store kit and docs

**Files:** `brand/{logo.svg,logo-mark.svg,wordmark.svg}`, `apps/mobile/assets/{icon.png,adaptive-icon.png,splash.png,favicon.png}`, `site/*`, `store/{app-store.md,google-play.md,review-notes.md,privacy-labels.md,data-safety.md,screenshots.md}`, `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `docs/{architecture,owner-setup,release,privacy-data-flows}.md`

**Brand:**

- The mark is a road curve forming an eye or lens: geometric, one teal accent on a dark background.
- PNGs are rendered from the SVG with a script (`scripts/render-icons.mjs`, using sharp or resvg) at exact sizes: icon 1024², adaptive foreground 432² on a #0B0F14 background, splash 1284×2778.

**Site:** fast, accessible, no trackers or external fonts. Pages:

- landing ("Free forever, no catch") with a donate section placeholder;
- privacy policy, based on General-Legal CC0 with exact data flows from `privacy-data-flows.md`;
- terms;
- support (placeholder email `support@sightroute.app` until the owner decides).

**Store copy** (within character limits, privacy and awareness framing only):

- App Store: name ≤ 30 chars, subtitle ≤ 30, keywords ≤ 100, promo text, description.
- Play: short description ≤ 80, full description.
- Review notes explaining that the cameras are public OSM data and that the app is for awareness and privacy.

**Privacy answers:**

- App Privacy: "Data Not Collected", with a justification for the transient relay processing.
- Data Safety: location and search are processed ephemerally, not shared and not stored. Verify against the current definitions.

**`screenshots.md`:** the sizes needed (iPhone 6.9" 1320×2868; Play phone 1080×1920+; feature graphic 1024×500) and the capture script for the owner's Mac simulator, an iPhone Duo simulator and an Android emulator.

**README:**

- logo and badges: CI, license, release, platforms, "No tracking";
- features, privacy, how it works, architecture diagram, build-from-source, data attribution, donate placeholder and contributing.

`owner-setup.md`: ordered account steps (D-U-N-S → Apple org, Google org, Expo, Cloudflare, Stadia) plus the exact secrets to add.

### Task 14: Integration, verification and the 0.1.0 release (lead)

- [ ] `npm run check` is green from the root.
- [ ] `npx expo export --platform android` and `--platform ios` bundle without errors.
- [ ] `npx expo prebuild --platform android --no-install`, then `./gradlew assembleDebug` succeeds in CI (add a job to `ci.yml` on ubuntu with Java 17).
- [ ] Run the data tool against the live Overpass API once and commit the snapshot to `apps/mobile/assets/data/`.
- [ ] Whole-branch review (fresh reviewer). Fix the findings.
- [ ] Create `main` from the dev branch and push. Set the repo description, topics and Pages.
- [ ] Release-please opens a release PR for 0.1.0. Merge after review, tag `v0.1.0` and publish the GitHub Release with notes.
- [ ] Hand-off checklist for the owner: accounts, secrets, first EAS build, TestFlight.
