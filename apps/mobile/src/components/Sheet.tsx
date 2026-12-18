import BottomSheet, { type BottomSheetProps } from '@gorhom/bottom-sheet';
import type { Ref } from 'react';
import { useTheme } from '../theme/useTheme';

/** Imperative handle (`expand`, `close`, `snapToIndex`…). Use with `useRef<SheetHandle>(null)`. */
export type SheetHandle = BottomSheet;

export interface SheetProps extends BottomSheetProps {
  ref?: Ref<SheetHandle>;
}

/**
 * Themed bottom sheet over the map. Wrap content in `BottomSheetView` or
 * `BottomSheetScrollView` from `@gorhom/bottom-sheet`. Animations follow the
 * system Reduce Motion setting (the library default).
 *
 * Needs `GestureHandlerRootView` above it, which the root layout provides.
 */
export function Sheet({
  ref,
  backgroundStyle,
  handleIndicatorStyle,
  enablePanDownToClose = true,
  ...rest
}: SheetProps) {
  const { colors, radius } = useTheme();
  return (
    <BottomSheet
      ref={ref}
      enablePanDownToClose={enablePanDownToClose}
      backgroundStyle={[
        { backgroundColor: colors.surface, borderRadius: radius.md * 1.5 },
        backgroundStyle,
      ]}
      handleIndicatorStyle={[
        { backgroundColor: colors.textSecondary, width: 40 },
        handleIndicatorStyle,
      ]}
      {...rest}
    />
  );
}
