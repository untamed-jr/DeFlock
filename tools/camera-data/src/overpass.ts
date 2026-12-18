import https from 'node:https';
import { gunzipSync } from 'node:zlib';

/** Main public Overpass instance, tried first. */
export const OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter';

/**
 * Instances tried in turn, one per attempt, so one server's outage doesn't stop the nightly
 * build. All serve the full planet; a mirror that answers with an error page or partial data
 * fails the attempt (invalid JSON, error remark) or the CLI's `--min-count` floor.
 */
export const OVERPASS_ENDPOINTS: readonly string[] = [
  OVERPASS_ENDPOINT,
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

/** Identifies us to Overpass operators, as their usage policy asks. */
export const USER_AGENT = 'Sightroute-data-builder (github.com/untamed-jr/sightroute)';

/** Server-side query timeout in seconds (`[timeout:…]`). */
export const QUERY_TIMEOUT_SECONDS = 900;

/**
 * Overpass QL for every US camera Sightroute knows about.
 *
 * - ALPR: `man_made=surveillance` + `surveillance:type=ALPR`.
 * - Speed: `highway=speed_camera`, nodes tagged `enforcement=maxspeed`, and the `device`
 *   members of `enforcement=maxspeed` relations.
 * - Red light: nodes tagged `enforcement=traffic_signals` (usually on `highway=traffic_signals`),
 *   and the `device` members of `enforcement=traffic_signals` relations.
 *
 * Relations are output too (with their members) so the normalizer can type each device node
 * from its relation. `(area.us)` on a relation matches when one of its members is in the area.
 */
export function buildQuery(timeoutSeconds: number = QUERY_TIMEOUT_SECONDS): string {
  return [
    `[out:json][timeout:${timeoutSeconds}];`,
    'area["ISO3166-1"="US"][admin_level=2]->.us;',
    '(',
    '  node["man_made"="surveillance"]["surveillance:type"="ALPR"](area.us);',
    '  node["highway"="speed_camera"](area.us);',
    '  node["enforcement"~"^(maxspeed|traffic_signals)$"](area.us);',
    ')->.direct;',
    'rel["enforcement"~"^(maxspeed|traffic_signals)$"](area.us)->.rels;',
    'node(r.rels:"device")->.devices;',
    '(.direct; .devices; .rels;);',
    'out body qt;',
  ].join('\n');
}

/** The parts of an Overpass JSON response the builder relies on. Elements are validated later. */
export interface OverpassResponse {
  osm3s?: { timestamp_osm_base?: string };
  remark?: string;
  elements: unknown[];
}

export class OverpassError extends Error {
  readonly retryable: boolean;

  constructor(message: string, retryable: boolean) {
    super(message);
    this.name = 'OverpassError';
    this.retryable = retryable;
  }
}

/**
 * Checks the response shape. Overpass can answer HTTP 200 with a `remark` such as
 * "runtime error: Query timed out" and only part of the elements, so any remark that reports
 * an error is treated as a (retryable) failure rather than a smaller dataset.
 */
export function parseOverpassResponse(json: unknown): OverpassResponse {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    throw new OverpassError('Overpass response is not a JSON object', false);
  }
  const obj = json as Record<string, unknown>;
  const remark = typeof obj.remark === 'string' ? obj.remark : undefined;
  if (remark && /error|timed out|timeout|out of memory/i.test(remark)) {
    throw new OverpassError(`Overpass reported an incomplete result: ${remark}`, true);
  }
  if (!Array.isArray(obj.elements)) {
    throw new OverpassError('Overpass response has no elements array', false);
  }
  const osm3s =
    typeof obj.osm3s === 'object' && obj.osm3s !== null
      ? (obj.osm3s as { timestamp_osm_base?: string })
      : undefined;
  const result: OverpassResponse = { elements: obj.elements };
  if (osm3s) result.osm3s = osm3s;
  if (remark) result.remark = remark;
  return result;
}

export interface HttpResponse {
  status: number;
  /** Raw `Retry-After` header, if any. */
  retryAfter?: string;
  body: string;
}

export type HttpPost = (
  url: string,
  body: string,
  headers: Record<string, string>,
  timeoutMs: number,
) => Promise<HttpResponse>;

/**
 * POST with `node:https`. Used instead of `fetch` because undici's default 300 s header and
 * body timeouts are shorter than a nationwide Overpass query may take.
 */
export const httpsPost: HttpPost = (url, body, headers, timeoutMs) =>
  new Promise<HttpResponse>((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: 'POST',
        headers: { ...headers, 'content-length': String(Buffer.byteLength(body)) },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('error', (err) => {
          clearTimeout(timer);
          reject(err);
        });
        res.on('end', () => {
          clearTimeout(timer);
          try {
            let buf = Buffer.concat(chunks);
            if (res.headers['content-encoding'] === 'gzip') buf = gunzipSync(buf);
            const retryAfter = res.headers['retry-after'];
            const response: HttpResponse = {
              status: res.statusCode ?? 0,
              body: buf.toString('utf8'),
            };
            if (typeof retryAfter === 'string') response.retryAfter = retryAfter;
            resolve(response);
          } catch (err) {
            reject(err instanceof Error ? err : new Error(String(err)));
          }
        });
      },
    );
    const timer = setTimeout(() => {
      req.destroy(new Error(`Request timed out after ${Math.round(timeoutMs / 1000)} s`));
    }, timeoutMs);
    req.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    req.end(body);
  });

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

