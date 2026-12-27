import {
  SiriMonitoredVehicleJourney,
  SiriVehicleActivity,
  SiriVehicleMonitoringResponse,
  VehicleOccupancyInfo,
  VehicleOccupancyLevel,
} from '../types/transit';
import { snapVehicleToStreetCorridor } from '../data/precisionRouteShapes';

/**
 * Standardized color specifications for vehicle occupancy levels.
 */
export const OCCUPANCY_COLOR_MAP: Record<
  VehicleOccupancyLevel,
  {
    colorHex: string;
    tailwindBg: string;
    tailwindText: string;
    tailwindBorder: string;
    badgeBg: string;
    label: string;
    shortCode: string;
  }
> = {
  LOW: {
    colorHex: '#10B981', // Emerald Green
    tailwindBg: 'bg-emerald-500/15',
    tailwindText: 'text-emerald-400',
    tailwindBorder: 'border-emerald-500/40',
    badgeBg: 'bg-emerald-500',
    label: 'Seats Available (Low Load)',
    shortCode: 'LOW',
  },
  MODERATE: {
    colorHex: '#F59E0B', // Amber Yellow
    tailwindBg: 'bg-amber-500/15',
    tailwindText: 'text-amber-400',
    tailwindBorder: 'border-amber-500/40',
    badgeBg: 'bg-amber-500',
    label: 'Few Seats Available (Moderate)',
    shortCode: 'MOD',
  },
  HIGH: {
    colorHex: '#F97316', // Orange
    tailwindBg: 'bg-orange-500/15',
    tailwindText: 'text-orange-400',
    tailwindBorder: 'border-orange-500/40',
    badgeBg: 'bg-orange-500',
    label: 'Standing Room Only (Heavy)',
    shortCode: 'HIGH',
  },
  FULL: {
    colorHex: '#EF4444', // Red
    tailwindBg: 'bg-rose-500/15',
    tailwindText: 'text-rose-400',
    tailwindBorder: 'border-rose-500/40',
    badgeBg: 'bg-rose-500',
    label: 'Bus at Full Capacity',
    shortCode: 'FULL',
  },
  UNKNOWN: {
    colorHex: '#64748B', // Slate
    tailwindBg: 'bg-slate-800/40',
    tailwindText: 'text-slate-400',
    tailwindBorder: 'border-slate-700/40',
    badgeBg: 'bg-slate-500',
    label: 'Occupancy Data Unavailable',
    shortCode: 'N/A',
  },
};

/**
 * Parses real-time passenger load or occupancy status from a SIRI
 * MonitoredVehicleJourney payload across all standard MTA and GTFS-RT schemas.
 */
