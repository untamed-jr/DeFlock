import type { Place, PlannedRoutes, ScoredRoute } from '@sightroute/core';
import { create } from 'zustand';

/**
 * The trip being planned or driven. In-memory only, never persisted: trips stay on the phone
 * and disappear when the app is closed.
 *
 * Who sets and clears what:
 * - `destination`: set by search (`setDestination`, which also drops any earlier plan); cleared
 *   when the route preview closes, the trip ends or the driver arrives (`clear`).
 * - `planned`, `selectedRouteId`, `privacy`: set by the route preview's Go (`setPlanned`,
 *   `selectRoute`) and by navigation after a reroute; cleared with the destination.
 * - `navigating`: owned by the navigation screen while it is mounted.
 * - `driving`: owned by the Drive screen while it is mounted (`setDriving`); `clear` leaves it.
 */
export interface TripState {
  destination?: Place;
  planned?: PlannedRoutes;
  selectedRouteId?: string;
  /** Whether the current plan was made with Privacy route on. */
  privacy: boolean;
  /** True while a navigation session is active. */
  navigating: boolean;
  /** True while Drive mode (alerts without a route) is active. */
  driving: boolean;
  setDestination(destination: Place | undefined): void;
  setPlanned(planned: PlannedRoutes | undefined, privacy: boolean): void;
  selectRoute(id: string): void;
  setNavigating(navigating: boolean): void;
  setDriving(driving: boolean): void;
  /** Forgets the planned trip and ends navigation, back to a fresh start. Drive mode is separate. */
  clear(): void;
}

export const useTrip = create<TripState>((set) => ({
  privacy: true,
  navigating: false,
  driving: false,
  setDestination: (destination) =>
    set({ destination, planned: undefined, selectedRouteId: undefined }),
  setPlanned: (planned, privacy) =>
    set({ planned, privacy, selectedRouteId: planned?.recommendedId }),
  selectRoute: (selectedRouteId) => set({ selectedRouteId }),
  setNavigating: (navigating) => set({ navigating }),
  setDriving: (driving) => set({ driving }),
  clear: () =>
    set({
      destination: undefined,
      planned: undefined,
      selectedRouteId: undefined,
      privacy: true,
      navigating: false,
    }),
}));

/** The selected route of the current plan, if any. */
export function selectedRoute(state: TripState): ScoredRoute | undefined {
  return state.planned?.routes.find((r) => r.id === state.selectedRouteId);
}
