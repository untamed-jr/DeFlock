/**
 * Upstream calls to a Valhalla (routing) and Pelias (geocoding) API. Defaults to Stadia Maps; any
 * self-hosted Valhalla or Pelias can replace it through the URL variables in {@link UpstreamConfig}.
 *
 * Every request is built from scratch: a fresh URL, fresh headers (`accept`, plus `content-type`
 * when there is a body) and no cookies or credentials. Nothing from the client request is copied.
 */

export interface UpstreamConfig {
  /** Base URL of a Stadia-shaped API, e.g. `https://api.stadiamaps.com`. */
  UPSTREAM_BASE: string;
  /** Appended as `api_key`. Leave empty for an upstream that needs no key. */
  UPSTREAM_API_KEY?: string;
  /** Full Valhalla route URL. Default `${UPSTREAM_BASE}/route/v1`. */
  ROUTE_URL?: string;
  /** Pelias prefix that `/autocomplete`, `/search` and `/reverse` are appended to. Default `${UPSTREAM_BASE}/geocoding/v1`. */
  GEOCODING_URL?: string;
}

export type GeocodeEndpoint = 'autocomplete' | 'search' | 'reverse';

export type UpstreamResult =
  { kind: 'ok'; body: string } | { kind: 'rejected'; code?: number } | { kind: 'unavailable' };

export const UPSTREAM_TIMEOUT_MS = 10_000;

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export function routeUrl(cfg: UpstreamConfig): URL {
  return withKey(new URL(cfg.ROUTE_URL || `${trimSlash(cfg.UPSTREAM_BASE)}/route/v1`), cfg);
}

export function geocodeUrl(
  cfg: UpstreamConfig,
  endpoint: GeocodeEndpoint,
  params: URLSearchParams,
): URL {
  const prefix = trimSlash(cfg.GEOCODING_URL || `${trimSlash(cfg.UPSTREAM_BASE)}/geocoding/v1`);
  const url = new URL(`${prefix}/${endpoint}`);
  url.search = params.toString();
  return withKey(url, cfg);
}

function withKey(url: URL, cfg: UpstreamConfig): URL {
  if (cfg.UPSTREAM_API_KEY) url.searchParams.set('api_key', cfg.UPSTREAM_API_KEY);
  return url;
}

/** Valhalla puts a numeric `error_code` in its error JSON (442 = no path found). */
async function readErrorCode(res: Response): Promise<number | undefined> {
  try {
    const json: unknown = await res.json();
    if (typeof json === 'object' && json !== null && 'error_code' in json) {
      const code = (json as { error_code: unknown }).error_code;
      if (typeof code === 'number' && Number.isInteger(code)) return code;
    }
  } catch {
    // Not JSON: no code to report.
  }
  return undefined;
}

/**
 * Calls the upstream and classifies the outcome without ever exposing its body on failure, since
 * error pages can echo the URL and with it the API key.
 *
 * - 2xx: `ok` with the body.
 * - 400 or 422 (bad input or no route): `rejected`, with Valhalla's `error_code` if present.
 * - Anything else, including network errors, timeouts, redirects, 401/403/429 (our key or quota)
 *   404 (a misconfigured upstream URL) and 5xx: `unavailable`.
 */
export async function callUpstream(url: URL, body?: string): Promise<UpstreamResult> {
  const headers = new Headers({ accept: 'application/json' });
  if (body !== undefined) headers.set('content-type', 'application/json');

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      ...(body === undefined ? {} : { body }),
      redirect: 'manual',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return { kind: 'unavailable' };
  }

  if (res.status >= 200 && res.status < 300) {
    try {
      return { kind: 'ok', body: await res.text() };
    } catch {
      return { kind: 'unavailable' };
    }
  }
  if (res.status === 400 || res.status === 422) {
    const code = await readErrorCode(res);
    return code === undefined ? { kind: 'rejected' } : { kind: 'rejected', code };
  }
  await res.body?.cancel();
  return { kind: 'unavailable' };
}
