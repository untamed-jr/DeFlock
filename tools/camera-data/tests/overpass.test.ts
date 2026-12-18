import { describe, expect, it, vi } from 'vitest';
import {
  buildQuery,
  fetchOverpass,
  OVERPASS_ENDPOINT,
  OverpassError,
  parseOverpassResponse,
  parseRetryAfter,
  USER_AGENT,
  type HttpPost,
  type HttpResponse,
} from '../src/overpass';

const okBody = JSON.stringify({
  osm3s: { timestamp_osm_base: '2026-12-18T06:59:21Z' },
  elements: [{ type: 'node', id: 1, lat: 1, lon: 1 }],
});

function scripted(responses: Array<HttpResponse | Error>) {
  const calls: Array<{ url: string; body: string; headers: Record<string, string> }> = [];
  const post: HttpPost = async (url, body, headers) => {
    calls.push({ url, body, headers });
    const next = responses.shift();
    if (!next) throw new Error('no more scripted responses');
    if (next instanceof Error) throw next;
    return next;
  };
  return { post, calls };
}

const noSleep = () => {
  const delays: number[] = [];
  return { delays, sleep: async (ms: number) => void delays.push(ms) };
};

describe('buildQuery', () => {
  it('selects the US and every camera source', () => {
    const q = buildQuery();
    expect(q.startsWith('[out:json][timeout:900];')).toBe(true);
    expect(q).toContain('area["ISO3166-1"="US"][admin_level=2]->.us;');
    expect(q).toContain('node["man_made"="surveillance"]["surveillance:type"="ALPR"](area.us);');
    expect(q).toContain('node["highway"="speed_camera"](area.us);');
    expect(q).toContain('node["enforcement"~"^(maxspeed|traffic_signals)$"](area.us);');
    expect(q).toContain('rel["enforcement"~"^(maxspeed|traffic_signals)$"](area.us)->.rels;');
    expect(q).toContain('node(r.rels:"device")->.devices;');
    expect(q.trimEnd().endsWith('out body qt;')).toBe(true);
  });
});

describe('parseOverpassResponse', () => {
  it('accepts a normal response', () => {
    const r = parseOverpassResponse(JSON.parse(okBody));
    expect(r.elements).toHaveLength(1);
    expect(r.osm3s?.timestamp_osm_base).toBe('2026-12-18T06:59:21Z');
  });

  it('treats an error remark as a retryable failure, not a smaller dataset', () => {
    const partial = {
      elements: [{ type: 'node', id: 1, lat: 1, lon: 1 }],
      remark: 'runtime error: Query timed out in "query" at line 4 after 901 seconds.',
    };
    expect(() => parseOverpassResponse(partial)).toThrow(OverpassError);
    try {
      parseOverpassResponse(partial);
    } catch (err) {
      expect((err as OverpassError).retryable).toBe(true);
    }
  });

  it('rejects responses without elements', () => {
    expect(() => parseOverpassResponse({})).toThrow('no elements array');
    expect(() => parseOverpassResponse(null)).toThrow(OverpassError);
    expect(() => parseOverpassResponse([])).toThrow(OverpassError);
  });
});

describe('parseRetryAfter', () => {
  it('reads seconds and HTTP dates', () => {
    expect(parseRetryAfter('120')).toBe(120_000);
    const now = Date.parse('2026-12-18T07:00:00Z');
    expect(parseRetryAfter('Fri, 18 Dec 2026 07:01:00 GMT', now)).toBe(60_000);
    expect(parseRetryAfter(undefined)).toBe(0);
    expect(parseRetryAfter('soon')).toBe(0);
  });
});

describe('fetchOverpass', () => {
  it('POSTs the query with a polite User-Agent', async () => {
    const { post, calls } = scripted([{ status: 200, body: okBody }]);
    const res = await fetchOverpass('[out:json];node(1);out;', { post });
    expect(res.elements).toHaveLength(1);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(OVERPASS_ENDPOINT);
    expect(calls[0]?.headers['user-agent']).toBe(USER_AGENT);
    expect(calls[0]?.headers['user-agent']).toBe(
      'Sightroute-data-builder (github.com/untamed-jr/DeFlock)',
    );
    expect(calls[0]?.body).toBe(`data=${encodeURIComponent('[out:json];node(1);out;')}`);
  });

  it('retries 429 and 504 with exponential backoff, honoring Retry-After', async () => {
    const { post, calls } = scripted([
      { status: 429, retryAfter: '90', body: 'rate limited' },
      { status: 504, body: 'gateway timeout' },
      { status: 200, body: okBody },
    ]);
    const { delays, sleep } = noSleep();
    const onRetry = vi.fn();
    const res = await fetchOverpass('q', { post, sleep, baseDelayMs: 1000, onRetry });
    expect(res.elements).toHaveLength(1);
    expect(calls).toHaveLength(3);
    expect(delays).toEqual([90_000, 2000]);
    expect(onRetry).toHaveBeenCalledTimes(2);
  });

  it('retries network errors and error remarks', async () => {
    const { post } = scripted([
      new Error('socket hang up'),
      {
        status: 200,
        body: JSON.stringify({ elements: [], remark: 'runtime error: out of memory' }),
      },
      { status: 200, body: '<html>not json' },
      { status: 200, body: okBody },
    ]);
    const { delays, sleep } = noSleep();
    const res = await fetchOverpass('q', { post, sleep, baseDelayMs: 10 });
    expect(res.elements).toHaveLength(1);
    expect(delays).toEqual([10, 20, 40]);
  });

  it('gives up after maxAttempts with the last error', async () => {
    const { post, calls } = scripted([
      { status: 504, body: '' },
      { status: 504, body: '' },
      { status: 503, body: '' },
    ]);
    const { delays, sleep } = noSleep();
    await expect(
      fetchOverpass('q', { post, sleep, maxAttempts: 3, baseDelayMs: 100 }),
    ).rejects.toThrow('HTTP 503');
    expect(calls).toHaveLength(3);
    expect(delays).toEqual([100, 200]);
  });

  it('caps a single delay at maxDelayMs', async () => {
    const { post } = scripted([
      { status: 429, retryAfter: '86400', body: '' },
      { status: 200, body: okBody },
    ]);
    const { delays, sleep } = noSleep();
    await fetchOverpass('q', { post, sleep, maxDelayMs: 5000 });
    expect(delays).toEqual([5000]);
  });

  it('does not retry a bad query (HTTP 400)', async () => {
    const { post, calls } = scripted([{ status: 400, body: 'parse error' }]);
    const { delays, sleep } = noSleep();
    await expect(fetchOverpass('q', { post, sleep })).rejects.toThrow('HTTP 400');
    expect(calls).toHaveLength(1);
    expect(delays).toEqual([]);
  });
});
