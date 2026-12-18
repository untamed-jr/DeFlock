import { create } from 'zustand';

export type CameraDataStatus = 'ready' | 'loading' | 'error' | 'bundled';

/** What the Settings "Camera data" row shows. Matches `CameraDataStatusRow`'s props. */
export interface CameraDataStatusInfo {
  status: CameraDataStatus;
  /** ISO timestamp of the dataset build. */
  generatedAt?: string;
  count?: number;
  onRefresh?: () => void;
}

/**
 * In-memory (not persisted) status of the camera dataset, shown in Settings.
 * The camera data loader (Task 9) publishes here, e.g.
 * `useCameraDataStatus.setState({ status: 'ready', generatedAt, count, onRefresh })`.
 */
export const useCameraDataStatus = create<CameraDataStatusInfo>(() => ({ status: 'bundled' }));
