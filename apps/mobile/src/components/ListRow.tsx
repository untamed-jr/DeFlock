import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { Icon, type IconName } from './Icon';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Short value shown on the right, e.g. the current choice. */
  value?: string;
  icon?: IconName;
  iconColor?: string;
  /** Makes the row a button. A chevron is shown unless `right` is given. */
  onPress?: () => void;
  /** `link` for rows that open a web page (shows an external icon). */
  kind?: 'navigate' | 'link' | 'action';
  /** Use the alert color for destructive actions. */
  destructive?: boolean;
  right?: ReactNode;
  accessibilityHint?: string;
  /** Draws a divider above the row (for rows after the first in a card). */
  divider?: boolean;
  testID?: string;
}

/** One row of a grouped list, at least 56 pt tall, growing with text size. */
export function ListRow({
  title,
  subtitle,
  value,
  icon,
  iconColor,
  onPress,
  kind = 'navigate',
  destructive = false,
  right,
  accessibilityHint,
  divider = false,
  testID,
}: ListRowProps) {
  const { colors, spacing, typography } = useTheme();
  const titleColor = destructive ? colors.alertText : colors.text;
  const trailing =
    right ??
    (onPress && kind !== 'action' ? (
      <Icon
        name={kind === 'link' ? 'external' : 'chevron-right'}
        color={colors.textSecondary}
        size={20}
      />
    ) : null);

  const content = (
    <>
      {icon ? <Icon name={icon} color={iconColor ?? colors.textSecondary} /> : null}
      <View style={styles.texts}>
        <Text style={[typography.body, { color: titleColor }]}>{title}</Text>
        {subtitle ? (
          <Text style={[typography.caption, { color: colors.textSecondary }]}>{subtitle}</Text>
        ) : null}
      </View>
      {value ? (
        <Text style={[typography.body, styles.value, { color: colors.textSecondary }]}>
          {value}
        </Text>
      ) : null}
      {trailing}
    </>
  );

  const rowStyle = [
    styles.row,
    {
      gap: spacing.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs + spacing.xxs,
      borderTopColor: colors.border,
      borderTopWidth: divider ? StyleSheet.hairlineWidth : 0,
    },
  ];

  if (!onPress) {
    return (
      <View style={rowStyle} accessible testID={testID}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={kind === 'link' ? 'link' : 'button'}
      accessibilityLabel={value ? `${title}, ${value}` : title}
      accessibilityHint={accessibilityHint ?? subtitle}
      testID={testID}
      style={({ pressed }) => [
        rowStyle,
        pressed ? { backgroundColor: colors.surfaceRaised } : null,
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  texts: { flex: 1, gap: 2 },
  value: { flexShrink: 1, textAlign: 'right' },
});