export function parseVehicleOccupancy(
  mvj: SiriMonitoredVehicleJourney | any
): VehicleOccupancyInfo {
  if (!mvj) {
    const config = OCCUPANCY_COLOR_MAP.UNKNOWN;
    return {
      level: 'UNKNOWN',
      label: config.label,
      shortCode: config.shortCode,
      colorHex: config.colorHex,
      tailwindBg: config.tailwindBg,
      tailwindText: config.tailwindText,
      tailwindBorder: config.tailwindBorder,
      hasData: false,
    };
  }

  // Check all possible locations where SIRI & MTA Bus Time embed capacities
  const cap =
    mvj.Extensions?.Capacities ??
    mvj.MonitoredCall?.Extensions?.Capacities ??
    mvj.Capacities;

  const rawOccupancy =
    mvj.Occupancy ??
    mvj.OccupancyStatus ??
    cap?.EstimatedPassengerLoadFactor ??
    cap?.EstimatedPassengerLoad ??
    null;

  const passengerCount =
    typeof cap?.EstimatedPassengerCount === 'number'
      ? cap.EstimatedPassengerCount
      : typeof cap?.PassengerCount === 'number'
      ? cap.PassengerCount
      : undefined;

  const passengerCapacity =
    typeof cap?.EstimatedPassengerCapacity === 'number'
      ? cap.EstimatedPassengerCapacity
      : typeof cap?.PassengerCapacity === 'number'
      ? cap.PassengerCapacity
      : typeof cap?.Capacity === 'number'
      ? cap.Capacity
      : undefined;

  let occupancyPercent: number | undefined = undefined;
  if (
    typeof passengerCount === 'number' &&
    typeof passengerCapacity === 'number' &&
    passengerCapacity > 0
  ) {
    occupancyPercent = Math.min(
      100,
      Math.max(0, Math.round((passengerCount / passengerCapacity) * 100))
    );
  } else if (typeof cap?.OccupancyPercent === 'number') {
    occupancyPercent = Math.min(100, Math.max(0, cap.OccupancyPercent));
  }

  let level: VehicleOccupancyLevel = 'UNKNOWN';

  // 1. Determine level by calculated occupancy percentage if available
  if (typeof occupancyPercent === 'number') {
    if (occupancyPercent >= 90) {
      level = 'FULL';
    } else if (occupancyPercent >= 68) {
      level = 'HIGH';
    } else if (occupancyPercent >= 35) {
      level = 'MODERATE';
    } else {
      level = 'LOW';
    }
  }

  // 2. Fall back to raw string indicator if occupancyPercent was missing
  if (level === 'UNKNOWN' && typeof rawOccupancy === 'string') {
    const norm = rawOccupancy.toUpperCase().trim().replace(/[\s_-]+/g, '');
    if (norm.includes('FULL') || norm.includes('CRUSHED') || norm.includes('NOTACCEPTING')) {
      level = 'FULL';
      occupancyPercent = occupancyPercent ?? 96;
    } else if (
      norm.includes('STANDING') ||
      norm.includes('HIGH') ||
      norm.includes('HEAVY') ||
      norm.includes('CROWDED')
    ) {
      level = 'HIGH';
      occupancyPercent = occupancyPercent ?? 78;
    } else if (
      norm.includes('MODERATE') ||
      norm.includes('FEWSEATS') ||
      norm.includes('MEDIUM')
    ) {
      level = 'MODERATE';
      occupancyPercent = occupancyPercent ?? 52;
    } else if (
      norm.includes('LOW') ||
      norm.includes('EMPTY') ||
      norm.includes('MANYSEATS') ||
      norm.includes('SEATSAVAILABLE')
    ) {
      level = 'LOW';
      occupancyPercent = occupancyPercent ?? 22;
    }
  }

  const config = OCCUPANCY_COLOR_MAP[level];
  const hasData = level !== 'UNKNOWN' || typeof passengerCount === 'number';

  // Format descriptive label
  let descriptiveLabel = config.label;
  if (typeof passengerCount === 'number' && typeof passengerCapacity === 'number') {
    descriptiveLabel = `${passengerCount}/${passengerCapacity} pax (${occupancyPercent}% · ${config.shortCode})`;
  } else if (typeof occupancyPercent === 'number') {
    descriptiveLabel = `${occupancyPercent}% load (${config.label})`;
  }

  return {
    level,
    passengerCount,
    passengerCapacity,
    occupancyPercent,
    label: descriptiveLabel,
    shortCode: config.shortCode,
    colorHex: config.colorHex,
    tailwindBg: config.tailwindBg,
    tailwindText: config.tailwindText,
    tailwindBorder: config.tailwindBorder,
    hasData,
  };
}

/**
 * Aggregated summary statistics for all monitored buses on a route or depot.
 */
export interface OccupancyFleetSummary {
  lowCount: number;
  moderateCount: number;
  highCount: number;
  fullCount: number;
  unknownCount: number;
  totalWithData: number;
  totalBuses: number;
  averageLoadPercent: number;
}

export function calculateFleetOccupancySummary(
  activities: SiriVehicleActivity[]
): OccupancyFleetSummary {
  let lowCount = 0;
  let moderateCount = 0;
  let highCount = 0;
  let fullCount = 0;
  let unknownCount = 0;
  let sumPercent = 0;
  let percentCount = 0;

  for (const act of activities) {
    const occ = parseVehicleOccupancy(act.MonitoredVehicleJourney);
    if (occ.level === 'LOW') lowCount++;
    else if (occ.level === 'MODERATE') moderateCount++;
    else if (occ.level === 'HIGH') highCount++;
    else if (occ.level === 'FULL') fullCount++;
    else unknownCount++;

    if (typeof occ.occupancyPercent === 'number') {
      sumPercent += occ.occupancyPercent;
      percentCount++;
    }
  }

  const totalBuses = activities.length;
  const totalWithData = lowCount + moderateCount + highCount + fullCount;
  const averageLoadPercent = percentCount > 0 ? Math.round(sumPercent / percentCount) : 0;

  return {
    lowCount,
    moderateCount,
    highCount,
    fullCount,
    unknownCount,
    totalWithData,
    totalBuses,
    averageLoadPercent,
  };
}

/**
 * Safely normalizes a SIRI v1/v2 string or string[] field into a plain string.
 * MTA BusTime SIRI v2 returns fields like DestinationName, PublishedLineName,
 * OriginName, and StopPointName as single-element string arrays (e.g. ["Q58"]).
 */
