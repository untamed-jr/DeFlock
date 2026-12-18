# Sightroute relay

A Cloudflare Worker between the Sightroute app and the routing and search provider. It holds the provider's API key and passes on only what a route or a search needs. It stores nothing and logs nothing.

The upstream speaks the Valhalla (routing) and Pelias (geocoding) API shapes. It defaults to [Stadia Maps](https://docs.stadiamaps.com/) and can be pointed at a self-hosted Valhalla or Pelias.

## Endpoints

Every endpoint except `/v1/health` needs the header `X-Sightroute-Client: <APP_TOKEN>`.

| Method and path                        | Upstream                                        | Notes                                                                                                                                     |
| -------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/health`                       | none                                            | `{"ok":true}`. No token, no rate limit.                                                                                                   |
| `POST /v1/route`                       | `POST {UPSTREAM_BASE}/route/v1`                 | Valhalla JSON body, at most 32 KB, 2 to 20 `locations`, at most 50 `exclude_locations`.                                                   |
| `GET /v1/autocomplete?text=&lat=&lon=` | `GET {UPSTREAM_BASE}/geocoding/v1/autocomplete` | `text` is 1 to 200 characters. `lat`/`lon` are optional and go together. They become `focus.point.*`, rounded to 2 decimals (about 1 km). |
| `GET /v1/search?text=&lat=&lon=`       | `GET {UPSTREAM_BASE}/geocoding/v1/search`       | Same as autocomplete.                                                                                                                     |
| `GET /v1/reverse?lat=&lon=`            | `GET {UPSTREAM_BASE}/geocoding/v1/reverse`      | The tapped point, capped at 4 decimals (about 11 m), as `point.lat`/`point.lon`.                                                          |

Geocoding requests always add `boundary.country=US`. Successful responses are the upstream JSON, unchanged.

Errors are JSON `{"error": "<code>"}`:

| Status | `error`                                                                                                          | Meaning                                                                                                                                     |
| ------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 400    | `invalid_json`, `invalid_request`, `invalid_coordinates`, `missing_text`, `text_too_long`, `too_many_exclusions` | The request was refused before reaching the upstream.                                                                                       |
| 400    | `upstream_rejected` (plus `code`, Valhalla's `error_code`, when present)                                         | The upstream refused the input. For routes this usually means no route was found (Valhalla `code` 442, or 171 for no road near a point).    |
| 401    | `unauthorized`                                                                                                   | Missing or wrong `X-Sightroute-Client`.                                                                                                     |
| 404    | `not_found`                                                                                                      | Unknown path.                                                                                                                               |
| 405    | `method_not_allowed`                                                                                             | Wrong method. The `Allow` header names the right one.                                                                                       |
| 413    | `body_too_large`                                                                                                 | Route body over 32 KB.                                                                                                                      |
| 429    | `rate_limited`                                                                                                   | Over 60 requests per minute. `Retry-After: 60`.                                                                                             |
| 502    | `upstream_unavailable`                                                                                           | Network error, timeout (10 s), redirect, upstream 404 (misconfigured URL) or 5xx, or the upstream refused our key or quota (401, 403, 429). |
| 503    | `rate_limiter_unavailable`                                                                                       | The rate limiter failed, so the relay fails closed.                                                                                         |

Every response carries `cache-control: no-store` and no CORS headers. The relay serves the native app only, so browsers get no cross-origin access.

## Privacy

What reaches the upstream, and nothing more:

- **Routes:** the waypoints (`lat`, `lon`, `type`, `heading`, `heading_tolerance`, `radius`, `preferred_side`), `exclude_locations` (same fields) and the routing options (`costing`, `exclude_polygons`, `alternates`, `units`, `language`, `directions_type`, `format`, `shape_format`). `directions_options` is rebuilt from its `units` (`miles` or `kilometers`) and `language` (a language tag such as `en-US`); `id` is kept only when it is a short label of letters, digits, `-` and `_`. `costing_options`, `date_time`, other keys, and waypoint labels such as `name` or `street` are dropped. Route points keep full precision, because they are the trip itself.
- **Search:** `text`, the map-center bias rounded to 0.01°, and `boundary.country=US`. Other query parameters are dropped.
- **Reverse:** the point, rounded to 0.0001°, and `boundary.country=US`.
- **Always:** the relay's own `api_key`, and the headers `accept` (and `content-type` on routes). Nothing else.

What never reaches the upstream: the client's IP address (`cf-connecting-ip`, `x-forwarded-for`, `x-real-ip`, `true-client-ip`), `user-agent`, `accept-language`, cookies, referer, Cloudflare's `cf-*` headers and the app token. The upstream sees a Cloudflare IP.

> **To verify after the first deploy.** The tests check the request this code builds, not what Cloudflare's edge adds to a Worker's outbound request. Cloudflare's docs don't state what a non-Cloudflare upstream (such as Stadia) receives as `cf-connecting-ip` when the Worker sets nothing. Before launch, point `ROUTE_URL` at a header-echo endpoint once and confirm no client IP arrives. If one does, set the header to a fixed value in `src/upstream.ts` and update `docs/privacy-data-flows.md`.

What the relay keeps: nothing.

- Workers Logs, invocation logs, traces and Logpush are all off in `wrangler.toml`.
- There is no `console` call anywhere in `src/`.
- The rate limiter is keyed on a SHA-256 of the client IP. That is pseudonymous, not anonymous (an IPv4 hash can be reversed by enumeration), so what matters is that the key and its counter live only in memory at the Cloudflare location, for the 60-second window, and are never written anywhere.
- Upstream error bodies are never relayed, since they can echo the request URL and with it the API key.

What this does **not** guarantee:

- Cloudflare terminates TLS and sees each request, as any host would. Its own edge and security logs are covered by Cloudflare's privacy policy, not by this code.
- Someone with access to the Cloudflare account could turn logging back on in the dashboard or run `wrangler tail`. The config in this repo is the source of truth, and every deploy re-applies it.
- The upstream (Stadia Maps, or whoever runs a self-hosted server) sees the route points and search text, though not who sent them. Its logging is covered by its own policy.
- `X-Sightroute-Client` ships inside the app, so it is a speed bump against casual abuse, not a secret. The rate limit is the real control.

## Configuration

| Name               | Kind    | Default                        | Purpose                                                                                     |
| ------------------ | ------- | ------------------------------ | ------------------------------------------------------------------------------------------- |
| `UPSTREAM_BASE`    | var     | `https://api.stadiamaps.com`   | Base of a Stadia-shaped API.                                                                |
| `ROUTE_URL`        | var     | `{UPSTREAM_BASE}/route/v1`     | Full Valhalla route URL, for a self-hosted Valhalla, e.g. `https://valhalla.example/route`. |
| `GEOCODING_URL`    | var     | `{UPSTREAM_BASE}/geocoding/v1` | Pelias prefix, for a self-hosted Pelias, e.g. `https://pelias.example/v1`.                  |
| `UPSTREAM_API_KEY` | secret  | none                           | Sent as `api_key`. Leave unset for an upstream that needs no key.                           |
| `APP_TOKEN`        | secret  | none                           | Value the app sends in `X-Sightroute-Client`. If unset, every request gets 401.             |
| `RL`               | binding | 60 requests / 60 s             | Workers Rate Limiting binding.                                                              |

Self-hosted Valhalla and Pelias usually run on separate hosts, so set `ROUTE_URL` and `GEOCODING_URL` rather than only `UPSTREAM_BASE`.

## Set the secrets

From `workers/relay/`, signed in with `npx wrangler login` (or with `CLOUDFLARE_API_TOKEN` set):

```sh
npx wrangler secret put UPSTREAM_API_KEY   # paste the Stadia Maps API key
npx wrangler secret put APP_TOKEN          # paste a long random string, e.g. from `openssl rand -hex 32`
```

Put the same `APP_TOKEN` in the app build as its relay token. Rotating it means shipping an app update, so keep the old value until the old builds age out.

## Deploy

Locally:

```sh
cd workers/relay
npx wrangler deploy --dry-run --outdir dist   # build check, needs no Cloudflare account
npx wrangler deploy
```

From GitHub: run the **Deploy relay** workflow (`.github/workflows/relay-deploy.yml`) by hand. It needs these repository secrets:

- `CLOUDFLARE_API_TOKEN`: a token with the "Edit Cloudflare Workers" template permissions;
- `CLOUDFLARE_ACCOUNT_ID`.

The Worker secrets above are set once with `wrangler secret put` and survive deploys.

The `namespace_id` of the rate limiter (`7001`) only has to be unique within the Cloudflare account. Change it if the account already uses that number.

## Develop

```sh
npm test -w @sightroute/relay        # Vitest, with fetch stubbed
npm run typecheck -w @sightroute/relay
npm run dev -w @sightroute/relay     # wrangler dev; put secrets for it in workers/relay/.dev.vars (git-ignored)
```
