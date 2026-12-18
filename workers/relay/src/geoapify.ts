/**
 * Translation between the app's Valhalla/Pelias contract and Geoapify's Routing and Geocoding
 * APIs (https://apidocs.geoapify.com/, OpenAPI 3.1 specs "Routing API" 1.2.2, "Address
 * Autocomplete API" 1.1.3, "Forward Geocoding API" and "Reverse Geocoding API", read Dec 2026).
 *
 * The app keeps talking Valhalla and Pelias: it POSTs a Valhalla route body and reads a Valhalla
 * `trip`, and it reads Pelias GeoJSON from search. This module turns the sanitized Valhalla body
 * into a Geoapify routing GET, and Geoapify's answers back into the shapes
 * `parseValhallaResponse` and `parsePeliasFeatures` in `@sightroute/core` read.
 *
 * Everything sent upstream is rebuilt here from values `sanitize.ts` already checked. Nothing in
 * an upstream error body (which can echo the request URL, and with it the key) is passed on.
 */

import { encodePolyline, type Point } from './polyline';
import type { UpstreamConfig, UpstreamResult } from './upstream';

export type GeoapifyGeocodeEndpoint = 'autocomplete' | 'search' | 'reverse';

/**
 * Longest routing URL the relay sends. Geoapify documents no URL-length limit and no maximum
 * number of avoid locations, so this stays well under the ~8 KB that common servers and proxies
 * accept. With 5-decimal coordinates the app's 50 exclusions take about 2 KB, so the cap only
 * matters if `MAX_EXCLUDE_LOCATIONS` grows.
 */
export const MAX_ROUTE_URL_LENGTH = 7000;

/** Avoid points are camera positions: 5 decimals (about 1 m) is plenty and keeps the URL short. */
export const AVOID_DECIMALS = 5;

/** Route endpoints keep 6 decimals (about 0.1 m), the precision the app sends. */
const WAYPOINT_DECIMALS = 6;

/** Valhalla's "No path could be found for input". Core's `isValhallaNoRouteCode` accepts it. */
export const NO_ROUTE_CODE = 442;

/** Results per text search; Pelias' default, and Geoapify charges per request, not per result. */
export const GEOCODE_LIMIT = 10;

/** The app is US-only. */
const COUNTRY_CODE = 'us';

/** Languages Geoapify's routing `lang` parameter takes (routing OpenAPI spec). */
const ROUTING_LANGS = new Set([
  'bg',
  'ca',
  'cs',
  'da',
  'de',
  'el',
  'en-GB',
  'en',
  'es',
  'et',
  'fi',
  'fr',
  'hi',
  'hu',
  'it',
  'ja',
  'nb-NO',
  'nl',
  'pl',
  'pt-BR',
  'pt',
  'ro',
  'ru',
  'sk',
  'sl',
  'sv',
  'tr',
  'uk',
]);

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

/** Fixed decimals without trailing zeros, and never exponent notation. */
function coord(value: number, decimals: number): string {
  const s = value.toFixed(decimals);
  const trimmed = s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
  return trimmed === '-0' ? '0' : trimmed;
}

function withKey(url: URL, cfg: UpstreamConfig): URL {
  if (cfg.UPSTREAM_API_KEY) url.searchParams.set('apiKey', cfg.UPSTREAM_API_KEY);
  return url;
}

// --- Routing request ----------------------------------------------------------------------------

/** `miles`/`kilometers` (Valhalla) to `imperial`/`metric` (Geoapify). */
function routingUnits(body: Json): 'imperial' | 'metric' | undefined {
  const options = isObject(body.directions_options) ? body.directions_options : {};
  const units = options.units ?? body.units;
  if (units === 'miles') return 'imperial';
  if (units === 'kilometers') return 'metric';
  return undefined;
}

/**
 * A BCP 47 tag (the app sends `en-US`) to one of Geoapify's routing languages: the exact tag, then
 * its primary subtag, then `en`.
 */
export function routingLang(tag: unknown): string {
  if (typeof tag !== 'string') return 'en';
  if (ROUTING_LANGS.has(tag)) return tag;
  const primary = tag.split('-')[0]?.toLowerCase() ?? '';
  return ROUTING_LANGS.has(primary) ? primary : 'en';
}

