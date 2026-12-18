import type { ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';

import { computeShellLayout, type PanelFrame } from './shellLayout';
import { useLayoutMode, type Rect } from './useLayoutMode';

export interface AdaptiveShellProps {
  /** The map. It stays mounted in the same place in the tree when the layout changes. */
  map: ReactNode;
  /** Search, route list, turn list or guidance. */
  panel: ReactNode;
  /** Defaults to true. */
  panelVisible?: boolean;
}

function rectStyle(rect: Rect): ViewStyle {
  return { left: rect.x, top: rect.y, width: rect.width, height: rect.height };
}

function panelStyle(frame: PanelFrame): ViewStyle {
  if (frame.type === 'frame') return rectStyle(frame.rect);
  return {
    left: frame.left,
    width: frame.width,
    bottom: frame.bottom,
    maxHeight: frame.maxHeight,
  };
}

/**
 * Places the map and a panel for the window size class and fold posture:
 * - compact / medium: the map fills the window and the panel is a plain View anchored to the
 *   bottom (a bottom sheet can replace it later);
 * - expanded: the map plus a 360 dp side panel;
 * - a vertical hinge: the map on one side and the panel on the other;
 * - tabletop (horizontal hinge): the map above the fold and the panel below.
 * Nothing is placed inside the hinge rect.
 *
 * Frames are computed in window coordinates (the hinge rect's space), so mount the shell
 * full-window at the window origin: no header, safe-area padding or margin around it. Apply
 * safe-area insets inside `map` and `panel` instead.
 */
export function AdaptiveShell({ map, panel, panelVisible = true }: AdaptiveShellProps) {
  const window = useWindowDimensions();
  const mode = useLayoutMode();
  const layout = computeShellLayout(mode, window, panelVisible);

  return (
    <View style={styles.root} testID="adaptive-shell" pointerEvents="box-none">
      <View style={[styles.absolute, rectStyle(layout.map)]} testID="adaptive-shell-map">
        {map}
      </View>
      {layout.panel ? (
        <View style={[styles.absolute, panelStyle(layout.panel)]} testID="adaptive-shell-panel">
          {panel}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  absolute: { position: 'absolute', overflow: 'hidden' },
});
