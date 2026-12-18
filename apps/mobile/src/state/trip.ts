import type { Place, PlannedRoutes, ScoredRoute } from '@sightroute/core';
import { create } from 'zustand';

/**
 * The trip being planned or driven. In-memory only, never persisted: trips stay on the phone
 * and disappear when the app is closed.
 *
 * Owned by search/route preview (Task 10); read by navigation (Task 11).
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
      navigating: false,
    }),
}));

/** The selected route of the current plan, if any. */
export function selectedRoute(state: TripState): ScoredRoute | undefined {
  return state.planned?.routes.find((r) => r.id === state.selectedRouteId);
}