function routeLanguage(body: Json): string {
  const options = isObject(body.directions_options) ? body.directions_options : {};
  return routingLang(options.language ?? body.language);
}

function points(value: unknown): Point[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (p): p is Point & Json => isObject(p) && isFiniteNumber(p.lat) && isFiniteNumber(p.lon),
  );
}

/**
 * Valhalla `via` and `through` stops shape the route without splitting it into legs; Geoapify's
 * `pass_through` does the same. Any other intermediate stop keeps Geoapify's default, `stopover`.
 */
function passThrough(locations: unknown): boolean {
  if (!Array.isArray(locations) || locations.length < 3) return false;
  return locations
    .slice(1, -1)
    .every((l) => isObject(l) && (l.type === 'via' || l.type === 'through'));
}

/**
 * Avoid rules for the excluded points, `location:lat,lon` each, rounded to
 * {@link AVOID_DECIMALS} and deduplicated, in the order the app sent them (its own exclusions
 * first, then the cameras on the best route so far).
 */
export function avoidRules(excludes: unknown): string[] {
  const seen = new Set<string>();
  const rules: string[] = [];
  for (const p of points(excludes)) {
    const rule = `location:${coord(p.lat, AVOID_DECIMALS)},${coord(p.lon, AVOID_DECIMALS)}`;
    if (seen.has(rule)) continue;
    seen.add(rule);
    rules.push(rule);
  }
  return rules;
}

export interface RouteUrlResult {
  url: URL;
  /** Avoid points sent. Fewer than requested only when the URL cap cut the list. */
  avoidCount: number;
}

/**
 * Builds the Geoapify routing GET for a sanitized Valhalla body:
 * `waypoints=lat,lon|lat,lon`, `mode=drive`, `format=json`, `details=instruction_details`
 * (maneuver types, street names and spoken instructions), `units`, `lang`, and
 * `avoid=location:lat,lon|...` from `exclude_locations`.
 *
 * Not forwarded, because Geoapify has no equivalent: `alternates` (one route per request),
 * `heading` and the other per-waypoint options. `costing_options` never reaches here.
 *
 * If the avoid list would push the URL past `maxLength`, later points are dropped and the first
 * ones the app sent are kept.
 */
export function geoapifyRouteUrl(
  cfg: UpstreamConfig,
  body: Json,
  maxLength = MAX_ROUTE_URL_LENGTH,
): RouteUrlResult {
  const url = new URL(`${trimSlash(cfg.UPSTREAM_BASE)}/v1/routing`);
  const params = url.searchParams;
  params.set(
    'waypoints',
    points(body.locations)
      .map((p) => `${coord(p.lat, WAYPOINT_DECIMALS)},${coord(p.lon, WAYPOINT_DECIMALS)}`)
      .join('|'),
  );
  params.set('mode', 'drive');
  if (passThrough(body.locations)) params.set('intermediate_waypoint_mode', 'pass_through');
  const units = routingUnits(body);
  if (units) params.set('units', units);
  params.set('lang', routeLanguage(body));
  params.set('details', 'instruction_details');
  params.set('format', 'json');
  withKey(url, cfg);

  const rules = avoidRules(body.exclude_locations);
  let avoidCount = rules.length;
  const withAvoid = (n: number): URL => {
    const u = new URL(url);
    if (n > 0) u.searchParams.set('avoid', rules.slice(0, n).join('|'));
    return u;
  };
  let out = withAvoid(avoidCount);
  while (avoidCount > 0 && out.toString().length > maxLength) {
    avoidCount--;
    out = withAvoid(avoidCount);
  }
  return { url: out, avoidCount };
}

// --- Routing response ---------------------------------------------------------------------------

/**
 * Geoapify's instruction `type` names (routing API reference, StepInstruction) to Valhalla's
 * integer maneuver types, which core maps to its own. Valhalla's own names that Geoapify might
 * also return (`Continue`, `RampRight`, ...) are included.
 */
