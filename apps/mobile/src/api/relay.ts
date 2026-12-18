import type { LatLng, Place, RouteProvider } from '@sightroute/core';

/**
 * CONTRACT (implemented by Task 10 — search & routing).
 * Client for the Sightroute privacy relay (workers/relay). Never sends anything the relay
 * doesn't need; bias coordinates are rounded with core's `roundForPrivacy`.
 */
export interface RelayClient extends RouteProvider {
  autocomplete(text: string, near?: LatLng, signal?: AbortSignal): Promise<Place[]>;
  search(text: string, near?: LatLng, signal?: AbortSignal): Promise<Place[]>;
  reverse(point: LatLng, signal?: AbortSignal): Promise<Place | null>;
}

/** Network failure, timeout, 5xx/502/503, 401 or 429 from the relay. */
export class RelayUnavailableError extends Error {
  constructor(
    message = 'Routing temporarily unavailable',
    readonly status?: number,
  ) {
    super(message);
    this.name = 'RelayUnavailableError';
  }
}

export function createRelayClient(_baseUrl: string, _token: string): RelayClient {
  throw new Error('createRelayClient: not implemented yet (Task 10)');
}

/** App-wide client built from `expo-constants` extra.relayUrl / extra.relayToken (Task 10). */
export function getRelayClient(): RelayClient {
  throw new Error('getRelayClient: not implemented yet (Task 10)');
}
