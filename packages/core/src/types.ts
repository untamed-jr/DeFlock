/** A WGS84 coordinate. */
export type LatLng = { lat: number; lon: number };

/** Camera categories Sightroute knows about. */
export type CameraType = 'alpr' | 'speed' | 'red_light';

export const CAMERA_TYPES: readonly CameraType[] = ['alpr', 'speed', 'red_light'];

export interface Camera {
  /** Stable id, e.g. `osm-n123456`. */
  id: string;
  lat: number;
  lon: number;
  type: CameraType;
  /** Directions the camera faces, degrees clockwise from north (0..360). Absent when unknown. */
  directions?: number[];
  operator?: string;
  brand?: string;
}

export type Units = 'imperial' | 'metric';

export type ManeuverType =
  | 'depart'
  | 'arrive'
  | 'straight'
  | 'slight_left'
  | 'left'
  | 'sharp_left'
  | 'slight_right'
  | 'right'
  | 'sharp_right'
  | 'uturn'
  | 'merge'
  | 'ramp'
  | 'exit'
  | 'roundabout'
  | 'fork'
  | 'other';

export interface Maneuver {
  type: ManeuverType;
  instruction: string;
  verbalPre?: string;
  verbalPost?: string;
  streetNames: string[];
  beginShapeIndex: number;
  endShapeIndex: number;
  lengthMeters: number;
  timeSeconds: number;
}

export interface Route {
  id: string;
  shape: LatLng[];
  distanceMeters: number;
  durationSeconds: number;
  maneuvers: Maneuver[];
  summary: string;
}

export interface RouteRequest {
  origin: LatLng;
  /**
   * Direction of travel at the origin, degrees from north, when the driver is moving (a reroute).
   * The route then starts the way the car is going instead of with a U-turn. Leave it out when
   * unknown; values outside [0, 360) are ignored.
   */
  originHeading?: number;
  destination: LatLng;
  via?: LatLng[];
  excludeLocations?: LatLng[];
  alternates?: number;
  units?: Units;
}

export interface RouteProvider {
  route(req: RouteRequest, signal?: AbortSignal): Promise<Route[]>;
}

export interface Place {
  id: string;
  name: string;
  label: string;
  lat: number;
  lon: number;
  category?: string;
}