const MANEUVER_TYPES: Record<string, number> = {
  None: 0,
  StartAt: 1,
  StartAtRight: 2,
  StartAtLeft: 3,
  DestinationReached: 4,
  DestinationReachedRight: 5,
  DestinationReachedLeft: 6,
  Becomes: 7,
  Straight: 8,
  Continue: 8,
  SlightRight: 9,
  Right: 10,
  SharpRight: 11,
  TurnAroundRight: 12,
  UturnRight: 12,
  TurnAroundLeft: 13,
  UturnLeft: 13,
  SharpLeft: 14,
  Left: 15,
  SlightLeft: 16,
  RampStraight: 17,
  RampRight: 18,
  RampLeft: 19,
  ExitRight: 20,
  ExitLeft: 21,
  StayStraight: 22,
  StayRight: 23,
  StayLeft: 24,
  Merge: 25,
  Roundabout: 26,
  RoundaboutEnter: 26,
  RoundaboutExit: 27,
  FerryEnter: 28,
  FerryExit: 29,
  Transit: 30,
  TransitTransfer: 31,
  TransitRemainOn: 32,
  TransitConnectionStart: 33,
  TransitConnectionTransfer: 34,
  TransitConnectionDestination: 35,
  PostTransitConnectionDestination: 36,
  MergeRight: 37,
  MergeLeft: 38,
};

/**
 * The Valhalla maneuver type for a Geoapify instruction type. An unknown or missing name becomes
 * a start on a leg's first step, an arrival on its last, and 0 ("none") otherwise.
 */
export function valhallaManeuverType(name: unknown, index: number, count: number): number {
  if (typeof name === 'string' && Object.hasOwn(MANEUVER_TYPES, name)) {
    return MANEUVER_TYPES[name]!;
  }
  if (index === 0) return 1;
  if (index === count - 1) return 4;
  return 0;
}

class Untranslatable extends Error {}

function need<T>(ok: boolean, value: T): T {
  if (!ok) throw new Untranslatable();
  return value;
}

function strings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s !== '') : [];
}

function legShape(geometry: unknown, leg: Json): Point[] | string {
  if (Array.isArray(geometry)) {
    return geometry.map((p) =>
      need(isObject(p) && isFiniteNumber(p.lat) && isFiniteNumber(p.lon), {
        lat: (p as Json).lat as number,
        lon: (p as Json).lon as number,
      }),
    );
  }
  // Without `geometry`, the leg's own encoded shape (present only with details=polyline6).
  return need(typeof leg.polyline6 === 'string' && leg.polyline6 !== '', leg.polyline6 as string);
}

/** Step indexes are into the leg's geometry. Kept within it, as core requires. */
function shapeIndex(v: unknown, last: number): number {
  need(isFiniteNumber(v) && Number.isInteger(v) && v >= 0, null);
  return Math.min(v as number, last);
}

function translateLeg(leg: unknown, geometry: unknown, toTripUnits: (d: number) => number): Json {
  need(isObject(leg) && Array.isArray(leg.steps), null);
  const l = leg as Json & { steps: unknown[] };
  const shape = legShape(geometry, l);
  // An encoded shape's length is not known here; core checks the indexes against it.
  const last = typeof shape === 'string' ? Number.MAX_SAFE_INTEGER : shape.length - 1;
  need(typeof shape === 'string' || shape.length > 0, null);

  const maneuvers = l.steps.map((step, i) => {
    need(isObject(step) && isFiniteNumber(step.distance) && isFiniteNumber(step.time), null);
    const s = step as Json & { distance: number; time: number };
    const instruction = isObject(s.instruction) ? s.instruction : {};
    const begin = shapeIndex(s.from_index, last);
    const m: Json = {
      type: valhallaManeuverType(instruction.type, i, l.steps.length),
      instruction: typeof instruction.text === 'string' ? instruction.text : '',
      begin_shape_index: begin,
      end_shape_index: Math.max(begin, shapeIndex(s.to_index, last)),
      length: toTripUnits(s.distance),
      time: s.time,
    };
    const streets = strings(instruction.streets);
    if (streets.length > 0) m.street_names = streets;
    if (typeof instruction.pre_transition_instruction === 'string') {
      m.verbal_pre_transition_instruction = instruction.pre_transition_instruction;
    }
    if (typeof instruction.post_transition_instruction === 'string') {
      m.verbal_post_transition_instruction = instruction.post_transition_instruction;
    }
    return m;
  });

  const out: Json = {
    maneuvers,
    shape: typeof shape === 'string' ? shape : encodePolyline(shape, 6),
  };
  if (isFiniteNumber(l.distance) && isFiniteNumber(l.time)) {
    out.summary = { length: toTripUnits(l.distance), time: l.time };
  }
  return out;
}

