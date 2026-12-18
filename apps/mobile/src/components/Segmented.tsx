import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/useTheme';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

export interface SegmentedProps<T extends string | number> {
  /** Group label, shown above the options and announced with each one. */
  label: string;
  description?: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  divider?: boolean;
  testID?: string;
}

/**
 * A single choice from 2–4 options, exposed to screen readers as radio buttons.
 * Labels use the bold 19 pt style so white on the accent meets AA contrast.
 */
export function Segmented<T extends string | number>({
  label,
  description,
  options,
  value,
  onChange,
  divider = false,
  testID,
}: SegmentedProps<T>) {
  const { colors, radius, spacing, typography, minTouchTarget } = useTheme();
  return (
    <View
      testID={testID}
      style={{
        gap: spacing.xs,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs + spacing.xxs,
        borderTopColor: colors.border,
        borderTopWidth: divider ? StyleSheet.hairlineWidth : 0,
      }}
    >
      <View style={styles.texts}>
        <Text style={[typography.body, { color: colors.text }]}>{label}</Text>
        {description ? (
          <Text style={[typography.caption, { color: colors.textSecondary }]}>{description}</Text>
        ) : null}
      </View>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        style={[
          styles.track,
          { backgroundColor: colors.background, borderRadius: radius.md, padding: spacing.xxs },
        ]}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={String(option.value)}
              onPress={() => onChange(option.value)}
              accessibilityRole="radio"
              accessibilityLabel={`${label}: ${option.label}`}
              accessibilityState={{ checked: selected }}
              style={[
                styles.option,
                {
                  minHeight: minTouchTarget,
                  borderRadius: radius.md - spacing.xxs,
                  paddingHorizontal: spacing.xs,
                  backgroundColor: selected ? colors.accent : 'transparent',
                },
              ]}
            >
              <Text
                style={[
                  typography.label,
                  styles.optionText,
                  { color: selected ? colors.onAccent : colors.text },
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  texts: { gap: 2 },
  track: { flexDirection: 'row', flexWrap: 'wrap' },
  option: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 88,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: { textAlign: 'center' },
});
