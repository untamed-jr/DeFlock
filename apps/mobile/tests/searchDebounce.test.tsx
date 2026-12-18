import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { LatLng, Place } from '@sightroute/core';
import { act, renderHook } from '@testing-library/react-native';
import { RelayUnavailableError } from '../src/api/relay';
import {
  MIN_QUERY_LENGTH,
  SEARCH_DEBOUNCE_MS,
  usePlaceSearch,
  type PlaceSearchOptions,
} from '../src/routing/usePlaceSearch';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));

type SearchFn = (text: string, near?: LatLng, signal?: AbortSignal) => Promise<Place[]>;

const place = (name: string): Place => ({ id: name, name, label: `${name}, Town`, lat: 1, lon: 2 });

function fakeClient() {
  const pending: Array<{
    text: string;
    signal?: AbortSignal;
    resolve: (p: Place[]) => void;
    reject: (e: unknown) => void;
  }> = [];
  const impl: SearchFn = (text, _near, signal) =>
    new Promise<Place[]>((resolve, reject) => {
      pending.push({ text, signal, resolve, reject });
    });
  const autocomplete = jest.fn<SearchFn>(impl);
  const search = jest.fn<SearchFn>(impl);
  return { client: { autocomplete, search }, autocomplete, search, pending };
}

async function advance(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

describe('usePlaceSearch', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('waits 300 ms after the last keystroke and needs 3 characters', async () => {
    const { client, autocomplete } = fakeClient();
    const opts: PlaceSearchOptions = { client, near: { lat: 37.7749, lon: -122.4194 } };
    const { result, rerender } = await renderHook(
      ({ text }: { text: string }) => usePlaceSearch(text, opts),
      { initialProps: { text: 'ca' } },
    );
    expect(MIN_QUERY_LENGTH).toBe(3);
    await advance(1000);
    expect(autocomplete).not.toHaveBeenCalled();
    expect(result.current.status).toBe('idle');

    await rerender({ text: 'caf' });
    expect(result.current.status).toBe('loading');
    await advance(SEARCH_DEBOUNCE_MS - 1);
    expect(autocomplete).not.toHaveBeenCalled();

    // Another keystroke restarts the wait.
    await rerender({ text: 'cafe' });
    await advance(SEARCH_DEBOUNCE_MS - 1);
    expect(autocomplete).not.toHaveBeenCalled();
    await advance(1);
    expect(autocomplete).toHaveBeenCalledTimes(1);
    expect(autocomplete.mock.calls[0]![0]).toBe('cafe');
    expect(autocomplete.mock.calls[0]![1]).toEqual({ lat: 37.7749, lon: -122.4194 });
  });

  it('aborts the request in flight on each keystroke and shows only the latest answer', async () => {
    const { client, autocomplete, pending } = fakeClient();
    const opts: PlaceSearchOptions = { client };
    const { result, rerender } = await renderHook(
      ({ text }: { text: string }) => usePlaceSearch(text, opts),
      { initialProps: { text: 'pizz' } },
    );
    await advance(SEARCH_DEBOUNCE_MS);
    expect(autocomplete).toHaveBeenCalledTimes(1);
    const first = pending[0]!;
    expect(first.signal?.aborted).toBe(false);

    await rerender({ text: 'pizza' });
    expect(first.signal?.aborted).toBe(true);

    // The stale answer arrives late and is ignored.
    await act(async () => first.resolve([place('Stale')]));
    expect(result.current.results).toEqual([]);

    await advance(SEARCH_DEBOUNCE_MS);
    expect(autocomplete).toHaveBeenCalledTimes(2);
    await act(async () => pending[1]!.resolve([place('Pizza Place')]));
    expect(result.current.status).toBe('ready');
    expect(result.current.results.map((p) => p.name)).toEqual(['Pizza Place']);
  });

  it('clearing the text aborts the request and goes idle', async () => {
    const { client, pending } = fakeClient();
    const opts: PlaceSearchOptions = { client };
    const { result, rerender } = await renderHook(
      ({ text }: { text: string }) => usePlaceSearch(text, opts),
      { initialProps: { text: 'library' } },
    );
    await advance(SEARCH_DEBOUNCE_MS);
    await rerender({ text: '' });
    expect(pending[0]!.signal?.aborted).toBe(true);
    expect(result.current.status).toBe('idle');
  });

  it('reports an error and retries', async () => {
    const { client, autocomplete, pending } = fakeClient();
    const opts: PlaceSearchOptions = { client };
    const { result } = await renderHook(() => usePlaceSearch('library', opts));
    await advance(SEARCH_DEBOUNCE_MS);
    await act(async () => pending[0]!.reject(new RelayUnavailableError(undefined, 502)));
    expect(result.current.status).toBe('error');

    await act(async () => result.current.retry());
    await advance(SEARCH_DEBOUNCE_MS);
    expect(autocomplete).toHaveBeenCalledTimes(2);
    await act(async () => pending[1]!.resolve([place('Library')]));
    expect(result.current.status).toBe('ready');
  });

  it('runs a full search at once when submitted', async () => {
    const { client, autocomplete, search } = fakeClient();
    const opts: PlaceSearchOptions = { client };
    const { result } = await renderHook(() => usePlaceSearch('main street', opts));
    await act(async () => result.current.submit());
    await advance(0);
    expect(search).toHaveBeenCalledTimes(1);
    expect(search.mock.calls[0]![0]).toBe('main street');
    expect(autocomplete).not.toHaveBeenCalled();
  });
});