/**
 * Turns Geoapify's `format=json` routing result into the Valhalla response core reads: `{ trip,
 * id }`, where `trip` has `status`, `units`, `summary` and `legs` with `maneuvers` and a
 * precision-6 `shape`. Distances follow the result's `distance_units`: miles stay miles (trip
 * `units: "miles"`), meters become kilometers.
 *
 * Returns `rejected` with {@link NO_ROUTE_CODE} when there is no route in the result, and
 * `unavailable` for anything it cannot translate, so the app never gets a 200 it can't parse.
 */
export function geoapifyRouteToValhalla(text: string, id?: string): UpstreamResult {
  let data: unknown;
  try {
    data = JSON.parse(text) as unknown;
  } catch {
    return { kind: 'unavailable' };
  }
  if (!isObject(data) || !Array.isArray(data.results)) return { kind: 'unavailable' };
  const result: unknown = data.results[0];
  if (result === undefined) return { kind: 'rejected', code: NO_ROUTE_CODE };

  try {
    need(isObject(result) && Array.isArray(result.legs) && result.legs.length > 0, null);
    const r = result as Json & { legs: unknown[] };
    need(isFiniteNumber(r.distance) && isFiniteNumber(r.time), null);
    // The spec's enum is lowercase, but the docs' prose says "Miles" or "Meters": compare without
    // case, and fall back to the requested system when the value is neither.
    const distanceUnits =
      typeof r.distance_units === 'string' ? r.distance_units.toLowerCase() : undefined;
    const miles =
      distanceUnits === 'miles' || (distanceUnits !== 'meters' && r.units === 'imperial');
    const toTripUnits = (d: number): number => (miles ? d : d / 1000);
    const geometry = Array.isArray(r.geometry) ? r.geometry : [];

    const trip = {
      status: 0,
      status_message: 'Found route between points',
      units: miles ? 'miles' : 'kilometers',
      legs: r.legs.map((leg, i) => translateLeg(leg, geometry[i], toTripUnits)),
      summary: { length: toTripUnits(r.distance as number), time: r.time },
    };
    return { kind: 'ok', body: JSON.stringify(id === undefined ? { trip } : { trip, id }) };
  } catch {
    return { kind: 'unavailable' };
  }
}

/**
 * Geoapify documents no error body for "no route". Its 400 body is
 * `{statusCode, error, message}`; a message that says no route or path was found becomes
 * {@link NO_ROUTE_CODE}, and a Valhalla `error_code` passed through is kept. Anything else stays
 * without a code (the app treats that as no route too). The message itself is never passed on.
 */
export function geoapifyRouteErrorCode(json: unknown): number | undefined {
  if (!isObject(json)) return undefined;
  const code = json.error_code;
  if (isFiniteNumber(code) && Number.isInteger(code)) return code;
  const message = typeof json.message === 'string' ? json.message : '';
  return NO_ROUTE_PATTERN.test(message) ? NO_ROUTE_CODE : undefined;
}

const NO_ROUTE_PATTERN =
  /\bno\s+(?:\w+\s+)?(?:route|path)\b|\b(?:find|found|build|calculate)\s+(?:a\s+|any\s+)?(?:route|path)\b|\b(?:route|path)\s+(?:\w+\s+){0,3}not\s+(?:be\s+)?found\b|\bunreachable\b/i;

// --- Geocoding ----------------------------------------------------------------------------------

