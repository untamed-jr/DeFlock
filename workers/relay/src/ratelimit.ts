/**
 * Per-client rate limiting with the Workers Rate Limiting binding. Counters live in memory at the
 * Cloudflare location and are never persisted. The key is a SHA-256 of the client IP, so the raw
 * address is not handed to the limiter. This is pseudonymisation, not anonymity: an IPv4 hash can
 * be reversed by enumeration. What protects users is that the key is held in memory only, for
 * the 60-second window, and never stored or logged.
 */

export type RateLimitResult = 'ok' | 'limited' | 'unavailable';

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A 128-bit hex key derived from the connecting IP. */
export async function clientKey(request: Request): Promise<string> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  return (await sha256Hex(`sightroute-relay:${ip}`)).slice(0, 32);
}

export async function checkRateLimit(
  limiter: RateLimit,
  request: Request,
): Promise<RateLimitResult> {
  try {
    const { success } = await limiter.limit({ key: await clientKey(request) });
    return success ? 'ok' : 'limited';
  } catch {
    return 'unavailable';
  }
}