export interface RetryInfo {
  attempt: number;
  delayMs: number;
  reason: string;
}

export interface FetchOverpassOptions {
  /** Use only this instance. Overrides `endpoints`. */
  endpoint?: string;
  /** Instances to rotate through, one per attempt. Default `OVERPASS_ENDPOINTS`. */
  endpoints?: readonly string[];
  post?: HttpPost;
  sleep?: (ms: number) => Promise<void>;
  /** Total attempts, including the first. Default 6 (each endpoint twice). */
  maxAttempts?: number;
  /** First backoff delay; doubles each retry. Default 30 s. */
  baseDelayMs?: number;
  /** Upper bound for one backoff delay. Default 10 min. */
  maxDelayMs?: number;
  /** Client-side deadline per attempt. Default: server timeout + 2 min. */
  requestTimeoutMs?: number;
  onRetry?: (info: RetryInfo) => void;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * A readable reason for a network failure. Node's connection errors can have an empty
 * message: an AggregateError when both IPv4 and IPv6 fail, or a bare error with only a `code`.
 */
export function describeNetworkError(err: unknown): string {
  if (err instanceof AggregateError && err.errors.length > 0) {
    return err.errors.map(describeNetworkError).join('; ');
  }
  if (err instanceof Error) {
    if (err.message) return err.message;
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string' && code) return code;
    return `${err.name} (no details)`;
  }
  const text = String(err);
  return text || 'unknown error';
}

/** Parses `Retry-After` (seconds or an HTTP date) into milliseconds. */
export function parseRetryAfter(value: string | undefined, now: number = Date.now()): number {
  if (!value) return 0;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  const date = Date.parse(trimmed);
  return Number.isFinite(date) ? Math.max(0, date - now) : 0;
}

/**
 * Runs an Overpass query, retrying with exponential backoff on network errors, timeouts,
 * HTTP 429/5xx and error remarks. HTTP 400 (a bad query) fails at once.
 */
export async function fetchOverpass(
  query: string,
  opts: FetchOverpassOptions = {},
): Promise<OverpassResponse> {
  const endpoints = opts.endpoint ? [opts.endpoint] : (opts.endpoints ?? OVERPASS_ENDPOINTS);
  if (endpoints.length === 0) throw new OverpassError('No Overpass endpoint given', false);
  const post = opts.post ?? httpsPost;
  const sleep = opts.sleep ?? defaultSleep;
  const maxAttempts = opts.maxAttempts ?? 6;
  const baseDelayMs = opts.baseDelayMs ?? 30_000;
  const maxDelayMs = opts.maxDelayMs ?? 600_000;
  const requestTimeoutMs = opts.requestTimeoutMs ?? (QUERY_TIMEOUT_SECONDS + 120) * 1000;

  const body = `data=${encodeURIComponent(query)}`;
  const headers = {
    'user-agent': USER_AGENT,
    accept: 'application/json',
    'accept-encoding': 'gzip',
    'content-type': 'application/x-www-form-urlencoded; charset=utf-8',
  };

  let lastError: OverpassError = new OverpassError('Overpass query was not attempted', false);
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let retryAfterMs = 0;
    const endpoint = endpoints[(attempt - 1) % endpoints.length]!;
    const host = new URL(endpoint).host;
    try {
      const res = await post(endpoint, body, headers, requestTimeoutMs);
      if (res.status === 200) {
        let json: unknown;
        try {
          json = JSON.parse(res.body);
        } catch {
          throw new OverpassError(`${host} returned invalid JSON`, true);
        }
        try {
          return parseOverpassResponse(json);
        } catch (err) {
          if (err instanceof OverpassError) {
            throw new OverpassError(`${host}: ${err.message}`, err.retryable);
          }
          throw err;
        }
      }
      retryAfterMs = parseRetryAfter(res.retryAfter);
      throw new OverpassError(
        `${host} answered HTTP ${res.status}`,
        RETRYABLE_STATUS.has(res.status),
      );
    } catch (err) {
      lastError =
        err instanceof OverpassError
          ? err
          : new OverpassError(`${host} request failed: ${describeNetworkError(err)}`, true);
    }
    if (!lastError.retryable || attempt === maxAttempts) break;
    const backoff = baseDelayMs * 2 ** (attempt - 1);
    const delayMs = Math.min(maxDelayMs, Math.max(backoff, retryAfterMs));
    opts.onRetry?.({ attempt, delayMs, reason: lastError.message });
    await sleep(delayMs);
  }
  throw lastError;
}
