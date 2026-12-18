import type { ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Polyline, Rect } from 'react-native-svg';

import { useTheme } from '../theme/useTheme';

export type PlaceGlyphName = 'home' | 'work' | 'recent' | 'place';

const glyphs: Record<PlaceGlyphName, ReactElement> = {
  home: (
    <>
      <Path d="M4 11.5 12 4.5l8 7" />
      <Path d="M6.5 10v9.5h11V10" />
      <Rect x={10} y={14} width={4} height={5.5} rx={0.5} />
    </>
  ),
  work: (
    <>
      <Rect x={3.5} y={7.5} width={17} height={12} rx={2} />
      <Path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5" />
      <Path d="M3.5 12.5h17" />
    </>
  ),
  recent: (
    <>
      <Circle cx={12} cy={12} r={8.5} />
      <Polyline points="12,7.5 12,12 15,14" />
    </>
  ),
  place: (
    <>
      <Path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <Circle cx={12} cy={10} r={2.3} />
    </>
  ),
};

/** Decorative 24×24 line glyph in the style of `Icon`, for place rows. */
function PlaceGlyph({ name, color }: { name: PlaceGlyphName; color: string }) {
  return (
    <Svg
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {glyphs[name]}
    </Svg>
  );
}

export interface PlaceRowProps {
  title: string;
  subtitle?: string;
  glyph?: PlaceGlyphName;
  /** Glyph color; defaults to the secondary text color. */
  glyphColor?: string;
  onPress?: () => void;
  /** Also offered to screen readers as a custom action named `longPressLabel`. */
  onLongPress?: () => void;
  longPressLabel?: string;
  accessibilityHint?: string;
  /** Muted title, for a row that isn't set up yet (e.g. Home before it is saved). */
  placeholder?: boolean;
  divider?: boolean;
  testID?: string;
}

/** A search list row that can also be long-pressed (ListRow has no long-press). */
export function PlaceRow({
  title,
  subtitle,
  glyph,
  glyphColor,
  onPress,
  onLongPress,
  longPressLabel,
  accessibilityHint,
  placeholder = false,
  divider = false,
  testID,
}: PlaceRowProps) {
  const { colors, spacing, typography } = useTheme();
  const actions =
    onLongPress && longPressLabel ? [{ name: 'longpress', label: longPressLabel }] : [];

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityHint={accessibilityHint}
      accessibilityActions={actions}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'longpress') onLongPress?.();
      }}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        {
          gap: spacing.sm,
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs + spacing.xxs,
          borderTopColor: colors.border,
          borderTopWidth: divider ? StyleSheet.hairlineWidth : 0,
        },
        pressed ? { backgroundColor: colors.surfaceRaised } : null,
      ]}
    >
      {glyph ? <PlaceGlyph name={glyph} color={glyphColor ?? colors.textSecondary} /> : null}
      <View style={styles.texts}>
        <Text
          numberOfLines={2}
          style={[typography.body, { color: placeholder ? colors.textSecondary : colors.text }]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={2} style={[typography.caption, { color: colors.textSecondary }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  texts: { flex: 1, gap: 2 },
});
