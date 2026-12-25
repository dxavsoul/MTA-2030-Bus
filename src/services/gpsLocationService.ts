import { LatLngPoint, ObaStop } from '../types/transit';
import { RouteCatalogDefinition, ROUTE_CATALOG, MTA_DEPOTS } from '../data/nycMtaCache';

export interface GpsLocation {
  lat: number;
  lng: number;
  accuracy?: number;
  timestamp: number;
  name?: string;
  isSimulated?: boolean;
}

export type UserGpsLocation = GpsLocation;

export interface NearbyRouteMatch {
  routeDef: RouteCatalogDefinition;
  distanceMeters: number;
  distanceMiles: number;
  distanceFormatted: string;
  closestStop?: ObaStop;
  closestStopDistanceMeters?: number;
}

export interface GpsPreset {
  id: string;
  name: string;
  borough: string;
  lat: number;
  lng: number;
  description: string;
}

export const NYC_GPS_PRESETS: GpsPreset[] = [
  {
    id: 'queens-plaza',
    name: 'Queens Plaza / LIC',
    borough: 'Queens',
    lat: 40.7488,
    lng: -73.9385,
    description: 'Major transit hub with Q32, Q39, B62 connections',
  },
  {
    id: 'flushing-main',
    name: 'Flushing - Main St',
    borough: 'Queens',
    lat: 40.7596,
    lng: -73.8300,
    description: 'High-density corridor served by Q44-SBS, Q25, Q65',
  },
  {
    id: 'grand-ave-depot',
    name: 'Grand Ave Depot / Maspeth',
    borough: 'Queens / Brooklyn',
    lat: 40.7185,
    lng: -73.9212,
    description: 'Primary MTA command garage with B38, B62, B57',
  },
  {
    id: 'midtown-grand-central',
    name: 'Midtown - 42nd St / GCT',
    borough: 'Manhattan',
    lat: 40.7527,
    lng: -73.9772,
    description: 'Midtown cross-corridor with M34-SBS, Q32',
  },
  {
    id: 'downtown-brooklyn',
    name: 'Downtown Brooklyn / Barclays',
    borough: 'Brooklyn',
    lat: 40.6845,
    lng: -73.9780,
    description: 'Brooklyn nexus served by B41, B44-SBS, B38',
  },
  {
    id: 'casey-stengel',
    name: 'Casey Stengel Depot / Citi Field',
    borough: 'Queens',
    lat: 40.7565,
    lng: -73.8432,
    description: 'Home of Q44-SBS fleet and electric bus charging',
  },
];

/**
 * Calculates Great Circle Distance between two lat/lng coordinates in meters using the Haversine formula
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Formats distance into human-friendly string (e.g., "0.3 mi" or "350 ft" or "450 m")
 */
export function formatDistance(distanceMeters: number): string {
  const miles = distanceMeters * 0.000621371;
  if (miles < 0.1) {
    const feet = Math.round(distanceMeters * 3.28084);
    return `${feet} ft`;
  }
  return `${miles.toFixed(1)} mi (${Math.round(distanceMeters)}m)`;
}

/**
 * Finds all MTA bus routes in proximity to the specified GPS coordinate.
 * Evaluates distances to route shape coordinates and stops.
 */
export function findNearbyRoutes(
  userPos: LatLngPoint,
  catalog: RouteCatalogDefinition[] = ROUTE_CATALOG,
  maxRadiusMeters: number = 2500
): NearbyRouteMatch[] {
  const matches: NearbyRouteMatch[] = [];

  for (const def of catalog) {
    let minDistance = Infinity;
    let closestStop: ObaStop | undefined;
    let closestStopDist = Infinity;

    // Check distance to route shape points (both directions if separated one-way streets exist)
    const shapeSets = def.directionalShapePoints
      ? [def.directionalShapePoints['0'], def.directionalShapePoints['1']]
      : [def.shapePoints];
    for (const pts of shapeSets) {
      for (const pt of pts) {
        const d = calculateDistanceMeters(userPos.lat, userPos.lng, pt.lat, pt.lng);
        if (d < minDistance) {
          minDistance = d;
        }
      }
    }

    // Check distance to designated bus stops (both directions if defined)
    const stopSets = def.directionalStops
      ? [def.directionalStops['0'], def.directionalStops['1']]
      : [def.stops];
    for (const stops of stopSets) {
      for (const stop of stops) {
        const d = calculateDistanceMeters(userPos.lat, userPos.lng, stop.lat, stop.lon);
        if (d < minDistance) {
          minDistance = d;
        }
        if (d < closestStopDist) {
          closestStopDist = d;
          closestStop = stop;
        }
      }
    }

    if (minDistance <= maxRadiusMeters) {
      const miles = minDistance * 0.000621371;
      matches.push({
        routeDef: def,
        distanceMeters: Math.round(minDistance),
        distanceMiles: Number(miles.toFixed(2)),
        distanceFormatted: formatDistance(minDistance),
        closestStop,
        closestStopDistanceMeters: closestStopDist < Infinity ? Math.round(closestStopDist) : undefined,
      });
    }
  }

  // Sort by closest distance first
  return matches.sort((a, b) => a.distanceMeters - b.distanceMeters);
}

/**
 * Finds the nearest MTA bus depot to user's GPS coordinates
 */
export function findNearestDepot(userPos: LatLngPoint) {
  let nearest = MTA_DEPOTS[0];
  let minDistance = Infinity;

  for (const depot of MTA_DEPOTS) {
    const d = calculateDistanceMeters(
      userPos.lat,
      userPos.lng,
      depot.location.lat,
      depot.location.lng
    );
    if (d < minDistance) {
      minDistance = d;
      nearest = depot;
    }
  }

  return {
    depot: nearest,
    distanceMeters: Math.round(minDistance),
    distanceFormatted: formatDistance(minDistance),
  };
}
