import * as d3 from 'd3';
import { SiriVehicleActivity } from '../types/transit';

export interface BusPoint {
  vehicleRef: string;
  routeId: string;
  shortName: string;
  lat: number;
  lng: number;
  speedMph: number;
  borough: 'Manhattan' | 'Brooklyn' | 'Queens' | 'Bronx' | 'Staten Island' | 'Other';
  occupancyPercent?: number;
}

export interface CongestionBottleneck {
  id: string;
  corridorName: string;
  borough: 'Manhattan' | 'Brooklyn' | 'Queens' | 'Bronx';
  lat: number;
  lng: number;
  busCount: number;
  avgSpeedMph: number;
  severity: 'SEVERE' | 'HIGH' | 'MODERATE';
  dominantRoute: string;
  affectedRoutes: string[];
}

/**
 * Extracts and categorizes active buses with borough detection
 */
export function extractBusPoints(
  activities: SiriVehicleActivity[],
  boroughFilter: 'ALL' | 'MANHATTAN' | 'BROOKLYN' | 'QUEENS' | 'MANHATTAN_BROOKLYN' = 'ALL'
): BusPoint[] {
  const points: BusPoint[] = [];

  for (const act of activities) {
    const mvj = act.MonitoredVehicleJourney;
    if (!mvj?.VehicleLocation?.Latitude || !mvj?.VehicleLocation?.Longitude) continue;

    const lat = mvj.VehicleLocation.Latitude;
    const lng = mvj.VehicleLocation.Longitude;
    const lineName = (mvj.PublishedLineName || mvj.LineRef || '').toUpperCase();
    const metaBorough = mvj.Extensions?.OperationalMeta?.Borough;

    // Detect borough based on line prefix or coordinate bounding
    let borough: BusPoint['borough'] = 'Other';
    if (metaBorough === 'Manhattan' || lineName.startsWith('M')) {
      borough = 'Manhattan';
    } else if (metaBorough === 'Brooklyn' || lineName.startsWith('B')) {
      borough = 'Brooklyn';
    } else if (metaBorough === 'Queens' || lineName.startsWith('Q')) {
      borough = 'Queens';
    } else if (lng < -73.97 && lat > 40.70 && lat < 40.83) {
      borough = 'Manhattan';
    } else if (lat < 40.73 && lng > -74.02 && lng < -73.88) {
      borough = 'Brooklyn';
    } else if (lat > 40.68 && lng > -73.92) {
      borough = 'Queens';
    }

    // Filter check
    if (boroughFilter === 'MANHATTAN' && borough !== 'Manhattan') continue;
    if (boroughFilter === 'BROOKLYN' && borough !== 'Brooklyn') continue;
    if (boroughFilter === 'QUEENS' && borough !== 'Queens') continue;
    if (
      boroughFilter === 'MANHATTAN_BROOKLYN' &&
      borough !== 'Manhattan' &&
      borough !== 'Brooklyn'
    ) {
      continue;
    }

    const speed = mvj.Extensions?.OperationalMeta?.SpeedMph ?? 14;
    const occupancy = mvj.Extensions?.Capacities?.OccupancyPercent;

    points.push({
      vehicleRef: mvj.VehicleRef,
      routeId: mvj.LineRef,
      shortName: mvj.PublishedLineName || mvj.LineRef.replace('MTA NYCT_', ''),
      lat,
      lng,
      speedMph: speed,
      borough,
      occupancyPercent: occupancy,
    });
  }

  return points;
}

/**
 * Identifies real-time traffic and transit bottlenecks by clustering nearby slow buses
 */
