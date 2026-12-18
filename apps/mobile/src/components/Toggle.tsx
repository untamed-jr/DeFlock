import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { Icon, type IconName } from './Icon';

export interface ToggleProps {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  description?: string;
  icon?: IconName;
  iconColor?: string;
  disabled?: boolean;
  /** Draws a divider above the row (for rows after the first in a card). */
  divider?: boolean;
  testID?: string;
}

/**
 * A labelled on/off row. The whole row is one accessible switch and one large
 * touch target; the visual Switch is hidden from screen readers.
 */
export function Toggle({
  label,
  value,
  onValueChange,
  description,
  icon,
  iconColor,
  disabled = false,
  divider = false,
  testID,
}: ToggleProps) {
  const { colors, spacing, typography } = useTheme();
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value, disabled }}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        {
          gap: spacing.sm,
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs + spacing.xxs,
          borderTopColor: colors.border,
          borderTopWidth: divider ? StyleSheet.hairlineWidth : 0,
          opacity: disabled ? 0.5 : 1,
        },
        pressed ? { backgroundColor: colors.surfaceRaised } : null,
      ]}
    >
      {icon ? <Icon name={icon} color={iconColor ?? colors.textSecondary} /> : null}
      <View style={styles.texts}>
        <Text style={[typography.body, { color: colors.text }]}>{label}</Text>
        {description ? (
          <Text style={[typography.caption, { color: colors.textSecondary }]}>{description}</Text>
        ) : null}
      </View>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Switch
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          trackColor={{ false: colors.border, true: colors.accent }}
          thumbColor="#FFFFFF"
          ios_backgroundColor={colors.border}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  texts: { flex: 1, gap: 2 },
});
