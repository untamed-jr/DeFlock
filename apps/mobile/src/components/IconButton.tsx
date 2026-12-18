import { Pressable, StyleSheet, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { Icon, type IconName } from './Icon';

export interface IconButtonProps {
  icon: IconName;
  /** Required: icon-only controls must say what they do. */
  accessibilityLabel: string;
  onPress: () => void;
  accessibilityHint?: string;
  /** `floating` sits on the map with a surface fill and shadow; `plain` has no fill. */
  variant?: 'floating' | 'plain' | 'accent';
  /** Diameter in points; never below the 44 pt minimum. Default 52 for floating, 44 for plain. */
  size?: number;
  /** For toggles such as mute. */
  selected?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  testID?: string;
}

export function IconButton({
  icon,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  variant = 'plain',
  size,
  selected,
  disabled = false,
  style,
  testID,
}: IconButtonProps) {
  const { colors, minTouchTarget } = useTheme();
  const diameter = Math.max(minTouchTarget, size ?? (variant === 'plain' ? 44 : 52));
  const background =
    variant === 'accent' ? colors.accent : variant === 'floating' ? colors.surface : 'transparent';
  const foreground = variant === 'accent' ? colors.onAccent : colors.text;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{
        disabled,
        ...(selected === undefined ? {} : { selected }),
      }}
      hitSlop={4}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        {
          width: diameter,
          height: diameter,
          borderRadius: diameter / 2,
          backgroundColor: pressed && variant === 'plain' ? colors.surface : background,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
        variant !== 'plain' ? styles.shadow : null,
        style,
      ]}
    >
      <Icon name={icon} color={foreground} size={Math.round(diameter * 0.46)} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  shadow: {
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
});
