import { describe, expect, it, jest } from '@jest/globals';
import type { Camera, RouteCameraHit, ScoredRoute } from '@sightroute/core';
import { act, render, screen } from '@testing-library/react-native';
import type { FeatureCollection, LineString, Point } from 'geojson';

import { CameraLayer } from '../src/map/CameraLayer';
import { RouteLayer } from '../src/map/RouteLayer';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type MockProps = { children?: import('react').ReactNode; id?: string; [key: string]: unknown };

// MapLibre is native-only: sources and layers become views that keep their props.
jest.mock('@maplibre/maplibre-react-native', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const keep =
    (kind: string) =>
    ({ children, ...props }: MockProps) =>
      React.createElement(View, { ...props, testID: `${kind}-${props.id}` }, children);
  return { GeoJSONSource: keep('source'), Layer: keep('layer'), Images: () => null };
});

function route(id: string): ScoredRoute {
  return {
    id,
    shape: [
      { lat: 37.8, lon: -122.27 },
      { lat: 37.81, lon: -122.26 },
    ],
    distanceMeters: 1500,
    durationSeconds: 240,
    maneuvers: [],
    summary: '',
    hits: [],
    cameraCount: 0,
  };
}

const CAMERA: Camera = { id: 'osm-n1', lat: 37.805, lon: -122.265, type: 'alpr', directions: [] };
const HIT: RouteCameraHit = { camera: CAMERA, shapeIndex: 0, distanceAlongMeters: 700 };

function sourceData<G extends LineString | Point>(id: string) {
  return screen.getByTestId(`source-${id}`).props.data as FeatureCollection<G, { id: string }>;
}

describe('RouteLayer', () => {
  it('draws the selected route bold on top and the others as muted alternates', async () => {
    await render(<RouteLayer routes={[route('a'), route('b'), route('c')]} selectedId="b" />);

    const selected = sourceData<LineString>('routes-selected');
    expect(selected.features.map((f) => f.properties.id)).toEqual(['b']);
    expect(selected.features[0]!.geometry.coordinates).toEqual([
      [-122.27, 37.8],
      [-122.26, 37.81],
    ]);
    expect(sourceData<LineString>('routes-alternate').features.map((f) => f.properties.id)).toEqual(
      ['a', 'c'],
    );
    expect(screen.getByTestId('layer-routes-selected-casing')).toBeOnTheScreen();
    expect(screen.getByTestId('layer-routes-selected-line')).toBeOnTheScreen();
    expect(screen.getByTestId('layer-routes-alternate-line')).toBeOnTheScreen();
  });

  it('draws only alternates when nothing is selected yet', async () => {
    await render(<RouteLayer routes={[route('a'), route('b')]} />);
    expect(sourceData<LineString>('routes-selected').features).toEqual([]);
    expect(sourceData<LineString>('routes-alternate').features).toHaveLength(2);
  });

  it('marks the cameras on the selected route with the shared camera layer', async () => {
    await render(<RouteLayer routes={[route('a')]} selectedId="a" hits={[HIT]} />);
    const points = sourceData<Point>('route-cameras-points');
    expect(points.features.map((f) => f.properties.id)).toEqual(['osm-n1']);
    expect(points.features[0]!.geometry.coordinates).toEqual([CAMERA.lon, CAMERA.lat]);
  });

  it('draws no camera layer when the route passes no cameras', async () => {
    await render(<RouteLayer routes={[route('a')]} selectedId="a" hits={[]} />);
    expect(screen.queryByTestId('source-route-cameras-points')).toBeNull();
  });

  it('selects an alternate when its line is tapped', async () => {
    const onPressRoute = jest.fn();
    await render(
      <RouteLayer routes={[route('a'), route('b')]} selectedId="a" onPressRoute={onPressRoute} />,
    );
    const source = screen.getByTestId('source-routes-alternate');
    expect(source.props.hitbox).toEqual({ top: 12, bottom: 12, left: 12, right: 12 });
    const stopPropagation = jest.fn();
    await act(async () => {
      source.props.onPress({
        nativeEvent: { features: [{ properties: { id: 'b' } }] },
        stopPropagation,
      });
    });
    expect(onPressRoute).toHaveBeenCalledWith('b');
    expect(stopPropagation).toHaveBeenCalled();
  });
});

describe('CameraLayer', () => {
  it('rings the highlighted camera, and only that one', async () => {
    await render(<CameraLayer cameras={[CAMERA]} visibleTypes={['alpr']} highlightedId="osm-n1" />);
    const ring = screen.getByTestId('layer-cameras-highlight');
    expect(JSON.stringify(ring.props.filter)).toContain('osm-n1');
  });

  it('keeps the ring layer in place, matching nothing, when no camera is highlighted', async () => {
    await render(<CameraLayer cameras={[CAMERA]} visibleTypes={['alpr']} />);
    const filter = JSON.stringify(screen.getByTestId('layer-cameras-highlight').props.filter);
    expect(filter).toContain('["==",["get","id"],""]');
    expect(filter).not.toContain('osm-n1');
  });
});
