import {
  Camera,
  GeoJSONSource,
  Layer,
  Map as MapView,
  type CameraProps,
  type LngLatBounds,
} from '@maplibre/maplibre-react-native';
import type { LatLng, Place, RouteCameraHit, ScoredRoute } from '@sightroute/core';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { routingStrings } from '../i18n/routing';
import { useTheme } from '../theme/useTheme';

/** OpenFreeMap styles (Global Constraints). */
export const MAP_STYLE_URLS = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const;

export interface RoutePreviewMapProps {
  routes: ScoredRoute[];
  selectedId?: string;
  /** Cameras on the selected route (every alert type), drawn highlighted. */
  cameraHits: RouteCameraHit[];
  destination: Place;
  onSelectRoute: (id: string) => void;
  /** Map area covered by other UI, in points: routes are framed inside the rest. */
  insets: { top: number; bottom: number; left: number; right: number };
}

type LineFeature = GeoJSON.Feature<GeoJSON.LineString, { id: string; selected: boolean }>;

function coords(p: LatLng): [number, number] {
  return [p.lon, p.lat];
}

/** West, south, east, north around every route and the destination. */
export function boundsOf(routes: ScoredRoute[], destination: LatLng): LngLatBounds {
  let west = destination.lon;
  let east = destination.lon;
  let south = destination.lat;
  let north = destination.lat;
  for (const route of routes) {
    for (const p of route.shape) {
      if (p.lon < west) west = p.lon;
      if (p.lon > east) east = p.lon;
      if (p.lat < south) south = p.lat;
      if (p.lat > north) north = p.lat;
    }
  }
  return [west, south, east, north];
}

/** Of the route lines under a tap, the one to select: an unselected one if there is one. */
export function pickTappedRoute(
  features: readonly GeoJSON.Feature[],
  selectedId: string | undefined,
): string | undefined {
  const ids = features
    .map((f) => f.properties?.id as unknown)
    .filter((id): id is string => typeof id === 'string');
  return ids.find((id) => id !== selectedId) ?? ids[0];
}

/**
 * The route preview map: every route, the selected one bold in the accent color over muted
 * alternates, the cameras on the selected route highlighted, and the destination. Tapping a line
 * selects that route.
 */