/**
 * The Geoapify geocoding URL for an endpoint, from the parameters `forwardGeocodeParams` or
 * `reverseGeocodeParams` already checked and rounded:
 * - autocomplete and search: `text`, `bias=proximity:lon,lat` when there is a bias,
 *   `filter=countrycode:us`, `lang=en`, `limit` and `format=geojson`;
 * - reverse: `lat`, `lon`, `countrycodes=us`, `lang=en`, `limit=1` and `format=geojson`
 *   (reverse takes no `filter` or `bias`).
 */
export function geoapifyGeocodeUrl(
  cfg: UpstreamConfig,
  endpoint: GeoapifyGeocodeEndpoint,
  checked: URLSearchParams,
): URL {
  const url = new URL(`${trimSlash(cfg.UPSTREAM_BASE)}/v1/geocode/${endpoint}`);
  const out = url.searchParams;
  if (endpoint === 'reverse') {
    out.set('lat', checked.get('point.lat') ?? '');
    out.set('lon', checked.get('point.lon') ?? '');
    out.set('countrycodes', COUNTRY_CODE);
    out.set('lang', 'en');
    out.set('limit', '1');
  } else {
    out.set('text', checked.get('text') ?? '');
    const lat = checked.get('focus.point.lat');
    const lon = checked.get('focus.point.lon');
    if (lat !== null && lon !== null) out.set('bias', `proximity:${lon},${lat}`);
    out.set('filter', `countrycode:${COUNTRY_CODE}`);
    out.set('lang', 'en');
    out.set('limit', String(GEOCODE_LIMIT));
  }
  out.set('format', 'geojson');
  return withKey(url, cfg);
}

/** Geoapify `result_type` to the nearest Pelias layer. */
const LAYERS: Record<string, string> = {
  amenity: 'venue',
  amenity_name: 'venue',
  building: 'address',
  street: 'street',
  postcode: 'postalcode',
  suburb: 'neighbourhood',
  district: 'borough',
  city: 'locality',
  county: 'county',
  state: 'region',
  country: 'country',
};

function text(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() !== '' ? v : undefined;
}

/** The app is US-only, so the trailing country adds nothing to a label. */
function usLabel(formatted: string): string {
  return formatted.replace(/,\s*United States(?: of America)?$/, '');
}

function peliasFeature(feature: unknown): Json | null {
  if (!isObject(feature) || !isObject(feature.properties)) return null;
  const props = feature.properties;
  let lat = props.lat;
  let lon = props.lon;
  if (!isFiniteNumber(lat) || !isFiniteNumber(lon)) {
    const geometry = isObject(feature.geometry) ? feature.geometry : {};
    const coords = geometry.type === 'Point' ? geometry.coordinates : undefined;
    if (!Array.isArray(coords)) return null;
    [lon, lat] = coords as unknown[];
  }
  if (!isFiniteNumber(lat) || !isFiniteNumber(lon)) return null;

  const formatted = text(props.formatted);
  const name = text(props.address_line1) ?? text(props.name) ?? formatted;
  if (!name) return null;
  const properties: Json = { name, label: formatted ? usLabel(formatted) : name };
  const id = text(props.place_id);
  if (id) properties.gid = id;
  const layer = typeof props.result_type === 'string' ? LAYERS[props.result_type] : undefined;
  if (layer) properties.layer = layer;
  const category = text(props.category);
  if (category) properties.category = [category];
  return { type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties };
}

/**
 * Turns a Geoapify GeoJSON geocoding result into the Pelias-like FeatureCollection core reads:
 * Point features with `name`, `label`, `gid`, `layer` and `category`. Everything else (the echoed
 * query, ranks, time zones, raw address parts) is dropped.
 */
export function geoapifyGeocodeToPelias(body: string): UpstreamResult {
  let data: unknown;
  try {
    data = JSON.parse(body) as unknown;
  } catch {
    return { kind: 'unavailable' };
  }
  if (!isObject(data) || !Array.isArray(data.features)) return { kind: 'unavailable' };
  const features = data.features.map(peliasFeature).filter((f): f is Json => f !== null);
  return { kind: 'ok', body: JSON.stringify({ type: 'FeatureCollection', features }) };
}
