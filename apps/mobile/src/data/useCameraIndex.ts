import type { Camera, CameraIndex } from '@sightroute/core';

/**
 * CONTRACT (implemented by Task 9 — map home & camera data).
 * Loads the camera dataset (cache → bundled snapshot, background refresh) once per app run
 * and exposes a shared spatial index. Every screen reads the same instance.
 */
export interface CameraIndexState {
  index: CameraIndex | null;
  cameras: Camera[];
  status: 'loading' | 'ready' | 'error';
  generatedAt?: string;
  source?: 'download' | 'cache' | 'bundled';
}

export function useCameraIndex(): CameraIndexState {
  // Placeholder until Task 9 lands; returns an empty, loading state.
  return { index: null, cameras: [], status: 'loading' };
}
