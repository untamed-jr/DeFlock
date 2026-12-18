import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

import { useFoldPosture, type FoldPosture, type Hinge } from '../../modules/fold-posture';

export type WidthClass = 'compact' | 'medium' | 'expanded';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutModeInput {
  width: number;
  height: number;
  posture: FoldPosture;
  hinge?: Hinge;
}

export interface LayoutMode {
  width: WidthClass;
  /** Half-open with a horizontal hinge: map above the fold, controls below. */
  tabletop: boolean;
  /** Where the hinge divides the window, clipped to it. Nothing may be placed inside. */
  hingeRect?: Rect;
}

/** Material window size classes, in dp. */
export const MEDIUM_MIN_WIDTH = 600;
export const EXPANDED_MIN_WIDTH = 840;

export function widthClassFor(width: number): WidthClass {
  if (width >= EXPANDED_MIN_WIDTH) return 'expanded';
  if (width >= MEDIUM_MIN_WIDTH) return 'medium';
  return 'compact';
}

function clipToWindow(hinge: Hinge, width: number, height: number): Rect | undefined {
  const x0 = Math.max(0, hinge.x);
  const y0 = Math.max(0, hinge.y);
  const x1 = Math.min(width, hinge.x + hinge.width);
  const y1 = Math.min(height, hinge.y + hinge.height);
  if (x1 < x0 || y1 < y0) return undefined;
  // A zero-width fold still divides the window, so keep it as long as it lies inside.
  if (x1 === x0 && y1 === y0) return undefined;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** Pure mapping from window size and fold state to a layout mode. */
export function computeLayoutMode(input: LayoutModeInput): LayoutMode {
  const { width, height, posture, hinge } = input;
  const widthClass = widthClassFor(width);
  const hingeRect = hinge && posture !== 'closed' ? clipToWindow(hinge, width, height) : undefined;
  if (!hinge || !hingeRect) {
    return { width: widthClass, tabletop: false };
  }
  const tabletop = posture === 'half_open' && hinge.orientation === 'horizontal';
  return { width: widthClass, tabletop, hingeRect };
}

/** A hinge rect taller than it is wide runs vertically (book fold); otherwise horizontally. */
export function isVerticalHinge(rect: Rect): boolean {
  return rect.height >= rect.width;
}

/** Window size class, tabletop flag and hinge rect for the current window. */
export function useLayoutMode(): LayoutMode {
  const { width, height } = useWindowDimensions();
  const { posture, hinge } = useFoldPosture();
  return useMemo(
    () => computeLayoutMode({ width, height, posture, hinge }),
    [width, height, posture, hinge],
  );
}
