import { CameraIndex, type Camera } from '@sightroute/core';
import { useEffect } from 'react';
import { create } from 'zustand';

import { useCameraDataStatus, type CameraDataStatus } from '../state/cameraData';
import { loadCameras, refreshCameras, type CurrentDataset, type LoadedCameras } from './cameras';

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

const INITIAL_STATE: CameraIndexState = { index: null, cameras: [], status: 'loading' };

/**
 * The one camera index for the whole app. Read it with `useCameraIndex()` in components or
 * `getCameraIndex()` elsewhere (for example in a location task).
 */
export const useCameraIndexStore = create<CameraIndexState>(() => INITIAL_STATE);

let started: Promise<void> | null = null;
let refreshing: Promise<void> | null = null;
let current: CurrentDataset = {};

function publish(loaded: LoadedCameras): void {
  current = { sha256: loaded.sha256, generatedAt: loaded.generatedAt };
  useCameraIndexStore.setState({
    index: new CameraIndex(loaded.cameras),
    cameras: loaded.cameras,
    status: 'ready',
    generatedAt: loaded.generatedAt,
    source: loaded.source,
  });
  useCameraDataStatus.setState({
    status: settledStatus(),
    generatedAt: loaded.generatedAt,
    count: loaded.cameras.length,
    onRefresh: refreshFromSettings,
  });
}

/** The Settings status for the data in use, when no check is running. */
function settledStatus(): CameraDataStatus {
  const { source } = useCameraIndexStore.getState();
  if (!source) return 'error';
  return source === 'bundled' ? 'bundled' : 'ready';
}

function refreshFromSettings(): void {
  void refreshCameraData({ manual: true });
}

/**
 * Checks for newer camera data and swaps it in. A failed automatic check changes nothing the
 * user sees; a failed manual one (Settings → Refresh) shows the error status.
 */
export function refreshCameraData({ manual = false }: { manual?: boolean } = {}): Promise<void> {
  if (refreshing) return refreshing;
  if (manual) useCameraDataStatus.setState({ status: 'loading' });
  refreshing = (async () => {
    try {
      const fresh = await refreshCameras(current);
      if (fresh) publish(fresh);
      else if (manual) useCameraDataStatus.setState({ status: settledStatus() });
    } catch {
      if (manual) useCameraDataStatus.setState({ status: 'error' });
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/**
 * Loads the dataset from the device, publishes the index, then checks for an update in the
 * background. Safe to call many times: the work happens once per app run.
 */
export function startCameraData(): Promise<void> {
  if (started) return started;
  useCameraDataStatus.setState({ status: 'loading', onRefresh: refreshFromSettings });
  started = (async () => {
    try {
      publish(await loadCameras());
    } catch {
      // Nothing on the device could be read. Try the network before giving up.
      useCameraIndexStore.setState({ status: 'error' });
      useCameraDataStatus.setState({ status: 'error', onRefresh: refreshFromSettings });
    }
    await refreshCameraData();
  })();
  return started;
}

/** The shared index, or null until the dataset has loaded. */
export function getCameraIndex(): CameraIndex | null {
  return useCameraIndexStore.getState().index;
}

/** The shared camera index. Starts loading the dataset on first use. */
export function useCameraIndex(): CameraIndexState {
  useEffect(() => {
    void startCameraData();
  }, []);
  return useCameraIndexStore();
}

/** Test-only: forget the loaded dataset so the next call loads again. */
export function resetCameraDataForTests(): void {
  started = null;
  refreshing = null;
  current = {};
  useCameraIndexStore.setState(INITIAL_STATE, true);
}
