import type { Camera as TrafficCamera, CameraType, LatLng, Route } from '@sightroute/core';
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  type LngLat,
  type LngLatBounds,
  type ViewStateChangeEvent,
} from '@maplibre/maplibre-react-native';
import { memo, useCallback, useMemo } from 'react';
import { StyleSheet, type NativeSyntheticEvent } from 'react-native';

import { cameraColors, palette, type ColorScheme } from '../theme/tokens';

/** OpenFreeMap styles (plan, Global Constraints). */
export const MAP_STYLE_URLS: Record<ColorScheme, string> = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};

/** The contiguous United States, shown until the first fix arrives. */
const US_BOUNDS: LngLatBounds = [-124.8, 24.5, -66.9, 49.4];

const FOLLOW_PITCH = 50;
/** Closer in town, further out at speed so more road is visible. */
const FOLLOW_ZOOM_TOWN = 17;
const FOLLOW_ZOOM_HIGHWAY = 15.5;
const HIGHWAY_SPEED_MPS = 20;

export interface NavMapProps {
  scheme: ColorScheme;
  /** The route line, if navigating. */
  route?: Route;
  /** Where to draw the driver: the position snapped to the route, or the raw fix. */
  position?: LatLng;
  /** Course over ground, degrees from north. The map turns so this points up. */
  heading?: number;
  speedMps?: number;
  /** Cameras to draw (already filtered to the types and area of interest). */
  cameras: readonly TrafficCamera[];
  /** The camera being alerted, drawn larger. */
  highlightedCameraId?: string;
  /** True: the map follows the driver, course-up and tilted. False: the user is looking around. */
  following: boolean;
  /** The user moved the map by hand. */
  onUserPan: () => void;
  /** Space covered by the banner and trip bar, so the driver sits in the visible part. */
  padding?: { top?: number; bottom?: number };
}

function toLngLat(p: LatLng): LngLat {
  return [p.lon, p.lat];
}

function routeBounds(route: Route): LngLatBounds | undefined {
  if (route.shape.length === 0) return undefined;
  let west = 180;
  let south = 90;
  let east = -180;
  let north = -90;
  for (const p of route.shape) {
    west = Math.min(west, p.lon);
    east = Math.max(east, p.lon);
    south = Math.min(south, p.lat);
    north = Math.max(north, p.lat);
  }
  return [west, south, east, north];
}

const colorByType = [
  'match',
  ['get', 'type'],
  'alpr',
  cameraColors.alpr,
  'speed',
  cameraColors.speed,
  cameraColors.red_light,
] satisfies ['match', ['get', string], CameraType, string, CameraType, string, string];

/**
 * The trip map: follows the driver course-up with a tilted camera, and draws the route line,
 * nearby cameras and the driver's position. The camera is driven from the trip's own fixes, so
 * the map never starts a second location stream.
 */
export const NavMap = memo(function NavMap({
  scheme,
  route,
  position,
  heading,
  speedMps,
  cameras,
  highlightedCameraId,
  following,
  onUserPan,
  padding,
}: NavMapProps) {
  const routeData = useMemo<GeoJSON.Feature<GeoJSON.LineString> | null>(
    () =>
      route && route.shape.length > 1
        ? {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: route.shape.map(toLngLat) },
          }
        : null,
    [route],
  );

  const cameraData = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(
    () => ({
      type: 'FeatureCollection',
      features: cameras.map((c) => ({
        type: 'Feature',
        id: c.id,
        properties: { type: c.type, active: c.id === highlightedCameraId ? 1 : 0 },
        geometry: { type: 'Point', coordinates: [c.lon, c.lat] },
      })),
    }),
    [cameras, highlightedCameraId],
  );

  const puckData = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(
    () => ({
      type: 'FeatureCollection',
      features: position
        ? [
            {
              type: 'Feature',
              properties: {},
              geometry: { type: 'Point', coordinates: toLngLat(position) },
            },
          ]
        : [],
    }),
    [position],
  );

  const initialViewState = useMemo(() => {
    const bounds = route ? routeBounds(route) : undefined;
    return { bounds: bounds ?? US_BOUNDS, padding: { top: 80, right: 40, bottom: 80, left: 40 } };
    // Only the first route matters: this is the view before the first fix.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRegionChange = useCallback(
    (event: NativeSyntheticEvent<ViewStateChangeEvent>) => {
      if (event.nativeEvent.userInteraction) onUserPan();
    },
    [onUserPan],
  );

  const follow =
    following && position
      ? {
          center: toLngLat(position),
          bearing: heading ?? 0,
          pitch: FOLLOW_PITCH,
          zoom:
            speedMps !== undefined && speedMps >= HIGHWAY_SPEED_MPS
              ? FOLLOW_ZOOM_HIGHWAY
              : FOLLOW_ZOOM_TOWN,
          padding: { top: padding?.top ?? 0, bottom: padding?.bottom ?? 0 },
          // Fixes arrive about once a second: glide from one to the next.
          duration: 1000,
          easing: 'linear' as const,
        }
      : {};

  return (
    <Map
      style={styles.fill}
      mapStyle={MAP_STYLE_URLS[scheme]}
      compass={false}
      logo={false}
      scaleBar={false}
      attribution
      attributionPosition={{ bottom: (padding?.bottom ?? 0) + 8, left: 8 }}
      onRegionWillChange={handleRegionChange}
      testID="nav-map"
    >
      <Camera initialViewState={initialViewState} {...follow} />

      {routeData ? (
        <GeoJSONSource id="trip-route" data={routeData}>
          <Layer
            id="trip-route-casing"
            type="line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': palette.white, 'line-width': 11, 'line-opacity': 0.9 }}
          />
          <Layer
            id="trip-route-line"
            type="line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': palette.accent, 'line-width': 7 }}
          />
        </GeoJSONSource>
      ) : null}

      <GeoJSONSource id="trip-cameras" data={cameraData}>
        <Layer
          id="trip-cameras-dot"
          type="circle"
          paint={{
            'circle-color': colorByType,
            'circle-radius': ['case', ['==', ['get', 'active'], 1], 13, 8],
            'circle-stroke-color': palette.white,
            'circle-stroke-width': ['case', ['==', ['get', 'active'], 1], 4, 2],
            'circle-pitch-alignment': 'map',
          }}
        />
      </GeoJSONSource>

      <GeoJSONSource id="trip-puck" data={puckData}>
        <Layer
          id="trip-puck-halo"
          type="circle"
          paint={{
            'circle-color': palette.accent,
            'circle-opacity': 0.25,
            'circle-radius': 20,
            'circle-pitch-alignment': 'map',
          }}
        />
        <Layer
          id="trip-puck-dot"
          type="circle"
          paint={{
            'circle-color': palette.accent,
            'circle-radius': 9,
            'circle-stroke-color': palette.white,
            'circle-stroke-width': 3,
            'circle-pitch-alignment': 'map',
          }}
        />
      </GeoJSONSource>
    </Map>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