export function normalizeSiriString(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) {
    const first = val.find((item) => typeof item === 'string' && item.trim().length > 0);
    return typeof first === 'string' ? first : fallback;
  }
  if (val !== null && val !== undefined) {
    return String(val);
  }
  return fallback;
}

/**
 * Normalizes a single SIRI VehicleActivity so all string fields (DestinationName,
 * PublishedLineName, OriginName, StopPointName) are guaranteed strings rather than string[].
 */
export function normalizeSiriVehicleActivity(act: SiriVehicleActivity | any): SiriVehicleActivity {
  const mvj = act?.MonitoredVehicleJourney ?? {};
  const lineRef = normalizeSiriString(mvj.LineRef, 'MTA NYCT_UNKNOWN');
  const publishedLineName = normalizeSiriString(
    mvj.PublishedLineName,
    lineRef.replace(/^MTA\s+(?:NYCT|BC)_/i, '')
  );
  const destinationName = normalizeSiriString(mvj.DestinationName, 'In Service');
  const originName = normalizeSiriString(mvj.OriginName, 'Origin Terminal');
  const vehicleRef = normalizeSiriString(mvj.VehicleRef, 'MTA NYCT_0000');
  const directionRef: '0' | '1' = String(mvj.DirectionRef) === '1' ? '1' : '0';

  const rawMonitoredCall = mvj.MonitoredCall ?? {};
  const monitoredCall = {
    ...rawMonitoredCall,
    StopPointRef: normalizeSiriString(rawMonitoredCall.StopPointRef, 'MTA_STOP'),
    VisitNumber: typeof rawMonitoredCall.VisitNumber === 'number' ? rawMonitoredCall.VisitNumber : 1,
    StopPointName: normalizeSiriString(rawMonitoredCall.StopPointName, 'Approaching Stop'),
    AimedArrivalTime: normalizeSiriString(
      rawMonitoredCall.AimedArrivalTime || rawMonitoredCall.ExpectedArrivalTime,
      new Date().toISOString()
    ),
    ExpectedArrivalTime: normalizeSiriString(
      rawMonitoredCall.ExpectedArrivalTime || rawMonitoredCall.AimedArrivalTime,
      new Date().toISOString()
    ),
    Extensions: {
      ...rawMonitoredCall.Extensions,
      Distances: {
        PresentableDistance: normalizeSiriString(
          rawMonitoredCall.Extensions?.Distances?.PresentableDistance,
          'en route'
        ),
        DistanceFromCall:
          typeof rawMonitoredCall.Extensions?.Distances?.DistanceFromCall === 'number'
            ? rawMonitoredCall.Extensions.Distances.DistanceFromCall
            : 250,
        StopsFromCall:
          typeof rawMonitoredCall.Extensions?.Distances?.StopsFromCall === 'number'
            ? rawMonitoredCall.Extensions.Distances.StopsFromCall
            : 0,
        CallDistanceAlongRoute:
          typeof rawMonitoredCall.Extensions?.Distances?.CallDistanceAlongRoute === 'number'
            ? rawMonitoredCall.Extensions.Distances.CallDistanceAlongRoute
            : 0,
      },
    },
  };

  const rawOnwardCalls = Array.isArray(mvj.OnwardCalls?.OnwardCall)
    ? mvj.OnwardCalls.OnwardCall
    : [];
  const onwardCall = rawOnwardCalls.map((call: any) => ({
    ...call,
    StopPointRef: normalizeSiriString(call?.StopPointRef, 'MTA_STOP'),
    VisitNumber: typeof call?.VisitNumber === 'number' ? call.VisitNumber : 1,
    StopPointName: normalizeSiriString(call?.StopPointName, 'Upcoming Stop'),
    Extensions: {
      ...call?.Extensions,
      Distances: {
        PresentableDistance: normalizeSiriString(
          call?.Extensions?.Distances?.PresentableDistance,
          'upcoming'
        ),
        DistanceFromCall:
          typeof call?.Extensions?.Distances?.DistanceFromCall === 'number'
            ? call.Extensions.Distances.DistanceFromCall
            : 500,
        StopsFromCall:
          typeof call?.Extensions?.Distances?.StopsFromCall === 'number'
            ? call.Extensions.Distances.StopsFromCall
            : 1,
        CallDistanceAlongRoute:
          typeof call?.Extensions?.Distances?.CallDistanceAlongRoute === 'number'
            ? call.Extensions.Distances.CallDistanceAlongRoute
            : 0,
      },
    },
  }));

  const rawLat = Number(mvj.VehicleLocation?.Latitude ?? 40.732);
  const rawLng = Number(mvj.VehicleLocation?.Longitude ?? -73.935);
  const rawBearing =
    typeof mvj.Bearing === 'number' && Number.isFinite(mvj.Bearing) ? mvj.Bearing : 0;

  const routeKey =
    lineRef && lineRef !== 'MTA NYCT_UNKNOWN' ? lineRef : publishedLineName;
  const snap = snapVehicleToStreetCorridor(routeKey, directionRef, rawLat, rawLng, 60);

  const alignedLat = snap.snapped && snap.distanceMeters > 0.25 ? snap.lat : rawLat;
  const alignedLng = snap.snapped && snap.distanceMeters > 0.25 ? snap.lng : rawLng;

  let alignedBearing = rawBearing;
  if (snap.snapped && snap.tangentBearing !== null) {
    const hasExplicitBearing =
      typeof mvj.Bearing === 'number' && Number.isFinite(mvj.Bearing) && rawBearing !== 0;
    if (!hasExplicitBearing) {
      alignedBearing = snap.tangentBearing;
    } else if (snap.distanceMeters > 0.25 && snap.distanceMeters <= 35) {
      // Smoothly align drifted GPS compass heading to street tangent when traveling in the same direction
      const angularDiff = Math.abs((((rawBearing - snap.tangentBearing + 540) % 360) - 180));
      if (angularDiff > 12 && angularDiff < 105) {
        alignedBearing = snap.tangentBearing;
      }
    }
  }

  return {
    ...act,
    RecordedAtTime: normalizeSiriString(act?.RecordedAtTime, new Date().toISOString()),
    MonitoredVehicleJourney: {
      ...mvj,
      LineRef: lineRef,
      DirectionRef: directionRef,
      PublishedLineName: publishedLineName,
      OperatorRef: normalizeSiriString(mvj.OperatorRef, 'MTA NYCT'),
      OriginRef: normalizeSiriString(mvj.OriginRef, ''),
      OriginName: originName,
      DestinationRef: normalizeSiriString(mvj.DestinationRef, ''),
      DestinationName: destinationName,
      VehicleRef: vehicleRef,
      BlockRef: normalizeSiriString(mvj.BlockRef, ''),
      Bearing: alignedBearing,
      VehicleLocation: {
        Longitude: alignedLng,
        Latitude: alignedLat,
      },
      MonitoredCall: monitoredCall,
      OnwardCalls: {
        OnwardCall: onwardCall,
      },
    },
  };
}