export function RoutePreviewMap({
  routes,
  selectedId,
  cameraHits,
  destination,
  onSelectRoute,
  insets,
}: RoutePreviewMapProps) {
  const { scheme, colors, spacing, typography } = useTheme();

  const lines = useMemo<GeoJSON.FeatureCollection<GeoJSON.LineString>>(() => {
    // Selected last, so it draws on top where routes share a road.
    const ordered = [...routes].sort(
      (a, b) => Number(a.id === selectedId) - Number(b.id === selectedId),
    );
    return {
      type: 'FeatureCollection',
      features: ordered.map((r): LineFeature => ({
        type: 'Feature',
        id: r.id,
        properties: { id: r.id, selected: r.id === selectedId },
        geometry: { type: 'LineString', coordinates: r.shape.map(coords) },
      })),
    };
  }, [routes, selectedId]);

  const cameras = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(
    () => ({
      type: 'FeatureCollection',
      features: cameraHits.map((h) => ({
        type: 'Feature',
        id: h.camera.id,
        properties: { type: h.camera.type },
        geometry: { type: 'Point', coordinates: coords(h.camera) },
      })),
    }),
    [cameraHits],
  );

  const endpoints = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(() => {
    const selected = routes.find((r) => r.id === selectedId) ?? routes[0];
    const start = selected?.shape[0];
    const features: GeoJSON.Feature<GeoJSON.Point>[] = [
      {
        type: 'Feature',
        properties: { kind: 'destination' },
        geometry: { type: 'Point', coordinates: coords(destination) },
      },
    ];
    if (start) {
      features.push({
        type: 'Feature',
        properties: { kind: 'origin' },
        geometry: { type: 'Point', coordinates: coords(start) },
      });
    }
    return { type: 'FeatureCollection', features };
  }, [routes, selectedId, destination]);

  // Frame the routes only when they or the free map area change, not on every render, so the
  // map doesn't jump back while the user is panning.
  const { top, bottom, left, right } = insets;
  const cameraStop = useMemo<CameraProps>(() => {
    const padding = {
      top: top + spacing.md,
      bottom: bottom + spacing.md,
      left: left + spacing.md,
      right: right + spacing.md,
    };
    return routes.length > 0
      ? { bounds: boundsOf(routes, destination), padding, duration: 600, easing: 'ease' }
      : { center: coords(destination), zoom: 13, padding, duration: 600, easing: 'ease' };
  }, [routes, destination, top, bottom, left, right, spacing.md]);

  const muted = scheme === 'dark' ? '#5E6B79' : '#9AA6B2';
  const casing = scheme === 'dark' ? '#0B0F14' : '#FFFFFF';

  return (
    <View style={styles.fill} accessibilityLabel={routingStrings.route.mapLabel}>
      <MapView
        style={styles.fill}
        mapStyle={MAP_STYLE_URLS[scheme]}
        logo={false}
        compass={false}
        attributionPosition={{ bottom: insets.bottom + 4, right: insets.right + 4 }}
      >
        <Camera {...cameraStop} />

        <GeoJSONSource
          id="route-preview-lines"
          data={lines}
          hitbox={{ top: 12, bottom: 12, left: 12, right: 12 }}
          onPress={(event) => {
            const id = pickTappedRoute(event.nativeEvent.features, selectedId);
            if (id) onSelectRoute(id);
          }}
        >
          <Layer
            type="line"
            id="route-preview-alternates"
            filter={['==', ['get', 'selected'], false]}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': muted, 'line-width': 6, 'line-opacity': 0.9 }}
          />
          <Layer
            type="line"
            id="route-preview-selected-casing"
            filter={['==', ['get', 'selected'], true]}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': casing, 'line-width': 11 }}
          />
          <Layer
            type="line"
            id="route-preview-selected"
            filter={['==', ['get', 'selected'], true]}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': colors.accent, 'line-width': 7 }}
          />
        </GeoJSONSource>

        <GeoJSONSource id="route-preview-cameras" data={cameras}>
          <Layer
            type="circle"
            id="route-preview-camera-dots"
            paint={{
              'circle-radius': 7,
              'circle-color': [
                'match',
                ['get', 'type'],
                'speed',
                colors.camera.speed,
                'red_light',
                colors.camera.red_light,
                colors.camera.alpr,
              ],
              'circle-stroke-width': 2.5,
              'circle-stroke-color': casing,
            }}
          />
        </GeoJSONSource>

        <GeoJSONSource id="route-preview-endpoints" data={endpoints}>
          <Layer
            type="circle"
            id="route-preview-endpoint-dots"
            paint={{
              'circle-radius': ['match', ['get', 'kind'], 'destination', 9, 6],
              'circle-color': ['match', ['get', 'kind'], 'destination', colors.text, casing],
              'circle-stroke-width': 3,
              'circle-stroke-color': [
                'match',
                ['get', 'kind'],
                'destination',
                casing,
                colors.accent,
              ],
            }}
          />
        </GeoJSONSource>
      </MapView>

      {/* OSM attribution stays readable and clear of the panel (Global Constraints). */}
      <View
        pointerEvents="none"
        style={[
          styles.attribution,
          {
            left: insets.left + spacing.xs,
            bottom: insets.bottom + spacing.xxs,
            paddingHorizontal: spacing.xxs + 2,
            backgroundColor:
              scheme === 'dark' ? 'rgba(11, 15, 20, 0.7)' : 'rgba(255, 255, 255, 0.8)',
          },
        ]}
      >
        <Text style={[typography.caption, styles.attributionText, { color: colors.text }]}>
          {routingStrings.route.attribution}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  attribution: { position: 'absolute', borderRadius: 6 },
  attributionText: { fontSize: 11, lineHeight: 16 },
});
