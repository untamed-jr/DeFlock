import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { encodeDataset, type Camera } from '@sightroute/core';
import { act, renderHook } from '@testing-library/react-native';
import { createHash } from 'node:crypto';

import { loadCameras, refreshCameras } from '../src/data/cameras';
import {
  getCameraIndex,
  refreshCameraData,
  resetCameraDataForTests,
  startCameraData,
  useCameraIndex,
} from '../src/data/useCameraIndex';
import { useCameraDataStatus } from '../src/state/cameraData';

// An in-memory stand-in for expo-file-system's File / Directory / Paths API.
const mockFiles = new Map<string, string>();
const mockDownloads: string[] = [];
const mockDownloadBodies = new Map<string, string>();

type MockPart = string | { uri: string };

jest.mock('expo-file-system', () => {
  const { createHash: hash } = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  const join = (parts: MockPart[]) =>
    parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
  class Directory {
    uri: string;
    constructor(...parts: MockPart[]) {
      this.uri = join(parts);
    }
    create() {}
  }
  class File {
    uri: string;
    constructor(...parts: MockPart[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    async text() {
      const text = mockFiles.get(this.uri);
      if (text === undefined) throw new Error(`ENOENT ${this.uri}`);
      return text;
    }
    async write(content: string) {
      mockFiles.set(this.uri, content);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    async digest() {
      return hash('sha256')
        .update(await this.text())
        .digest('hex');
    }
    async move(dest: File, opts?: { overwrite?: boolean }) {
      if (dest.exists && !opts?.overwrite) throw new Error('exists');
      mockFiles.set(dest.uri, await this.text());
      mockFiles.delete(this.uri);
      this.uri = dest.uri;
    }
    static async downloadFileAsync(url: string, dest: File) {
      mockDownloads.push(url);
      const body = mockDownloadBodies.get(url);
      if (body === undefined) throw new Error('network');
      mockFiles.set(dest.uri, body);
      return dest;
    }
  }
  return { File, Directory, Paths: { cache: new Directory('file:///cache') } };
});

const BUNDLED_URI = 'file:///bundle/cameras.v1.camdata';
const mockAssetLoads = jest.fn();
jest.mock('expo-asset', () => ({
  Asset: {
    fromModule: () => {
      mockAssetLoads();
      return {
        uri: BUNDLED_URI,
        localUri: BUNDLED_URI,
        downloadAsync: async () => undefined,
      };
    },
  },
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { dataBaseUrl: 'https://data.example/data/' } } },
}));

const cam = (id: string, lat: number, lon: number, type: Camera['type'] = 'alpr'): Camera => ({
  id,
  lat,
  lon,
  type,
});

const BUNDLED_CAMERAS = [cam('osm-n1', 40, -75), cam('osm-n2', 40.001, -75.001, 'speed')];
const BUNDLED_TEXT = JSON.stringify(encodeDataset(BUNDLED_CAMERAS, '2026-12-01T00:00:00.000Z'));
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

jest.mock('../src/data/bundledSnapshot', () => {
  const { createHash: hash } = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  const { encodeDataset: encode } =
    jest.requireActual<typeof import('@sightroute/core')>('@sightroute/core');
  const text = JSON.stringify(
    encode(
      [
        { id: 'osm-n1', lat: 40, lon: -75, type: 'alpr' },
        { id: 'osm-n2', lat: 40.001, lon: -75.001, type: 'speed' },
      ],
      '2026-12-01T00:00:00.000Z',
    ),
  );
  return {
    BUNDLED_MANIFEST: {
      version: 1,
      generatedAt: '2026-12-01T00:00:00.000Z',
      count: 2,
      sha256: hash('sha256').update(text).digest('hex'),
      bytes: text.length,
    },
    bundledSnapshotModule: () => 1,
  };
});

const BASE = 'https://data.example/data';
const BUNDLED_CURRENT = { sha256: sha(BUNDLED_TEXT), generatedAt: '2026-12-01T00:00:00.000Z' };
const NEW_CAMERAS = [
  cam('osm-n1', 40, -75),
  cam('osm-n2', 40.001, -75.001),
  cam('osm-n3', 41, -76),
];
const NEW_TEXT = JSON.stringify(encodeDataset(NEW_CAMERAS, '2026-12-17T00:00:00.000Z'));

function manifestFor(text: string, generatedAt: string, count: number) {
  return { version: 1, generatedAt, count, sha256: sha(text), bytes: text.length };
}

const fetchMock = jest.fn<typeof fetch>();

function serveManifest(manifest: unknown) {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify(manifest), { status: 200 }));
}