/**
 * Normalizes all VehicleActivity records inside a SIRI VehicleMonitoringResponse payload.
 */
export function normalizeSiriVehicleMonitoringResponse(
  payload: SiriVehicleMonitoringResponse | any
): SiriVehicleMonitoringResponse {
  const deliveries = payload?.Siri?.ServiceDelivery?.VehicleMonitoringDelivery;
  if (!Array.isArray(deliveries)) return payload;

  return {
    ...payload,
    Siri: {
      ...payload.Siri,
      ServiceDelivery: {
        ...payload.Siri.ServiceDelivery,
        VehicleMonitoringDelivery: deliveries.map((del: any) => ({
          ...del,
          VehicleActivity: Array.isArray(del?.VehicleActivity)
            ? del.VehicleActivity.map(normalizeSiriVehicleActivity)
            : [],
        })),
      },
    },
  };
}

/**
 * Parses and extracts normalized vehicle activities from a full SIRI response.
 */
export function parseSiriVehicleMonitoringResponse(
  payload: SiriVehicleMonitoringResponse | null | undefined
): {
  activities: SiriVehicleActivity[];
  fleetSummary: OccupancyFleetSummary;
  timestamp: string;
  source: string;
} {
  const delivery = payload?.Siri?.ServiceDelivery?.VehicleMonitoringDelivery?.[0];
  const rawActivities = Array.isArray(delivery?.VehicleActivity) ? delivery.VehicleActivity : [];
  const activities = rawActivities.map(normalizeSiriVehicleActivity);
  const fleetSummary = calculateFleetOccupancySummary(activities);
  const timestamp = delivery?.ResponseTimestamp ?? new Date().toISOString();
  const source = payload?._meta?.source ?? 'SIRI_CACHE';

  return {
    activities,
    fleetSummary,
    timestamp,
    source,
  };
}

