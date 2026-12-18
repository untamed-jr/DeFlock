import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { strings } from '../i18n';
import type { CameraDataStatusInfo } from '../state/cameraData';
import { useTheme } from '../theme/useTheme';
import { Button } from './Button';
import { Icon } from './Icon';

export type CameraDataStatusRowProps = CameraDataStatusInfo;

const DAY_MS = 24 * 60 * 60 * 1000;

/** "Updated today / yesterday / N days ago" from an ISO timestamp, or undefined if unparseable. */
export function formatUpdatedAgo(
  generatedAt: string,
  now: number = Date.now(),
): string | undefined {
  const time = Date.parse(generatedAt);
  if (Number.isNaN(time)) return undefined;
  const days = Math.max(0, Math.floor((now - time) / DAY_MS));
  if (days === 0) return strings.cameraData.updatedToday;
  if (days === 1) return strings.cameraData.updatedYesterday;
  return strings.cameraData.updatedDaysAgo(days);
}

/**
 * Settings row for the camera dataset: "Updated 2 days ago · 48,212 cameras · Refresh".
 * Presentational only; the data loader supplies the props.
 */
export function CameraDataStatusRow({
  status,
  generatedAt,
  count,
  onRefresh,
}: CameraDataStatusRowProps) {
  const { colors, spacing, typography } = useTheme();
  const c = strings.cameraData;

  const parts: string[] = [];
  if (status === 'loading') parts.push(c.loading);
  else if (status === 'error') parts.push(c.error);
  else if (status === 'bundled') parts.push(c.bundled);
  else if (generatedAt) {
    const ago = formatUpdatedAgo(generatedAt);
    if (ago) parts.push(ago);
  }
  if (count !== undefined && status !== 'loading') parts.push(c.count(count));
  const summary = parts.join(' · ');

  return (
    <View style={[styles.row, { gap: spacing.sm, padding: spacing.sm }]}>
      <View
        style={[styles.texts, { gap: 2 }]}
        accessible
        accessibilityLabel={`${c.title}. ${summary}. ${c.source}`}
      >
        <View style={[styles.titleRow, { gap: spacing.xs }]}>
          <Icon
            name={status === 'error' ? 'info' : 'check'}
            color={status === 'error' ? colors.alertText : colors.accentText}
            size={20}
          />
          <Text style={[typography.body, { color: colors.text }]}>{c.title}</Text>
        </View>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>{summary}</Text>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>{c.source}</Text>
      </View>
      {status === 'loading' ? (
        <ActivityIndicator color={colors.accentText} accessibilityLabel={c.loading} />
      ) : onRefresh ? (
        <Button
          label={c.refresh}
          accessibilityHint={c.refreshHint}
          onPress={onRefresh}
          variant="ghost"
          style={styles.button}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  texts: { flex: 1, minWidth: 180 },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  button: { paddingHorizontal: 12 },
});
