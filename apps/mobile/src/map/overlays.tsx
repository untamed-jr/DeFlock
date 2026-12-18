import type { Units } from '@sightroute/core';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { mapStrings } from '../i18n/map';
import { useTheme } from '../theme/useTheme';

const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

const shadow = {
  shadowColor: '#000000',
  shadowOpacity: 0.22,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 5,
} as const;

/** The floating search field. It is a button that opens the search screen. */
export function SearchBar({ onPress }: { onPress: () => void }) {
  const { colors, radius, spacing, typography, minTouchTarget } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="search"
      accessibilityLabel={mapStrings.searchLabel}
      accessibilityHint={mapStrings.searchHint}
      testID="map-search"
      style={({ pressed }) => [
        styles.search,
        shadow,
        {
          minHeight: Math.max(minTouchTarget, 52),
          borderRadius: radius.pill,
          backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
          paddingHorizontal: spacing.sm + 2,
          gap: spacing.xs + 2,
        },
      ]}
    >
      <Icon name="search" color={colors.textSecondary} size={22} />
      <Text
        style={[typography.body, styles.flex, { color: colors.textSecondary }]}
        numberOfLines={1}
      >
        {mapStrings.searchPlaceholder}
      </Text>
    </Pressable>
  );
}

/** "12 cameras within 1 mile", as a compact pill. */
export function NearbyBadge({ count, units }: { count: number; units: Units }) {
  const { colors, radius, spacing, typography } = useTheme();
  const label = mapStrings.nearby(count, units);
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
      testID="nearby-badge"
      style={[
        styles.badge,
        shadow,
        {
          backgroundColor: colors.surface,
          borderRadius: radius.pill,
          paddingHorizontal: spacing.sm - 4,
          paddingVertical: spacing.xs - 2,
          gap: spacing.xxs + 2,
        },
      ]}
    >
      <Icon
        name="camera-alpr"
        color={count > 0 ? colors.camera.alpr : colors.textSecondary}
        size={18}
      />
      <Text style={[typography.bodyStrong, { color: colors.text }]}>
        {mapStrings.nearbyShort(count)}
      </Text>
      <Text style={[typography.caption, { color: colors.textSecondary }]}>
        {units === 'metric' ? '1.6 km' : '1 mi'}
      </Text>
    </View>
  );
}

/** Shown when location is off: the map still works, centered on the US. */
export function LocationBanner({ onEnable }: { onEnable: () => void }) {
  const { colors, radius, spacing, typography } = useTheme();
  const s = mapStrings.locationOff;
  return (
    <View
      testID="location-banner"
      style={[
        styles.banner,
        shadow,
        {
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          padding: spacing.sm,
          gap: spacing.sm,
        },
      ]}
    >
      <View style={styles.flex} accessible accessibilityLabel={`${s.title}. ${s.body}`}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{s.title}</Text>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>{s.body}</Text>
      </View>
      <Button
        label={s.action}
        accessibilityHint={s.actionHint}
        onPress={onEnable}
        variant="secondary"
        style={styles.bannerButton}
      />
    </View>
  );
}

/** Required OSM attribution, readable on both map themes. */
export function Attribution() {
  const { colors, typography } = useTheme();
  return (
    <Pressable
      onPress={() => Linking.openURL(OSM_COPYRIGHT_URL).catch(() => undefined)}
      accessibilityRole="link"
      accessibilityLabel={mapStrings.attribution}
      accessibilityHint={mapStrings.attributionHint}
      hitSlop={8}
      testID="map-attribution"
      style={[styles.attribution, { backgroundColor: colors.surface }]}
    >
      <Text style={[typography.caption, styles.attributionText, { color: colors.textSecondary }]}>
        {mapStrings.attribution}
      </Text>
    </Pressable>
  );
}

/** The Drive button: the one prominent action on the map. */
export function DriveButton({ onPress }: { onPress: () => void }) {
  const { colors, radius, spacing, typography, minTouchTarget } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={mapStrings.drive}
      accessibilityHint={mapStrings.driveHint}
      testID="map-drive"
      style={({ pressed }) => [
        styles.drive,
        shadow,
        {
          minHeight: Math.max(minTouchTarget, 56),
          borderRadius: radius.pill,
          backgroundColor: colors.accent,
          paddingHorizontal: spacing.md - 2,
          gap: spacing.xs,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <Icon name="drive" color={colors.onAccent} size={24} />
      <Text style={[typography.label, { color: colors.onAccent }]}>{mapStrings.drive}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  search: { flexDirection: 'row', alignItems: 'center' },
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end' },
  banner: { flexDirection: 'row', alignItems: 'center' },
  bannerButton: { paddingHorizontal: 16 },
  attribution: {
    alignSelf: 'flex-start',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    opacity: 0.9,
  },
  attributionText: { fontSize: 11, lineHeight: 14 },
  drive: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