export function identifyCongestionBottlenecks(
  busPoints: BusPoint[],
  maxDistanceMeters: number = 750,
  speedThresholdMph: number = 11
): CongestionBottleneck[] {
  const bottlenecks: CongestionBottleneck[] = [];
  const visited = new Set<string>();

  for (let i = 0; i < busPoints.length; i++) {
    const p1 = busPoints[i];
    if (visited.has(p1.vehicleRef)) continue;

    // Look for cluster of slow or crowded buses
    const cluster: BusPoint[] = [p1];

    for (let j = i + 1; j < busPoints.length; j++) {
      const p2 = busPoints[j];
      if (visited.has(p2.vehicleRef)) continue;

      // Approximate distance in meters
      const dLat = (p2.lat - p1.lat) * 111139;
      const dLng = (p2.lng - p1.lng) * 85000;
      const dist = Math.hypot(dLat, dLng);

      if (dist <= maxDistanceMeters) {
        cluster.push(p2);
      }
    }

    // A bottleneck is identified if multiple buses cluster with low average speed
    if (cluster.length >= 2) {
      const avgSpeed = cluster.reduce((sum, b) => sum + b.speedMph, 0) / cluster.length;

      if (avgSpeed <= speedThresholdMph) {
        cluster.forEach((b) => visited.add(b.vehicleRef));

        const avgLat = cluster.reduce((sum, b) => sum + b.lat, 0) / cluster.length;
        const avgLng = cluster.reduce((sum, b) => sum + b.lng, 0) / cluster.length;

        // Group route names
        const routeSet = new Set(cluster.map((b) => b.shortName));
        const dominantRoute = cluster[0].shortName;

        let corridorName = `${dominantRoute} Corridor`;
        if (p1.borough === 'Brooklyn') {
          if (avgLat > 40.69 && avgLat < 40.71 && avgLng < -73.96) {
            corridorName = 'Flushing Ave / Navy Yard';
          } else if (avgLat > 40.68 && avgLat < 40.70 && avgLng < -73.98) {
            corridorName = 'Fulton St Mall & Downtown BK';
          } else if (avgLat < 40.67 && avgLng > -73.96) {
            corridorName = 'Flatbush & Nostrand Junction';
          } else {
            corridorName = `Brooklyn ${dominantRoute} Corridor`;
          }
        } else if (p1.borough === 'Manhattan') {
          if (avgLat > 40.74 && avgLat < 40.76) {
            corridorName = '34th St Transitway Midtown';
          } else if (avgLat > 40.72 && avgLat < 40.74) {
            corridorName = '14th St Select Busway';
          } else if (avgLng > -73.98) {
            corridorName = '1st & 2nd Ave SBS East Side';
          } else {
            corridorName = `Manhattan ${dominantRoute} Corridor`;
          }
        } else if (p1.borough === 'Queens') {
          corridorName = 'Grand Ave Maspeth Corridor';
        }

        const severity: CongestionBottleneck['severity'] =
          avgSpeed <= 5.5 ? 'SEVERE' : avgSpeed <= 8.5 ? 'HIGH' : 'MODERATE';

        bottlenecks.push({
          id: `bottleneck_${avgLat.toFixed(4)}_${avgLng.toFixed(4)}_${cluster.length}`,
          corridorName,
          borough: p1.borough as CongestionBottleneck['borough'],
          lat: avgLat,
          lng: avgLng,
          busCount: cluster.length,
          avgSpeedMph: Number(avgSpeed.toFixed(1)),
          severity,
          dominantRoute,
          affectedRoutes: Array.from(routeSet),
        });
      }
    }
  }

  // Sort by severity (severe first, then by bus count)
  return bottlenecks.sort((a, b) => {
    const sevOrder = { SEVERE: 3, HIGH: 2, MODERATE: 1 };
    if (sevOrder[b.severity] !== sevOrder[a.severity]) {
      return sevOrder[b.severity] - sevOrder[a.severity];
    }
    return b.busCount - a.busCount;
  });
}

/**
 * Returns D3 color scale interpolator function based on name
 */
export function getHeatmapColorInterpolator(scheme: 'INFERNO' | 'TURBO' | 'YLORRD') {
  switch (scheme) {
    case 'TURBO':
      return d3.interpolateTurbo;
    case 'YLORRD':
      return d3.interpolateYlOrRd;
    case 'INFERNO':
    default:
      return d3.interpolateInferno;
  }
}
