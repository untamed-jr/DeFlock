import { isVerticalHinge, type LayoutMode, type Rect } from './useLayoutMode';

/** Width of the side panel next to the map in expanded windows, in dp. */
export const SIDE_PANEL_WIDTH = 360;

/** A pane narrower than this next to a hinge isn't usable; the hinge is treated as an edge. */
const MIN_PANE = 1;

export type PanelFrame =
  /** A fixed rect: side panel, the pane beside a vertical hinge, or the half below the fold. */
  | { type: 'frame'; rect: Rect }
  /** Anchored to the bottom of the map; its height follows its content (up to maxHeight). */
  | { type: 'bottom'; left: number; width: number; bottom: number; maxHeight: number };

export interface ShellLayout {
  /**
   * - overlay: map fills the window, panel floats at the bottom (compact and medium);
   * - side: map plus a 360 dp side panel (expanded, no dividing hinge);
   * - split: a vertical hinge divides the window; map on one side, panel on the other;
   * - stacked: a horizontal hinge divides the window (tabletop); map above, panel below.
   */
  arrangement: 'overlay' | 'side' | 'split' | 'stacked';
  map: Rect;
  panel?: PanelFrame;
}

export interface WindowSize {
  width: number;
  height: number;
}

function overlayLayout(map: Rect, window: WindowSize, panelVisible: boolean): ShellLayout {
  if (!panelVisible) return { arrangement: 'overlay', map };
  return {
    arrangement: 'overlay',
    map,
    panel: {
      type: 'bottom',
      left: map.x,
      width: map.width,
      bottom: window.height - (map.y + map.height),
      maxHeight: map.height,
    },
  };
}

function splitAtVerticalHinge(hinge: Rect, window: WindowSize, panelVisible: boolean): ShellLayout {
  const left: Rect = { x: 0, y: 0, width: hinge.x, height: window.height };
  const rightX = hinge.x + hinge.width;
  const right: Rect = { x: rightX, y: 0, width: window.width - rightX, height: window.height };
  const larger = right.width >= left.width ? right : left;
  if (Math.min(left.width, right.width) < MIN_PANE) {
    return overlayLayout(larger, window, panelVisible);
  }
  // The map keeps the larger pane (the right one when equal) whether or not the panel shows,
  // so it doesn't jump; the panel fills the other pane, with the hinge as the divider.
  const map = larger;
  const panelPane = larger === right ? left : right;
  return {
    arrangement: 'split',
    map,
    panel: panelVisible ? { type: 'frame', rect: panelPane } : undefined,
  };
}

function stackAtHorizontalHinge(
  hinge: Rect,
  window: WindowSize,
  panelVisible: boolean,
): ShellLayout {
  const top: Rect = { x: 0, y: 0, width: window.width, height: hinge.y };
  const bottomY = hinge.y + hinge.height;
  const bottom: Rect = { x: 0, y: bottomY, width: window.width, height: window.height - bottomY };
  if (top.height < MIN_PANE || bottom.height < MIN_PANE) {
    return overlayLayout(top.height >= bottom.height ? top : bottom, window, panelVisible);
  }
  return {
    arrangement: 'stacked',
    map: top,
    panel: panelVisible ? { type: 'frame', rect: bottom } : undefined,
  };
}

/**
 * Pure placement of the map and panel for a layout mode. Neither frame ever overlaps
 * `mode.hingeRect`.
 */
export function computeShellLayout(
  mode: LayoutMode,
  window: WindowSize,
  panelVisible: boolean,
): ShellLayout {
  const full: Rect = { x: 0, y: 0, width: window.width, height: window.height };
  const hinge = mode.hingeRect;
  if (hinge) {
    return isVerticalHinge(hinge)
      ? splitAtVerticalHinge(hinge, window, panelVisible)
      : stackAtHorizontalHinge(hinge, window, panelVisible);
  }
  if (mode.width === 'expanded') {
    if (!panelVisible) return { arrangement: 'side', map: full };
    const panelWidth = Math.min(SIDE_PANEL_WIDTH, window.width);
    return {
      arrangement: 'side',
      map: { x: panelWidth, y: 0, width: window.width - panelWidth, height: window.height },
      panel: { type: 'frame', rect: { x: 0, y: 0, width: panelWidth, height: window.height } },
    };
  }
  return overlayLayout(full, window, panelVisible);
}