beforeEach(() => {
  mockFiles.clear();
  mockFiles.set(BUNDLED_URI, BUNDLED_TEXT);
  mockDownloads.length = 0;
  mockDownloadBodies.clear();
  mockAssetLoads.mockClear();
  fetchMock.mockReset();
  global.fetch = fetchMock;
  resetCameraDataForTests();
  useCameraDataStatus.setState({ status: 'bundled' }, true);
});

describe('loadCameras', () => {
  it('reads the bundled snapshot when there is no cached download', async () => {
    const loaded = await loadCameras();
    expect(loaded.source).toBe('bundled');
    expect(loaded.generatedAt).toBe('2026-12-01T00:00:00.000Z');
    expect(loaded.cameras.map((c) => c.id)).toEqual(['osm-n1', 'osm-n2']);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falls back to the bundled data on network failure', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    await startCameraData();

    const index = getCameraIndex();
    expect(index?.size).toBe(2);
    expect(index?.near({ lat: 40, lon: -75 }, 50).map((c) => c.id)).toEqual(['osm-n1']);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/manifest.json`, expect.anything());
    expect(mockDownloads).toEqual([]);
    const status = useCameraDataStatus.getState();
    expect(status.status).toBe('bundled');
    expect(status.count).toBe(2);
    expect(status.generatedAt).toBe('2026-12-01T00:00:00.000Z');
    expect(typeof status.onRefresh).toBe('function');
  });

  it('prefers a cached download, and the bundled snapshot when the cache is corrupt', async () => {
    mockFiles.set('file:///cache/camera-data/cameras.v1.json', NEW_TEXT);
    mockFiles.set(
      'file:///cache/camera-data/manifest.json',
      JSON.stringify(manifestFor(NEW_TEXT, '2026-12-17T00:00:00.000Z', 3)),
    );
    const cached = await loadCameras();
    expect(cached.source).toBe('cache');
    expect(cached.cameras).toHaveLength(3);

    mockFiles.set('file:///cache/camera-data/cameras.v1.json', '{"v":1,"t":"x","c":[');
    const fallback = await loadCameras();
    expect(fallback.source).toBe('bundled');
    expect(fallback.cameras).toHaveLength(2);
  });

  it('keeps the operator of cameras loaded from a cached dataset', async () => {
    const text = JSON.stringify(
      encodeDataset(
        [{ ...cam('osm-n9', 41, -76), operator: 'Springfield PD' }, cam('osm-n8', 42, -77)],
        '2026-12-17T00:00:00.000Z',
      ),
    );
    mockFiles.set('file:///cache/camera-data/cameras.v1.json', text);
    mockFiles.set(
      'file:///cache/camera-data/manifest.json',
      JSON.stringify(manifestFor(text, '2026-12-17T00:00:00.000Z', 2)),
    );
    const loaded = await loadCameras();
    expect(loaded.cameras.map((c) => c.operator)).toEqual(['Springfield PD', undefined]);
  });

  it('uses the bundled snapshot when it is newer than the cache (after an app update)', async () => {
    const OLD_TEXT = JSON.stringify(encodeDataset([cam('osm-n9', 1, 1)], '2026-11-01T00:00:00Z'));
    mockFiles.set('file:///cache/camera-data/cameras.v1.json', OLD_TEXT);
    mockFiles.set(
      'file:///cache/camera-data/manifest.json',
      JSON.stringify(manifestFor(OLD_TEXT, '2026-11-01T00:00:00.000Z', 1)),
    );
    expect((await loadCameras()).source).toBe('bundled');
  });
});

describe('refreshCameras', () => {
  it('skips the download when the published sha256 matches the data in use', async () => {
    serveManifest(manifestFor(BUNDLED_TEXT, '2026-12-01T00:00:00.000Z', 2));
    expect(await refreshCameras(BUNDLED_CURRENT)).toBeNull();
    expect(mockDownloads).toEqual([]);
  });

  it('skips a published build older than the data in use', async () => {
    const OLD_TEXT = JSON.stringify(encodeDataset([cam('osm-n9', 1, 1)], '2026-11-01T00:00:00Z'));
    serveManifest(manifestFor(OLD_TEXT, '2026-11-01T00:00:00.000Z', 1));
    mockDownloadBodies.set(`${BASE}/cameras.v1.json`, OLD_TEXT);
    expect(await refreshCameras(BUNDLED_CURRENT)).toBeNull();
    expect(mockDownloads).toEqual([]);
  });

  it('downloads, verifies and caches a changed dataset', async () => {
    serveManifest(manifestFor(NEW_TEXT, '2026-12-17T00:00:00.000Z', 3));
    mockDownloadBodies.set(`${BASE}/cameras.v1.json`, NEW_TEXT);

    const fresh = await refreshCameras(BUNDLED_CURRENT);

    expect(fresh?.source).toBe('download');
    expect(fresh?.cameras).toHaveLength(3);
    expect(mockDownloads).toEqual([`${BASE}/cameras.v1.json`]);
    expect(mockFiles.has('file:///cache/camera-data/cameras.v1.json.download')).toBe(false);
    const next = await loadCameras();
    expect(next.source).toBe('cache');
    expect(next.sha256).toBe(sha(NEW_TEXT));
  });

  it('rejects a download that does not match the manifest and keeps the old data', async () => {
    serveManifest(manifestFor(NEW_TEXT, '2026-12-17T00:00:00.000Z', 3));
    mockDownloadBodies.set(`${BASE}/cameras.v1.json`, `${NEW_TEXT} `);

    await expect(refreshCameras(BUNDLED_CURRENT)).rejects.toThrow(/does not match/);
    expect(mockFiles.has('file:///cache/camera-data/cameras.v1.json')).toBe(false);
    expect(mockFiles.has('file:///cache/camera-data/cameras.v1.json.download')).toBe(false);
    expect((await loadCameras()).source).toBe('bundled');
  });

  it('rejects a malformed manifest', async () => {
    serveManifest({ version: 1, sha256: 'nope' });
    await expect(refreshCameras({})).rejects.toThrow(/manifest/);
  });
});

describe('shared camera index', () => {
  it('loads once and gives every caller the same index', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));

    const first = await renderHook(() => useCameraIndex());
    const second = await renderHook(() => useCameraIndex());
    await act(async () => {
      await startCameraData();
    });

    expect(mockAssetLoads).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first.result.current.status).toBe('ready');
    expect(first.result.current.source).toBe('bundled');
    expect(first.result.current.index).not.toBeNull();
    expect(first.result.current.index).toBe(second.result.current.index);
    expect(first.result.current.index).toBe(getCameraIndex());
  });

  it('swaps in a downloaded update, and reports a failed manual refresh', async () => {
    serveManifest(manifestFor(NEW_TEXT, '2026-12-17T00:00:00.000Z', 3));
    mockDownloadBodies.set(`${BASE}/cameras.v1.json`, NEW_TEXT);

    await startCameraData();

    expect(getCameraIndex()?.size).toBe(3);
    expect(useCameraDataStatus.getState()).toMatchObject({
      status: 'ready',
      count: 3,
      generatedAt: '2026-12-17T00:00:00.000Z',
    });

    fetchMock.mockRejectedValue(new TypeError('offline'));
    await refreshCameraData({ manual: true });
    expect(useCameraDataStatus.getState().status).toBe('error');
    expect(getCameraIndex()?.size).toBe(3);
  });
});
