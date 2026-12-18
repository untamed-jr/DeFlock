import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/useTheme';

export interface CardProps {
  children: ReactNode;
  /** Optional heading shown above the card, announced as a header. */
  title?: string;
  /** Remove inner padding, e.g. for a list of rows. */
  flush?: boolean;
  style?: ViewStyle;
  testID?: string;
}

/** A rounded surface that groups related content. */
export function Card({ children, title, flush = false, style, testID }: CardProps) {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <View style={{ gap: spacing.xs }} testID={testID}>
      {title ? (
        <Text
          accessibilityRole="header"
          style={[
            typography.overline,
            {
              color: colors.textSecondary,
              paddingHorizontal: spacing.xxs,
              textTransform: 'uppercase',
            },
          ]}
        >
          {title}
        </Text>
      ) : null}
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radius.md,
            padding: flush ? 0 : spacing.sm,
          },
          style,
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
});
