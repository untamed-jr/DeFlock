import type { ManeuverType } from '@sightroute/core';
import type { ReactElement } from 'react';
import Svg, { Circle, G, Line, Path, Polyline } from 'react-native-svg';

/**
 * Turn arrows for the guidance banner, drawn on a 24×24 grid in the same line style as
 * `components/Icon`. Decorative: the banner carries the accessibility label.
 */
type Shape =
  'straight' | 'slight' | 'turn' | 'sharp' | 'uturn' | 'merge' | 'fork' | 'roundabout' | 'arrive';

/** All shapes are drawn turning right; left turns are mirrored. */
const shapes: Record<Shape, ReactElement> = {
  straight: (
    <>
      <Line x1={12} y1={20} x2={12} y2={4.5} />
      <Polyline points="6.5,10 12,4.5 17.5,10" />
    </>
  ),
  slight: (
    <>
      <Path d="M9 20v-6.5L16.5 6" />
      <Polyline points="9.5,6 16.5,6 16.5,13" />
    </>
  ),
  turn: (
    <>
      <Path d="M7 20v-8a3 3 0 0 1 3-3h9" />
      <Polyline points="14.5,4.5 19,9 14.5,13.5" />
    </>
  ),
  sharp: (
    <>
      <Path d="M8 20V6l9 9.5" />
      <Polyline points="17,9 17,15.5 10.5,15.5" />
    </>
  ),
  uturn: (
    <>
      <Path d="M7 20V9.5a4.5 4.5 0 0 1 9 0V17" />
      <Polyline points="11.5,13 16,17.5 20.5,13" />
    </>
  ),
  merge: (
    <>
      <Path d="M18 20l-6-7.5V4.5" />
      <Line x1={6} y1={20} x2={10.2} y2={14.8} />
      <Polyline points="7,9.5 12,4.5 17,9.5" />
    </>
  ),
  fork: (
    <>
      <Path d="M12 20v-6.5L17.5 6" />
      <Line x1={12} y1={13.5} x2={7} y2={7.5} />
      <Polyline points="11.5,6 17.5,6 17.5,12" />
    </>
  ),
  roundabout: (
    <>
      <Circle cx={11} cy={11} r={4.5} />
      <Line x1={11} y1={20.5} x2={11} y2={15.5} />
      <Line x1={14.2} y1={7.8} x2={19.5} y2={3.5} />
      <Polyline points="14.5,3.5 19.5,3.5 19.5,8.5" />
    </>
  ),
  arrive: (
    <>
      <Path d="M12 21.5s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11z" />
      <Circle cx={12} cy={10.5} r={2.3} />
    </>
  ),
};

const byType: Record<ManeuverType, { shape: Shape; mirror?: boolean }> = {
  depart: { shape: 'straight' },
  straight: { shape: 'straight' },
  other: { shape: 'straight' },
  arrive: { shape: 'arrive' },
  slight_right: { shape: 'slight' },
  right: { shape: 'turn' },
  sharp_right: { shape: 'sharp' },
  slight_left: { shape: 'slight', mirror: true },
  left: { shape: 'turn', mirror: true },
  sharp_left: { shape: 'sharp', mirror: true },
  // US traffic keeps right, so a U-turn goes left.
  uturn: { shape: 'uturn', mirror: true },
  merge: { shape: 'merge' },
  ramp: { shape: 'slight' },
  exit: { shape: 'slight' },
  roundabout: { shape: 'roundabout' },
  fork: { shape: 'fork' },
};

export interface ManeuverIconProps {
  type: ManeuverType;
  color: string;
  /** Width and height in points. Default 48. */
  size?: number;
}

export function ManeuverIcon({ type, color, size = 48 }: ManeuverIconProps) {
  const { shape, mirror } = byType[type];
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {mirror ? <G transform="translate(24 0) scale(-1 1)">{shapes[shape]}</G> : shapes[shape]}
    </Svg>
  );
}
