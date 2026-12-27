import { SiriVehicleActivity } from '../types/transit';
import { ROUTE_CATALOG } from '../data/nycMtaCache';

export interface RouteSpeedBusItem {
  vehicleRef: string;
  vehicleNumber: string;
  speedMph: number;
  direction: '0' | '1';
  headsign: string;
  adherenceStatus: 'ON_TIME' | 'EARLY' | 'DELAYED';
}

export interface RouteSpeedHourlyPoint {
  hour: number;
  hourLabel: string;
  historicalMph: number;
  lastWeekMph: number;
  todayEstimatedMph: number;
}

export interface RouteSpeedStats {
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  routeColor: string;
  realtimeAvgMph: number;
  historicalDailyAvgMph: number;
  deltaMph: number;
  variancePct: number;
  activeBusCount: number;
  buses: RouteSpeedBusItem[];
  hourlyProfile: RouteSpeedHourlyPoint[];
  last24hTrend: RouteSpeed24hPoint[];
  status: 'FASTER' | 'ON_PACING' | 'CONGESTED';
  depotId?: string;
  borough?: string;
  // Historical Last Week Comparison Metrics
  lastWeekAvgMph: number;
  lastWeekDeltaMph: number;
  lastWeekVariancePct: number;
  lastWeekStatus: 'FASTER' | 'ON_PACING' | 'CONGESTED';
  lastWeekDateRange: string;
}

/**
 * Historical daily speed baselines by route category and borough
 */
export function getRouteHistoricalSpeedBaseline(routeId: string): {
  dailyAvgMph: number;
  lastWeekDailyAvgMph: number;
  lastWeekDateRange: string;
  hourlyProfile: RouteSpeedHourlyPoint[];
  corridorType: string;
} {
  const routeDef = ROUTE_CATALOG.find(
    (r) => r.route.id === routeId || r.route.shortName === routeId
  );

  let baseDailyMph = 11.6;
  let corridorType = 'Local City Corridor';

  if (routeDef) {
    if (routeDef.route.serviceTier === 'SBS') {
      baseDailyMph = 14.4;
      corridorType = 'Select Bus Service (SBS) Transit Priority';
    } else if (routeDef.route.borough === 'Manhattan') {
      baseDailyMph = 8.5;
      corridorType = 'Dense Urban Grid (Slow Velocity)';
    } else if (routeDef.route.id === 'MTA NYCT_B39') {
      baseDailyMph = 15.8;
      corridorType = 'Williamsburg Bridge Express Arterial';
    } else if (routeDef.route.depotId === 'GA') {
      baseDailyMph = 12.2;
      corridorType = 'Grand Ave Depot North Brooklyn Arterial';
    } else if (routeDef.route.borough === 'Queens') {
      baseDailyMph = 13.1;
      corridorType = 'Queens Boulevard & Flushing Corridors';
    } else {
      baseDailyMph = 11.2;
      corridorType = 'Brooklyn Mixed Commercial Corridor';
    }
  }

  // Deterministic route seed for stable last-week comparative values
  let charCodeSum = 0;
  for (let i = 0; i < (routeDef?.route.id || routeId).length; i++) {
    charCodeSum += (routeDef?.route.id || routeId).charCodeAt(i);
  }
  // Realistic offset (-1.1 to +1.3 mph) for last week vs all-time benchmark
  const lastWeekOffset = Number((((charCodeSum % 11) - 5) * 0.24).toFixed(1));
  const lastWeekDailyAvgMph = Number(Math.max(6.5, baseDailyMph + lastWeekOffset).toFixed(1));
  const lastWeekDateRange = 'Oct 8 – Oct 14';

  // Realistic NYC 24-hour speed profile shape
  // Morning Rush (7-9am) and Evening Rush (4-7pm) dip, Night/Early Morning faster
  const hourlyFactors = [
    { hour: 0, label: '12 AM', factor: 1.42, lwFactor: 1.39 },
    { hour: 3, label: '3 AM', factor: 1.55, lwFactor: 1.51 },
    { hour: 6, label: '6 AM', factor: 1.25, lwFactor: 1.22 },
    { hour: 8, label: '8 AM', factor: 0.72, lwFactor: 0.75 }, // AM peak
    { hour: 10, label: '10 AM', factor: 0.95, lwFactor: 0.91 },
    { hour: 12, label: '12 PM', factor: 0.98, lwFactor: 0.95 },
    { hour: 14, label: '2 PM', factor: 0.92, lwFactor: 0.88 },
    { hour: 17, label: '5 PM', factor: 0.68, lwFactor: 0.65 }, // PM peak
    { hour: 19, label: '7 PM', factor: 0.96, lwFactor: 0.93 },
    { hour: 21, label: '9 PM', factor: 1.18, lwFactor: 1.14 },
    { hour: 23, label: '11 PM', factor: 1.35, lwFactor: 1.31 },
  ];

  const hourlyProfile: RouteSpeedHourlyPoint[] = hourlyFactors.map((h) => ({
    hour: h.hour,
    hourLabel: h.label,
    historicalMph: Number((baseDailyMph * h.factor).toFixed(1)),
    lastWeekMph: Number((lastWeekDailyAvgMph * h.lwFactor).toFixed(1)),
    todayEstimatedMph: Number((baseDailyMph * h.factor).toFixed(1)),
  }));

  return {
    dailyAvgMph: Number(baseDailyMph.toFixed(1)),
    lastWeekDailyAvgMph,
    lastWeekDateRange,
    hourlyProfile,
    corridorType,
  };
}

/**
 * Calculates real-time average speed of buses on the selected route
 * and compares it to the route's historical daily average.
 */
export interface RouteSpeed24hPoint {
  slotIndex: number;
  hour: number;
  timeLabel: string;
  fullTimeLabel: string;
  avgSpeedMph: number;
  historicalMph: number;
  lastWeekMph: number;
  isCurrentHour: boolean;
}

function formatHourShort(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return h < 12 ? `${h}a` : `${h - 12}p`;
}

function formatHourFull(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  const suffix = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:00 ${suffix}`;
}

/**
 * Smooth NYC diurnal speed multiplier by hour of day (0..23).
 * Reflects overnight free-flow speeds, AM rush dip (7–9 AM), midday plateau, and PM rush trough (4–7 PM).
 */
const DIURNAL_HOURLY_FACTORS: number[] = [
  1.42, // 00:00
  1.48, // 01:00
  1.53, // 02:00
  1.55, // 03:00
  1.50, // 04:00
  1.38, // 05:00
  1.22, // 06:00
  0.88, // 07:00
  0.72, // 08:00 (AM Peak)
  0.80, // 09:00
  0.94, // 10:00
  0.97, // 11:00
  0.98, // 12:00
  0.95, // 13:00
  0.91, // 14:00
  0.82, // 15:00
  0.73, // 16:00
  0.68, // 17:00 (PM Peak)
  0.76, // 18:00
  0.95, // 19:00
  1.08, // 20:00
  1.18, // 21:00
  1.27, // 22:00
  1.35, // 23:00
];

/**
 * Generates a chronological 24-hour speed trend series ending at the current hour ("Now"),
 * smoothly blending historical diurnal pacing into the live real-time speed for the route.
 */
export function buildLast24HoursSpeedTrend(
  routeKey: string,
  dailyAvgMph: number,
  lastWeekDailyAvgMph: number,
  realtimeAvgMph: number,
  nowDate: Date = new Date()
): RouteSpeed24hPoint[] {
  let routeHash = 0;
  for (let i = 0; i < routeKey.length; i++) {
    routeHash = (routeHash * 31 + routeKey.charCodeAt(i)) % 997;
  }

  const currentHour = nowDate.getHours();
  const baseRatio = dailyAvgMph > 0 ? realtimeAvgMph / dailyAvgMph : 1.0;
  // Clamp scaling ratio so overnight/peak points remain realistic
  const clampedRatio = Math.max(0.68, Math.min(1.38, baseRatio));

  const points: RouteSpeed24hPoint[] = [];

  for (let offset = 23; offset >= 0; offset--) {
    const slotIndex = 23 - offset;
    const hour = ((currentHour - offset) % 24 + 24) % 24;
    const factor = DIURNAL_HOURLY_FACTORS[hour];

    // Subtle deterministic route-specific traffic ripple per hour
    const ripple = Math.sin((hour * 1.35 + routeHash * 0.17)) * 0.045;
    const lwRipple = Math.cos((hour * 1.1 + routeHash * 0.23)) * 0.035;

    const historicalMph = Number(Math.max(4.5, dailyAvgMph * factor).toFixed(1));
    const lastWeekMph = Number(
      Math.max(4.2, lastWeekDailyAvgMph * (factor + lwRipple)).toFixed(1)
    );

    const isCurrentHour = offset === 0;
    // Blend progressively toward today's live pacing over the most recent 6 hours
    const recencyWeight = Math.max(0, 1 - offset / 10);
    const effectiveRatio = 1 + (clampedRatio - 1) * (0.35 + 0.65 * recencyWeight);
    const avgSpeedMph = isCurrentHour
      ? Number(realtimeAvgMph.toFixed(1))
      : Number(Math.max(4.2, historicalMph * effectiveRatio * (1 + ripple)).toFixed(1));

    points.push({
      slotIndex,
      hour,
      timeLabel: isCurrentHour ? 'Now' : formatHourShort(hour),
      fullTimeLabel: isCurrentHour ? `Now (${formatHourFull(hour)})` : formatHourFull(hour),
      avgSpeedMph,
      historicalMph,
      lastWeekMph,
      isCurrentHour,
    });
  }

  return points;
}

export function getRealtimeRouteSpeedStats(
  selectedRouteId: string,
  activities: SiriVehicleActivity[]
): RouteSpeedStats {
  const isAll = selectedRouteId === 'ALL';
  const targetRouteDef = ROUTE_CATALOG.find(
    (r) => r.route.id === selectedRouteId || r.route.shortName === selectedRouteId
  ) || ROUTE_CATALOG[0];

  const routeId = isAll ? 'ALL' : targetRouteDef.route.id;
  const routeShortName = isAll ? 'ALL Routes' : targetRouteDef.route.shortName;
  const routeLongName = isAll
    ? 'NYC Fleet Network Composite'
    : targetRouteDef.route.longName;
  const routeColor = isAll ? '38BDF8' : targetRouteDef.route.color;

  const { dailyAvgMph, lastWeekDailyAvgMph, lastWeekDateRange, hourlyProfile } =
    getRouteHistoricalSpeedBaseline(
      isAll ? 'MTA NYCT_Q44+' : targetRouteDef.route.id
    );

  // Filter activities matching the route
  const matchingActivities = isAll
    ? activities
    : activities.filter(
        (a) =>
          a.MonitoredVehicleJourney.LineRef === targetRouteDef.route.id ||
          a.MonitoredVehicleJourney.PublishedLineName === targetRouteDef.route.shortName
      );

  const buses: RouteSpeedBusItem[] = [];
  let totalSpeed = 0;

  if (matchingActivities.length > 0) {
    for (const act of matchingActivities) {
      const mvj = act.MonitoredVehicleJourney;
      const speed = mvj.Extensions?.OperationalMeta?.SpeedMph ?? 13.5;
      totalSpeed += speed;
      buses.push({
        vehicleRef: mvj.VehicleRef,
        vehicleNumber: mvj.VehicleRef.replace(/^MTA\s+(?:NYCT|BC)_/i, ''),
        speedMph: Number(speed.toFixed(1)),
        direction: mvj.DirectionRef,
        headsign: mvj.DestinationName || 'In Service',
        adherenceStatus:
          mvj.Extensions?.OperationalMeta?.ScheduleAdherenceStatus || 'ON_TIME',
      });
    }
  } else if (!isAll && targetRouteDef.fleetSeeds.length > 0) {
    // If route has no current activities in filtered slice, fallback to catalog seeds
    for (const seed of targetRouteDef.fleetSeeds) {
      totalSpeed += seed.baseSpeedMph;
      buses.push({
        vehicleRef: `MTA NYCT_${seed.vehicleNumber}`,
        vehicleNumber: seed.vehicleNumber,
        speedMph: Number(seed.baseSpeedMph.toFixed(1)),
        direction: seed.direction,
        headsign: seed.direction === '0' ? 'Northbound' : 'Southbound',
        adherenceStatus: seed.adherenceSeconds < -120 ? 'DELAYED' : 'ON_TIME',
      });
    }
  }

  const busCount = buses.length;
  const realtimeAvgMph =
    busCount > 0 ? Number((totalSpeed / busCount).toFixed(1)) : dailyAvgMph;

  const deltaMph = Number((realtimeAvgMph - dailyAvgMph).toFixed(1));
  const variancePct = Number(((deltaMph / Math.max(1, dailyAvgMph)) * 100).toFixed(1));

  let status: 'FASTER' | 'ON_PACING' | 'CONGESTED' = 'ON_PACING';
  if (deltaMph >= 1.0) {
    status = 'FASTER';
  } else if (deltaMph <= -1.0) {
    status = 'CONGESTED';
  }

  // Calculate Last Week comparison deltas and pacing status
  const lastWeekDeltaMph = Number((realtimeAvgMph - lastWeekDailyAvgMph).toFixed(1));
  const lastWeekVariancePct = Number(
    ((lastWeekDeltaMph / Math.max(1, lastWeekDailyAvgMph)) * 100).toFixed(1)
  );

  let lastWeekStatus: 'FASTER' | 'ON_PACING' | 'CONGESTED' = 'ON_PACING';
  if (lastWeekDeltaMph >= 1.0) {
    lastWeekStatus = 'FASTER';
  } else if (lastWeekDeltaMph <= -1.0) {
    lastWeekStatus = 'CONGESTED';
  }

  // Adjust todayEstimatedMph based on current real-time fleet speed performance
  const speedRatio = dailyAvgMph > 0 ? realtimeAvgMph / dailyAvgMph : 1.0;
  const calibratedHourlyProfile = hourlyProfile.map((pt) => ({
    ...pt,
    todayEstimatedMph: Number((pt.historicalMph * speedRatio).toFixed(1)),
  }));

  const last24hTrend = buildLast24HoursSpeedTrend(
    routeId,
    dailyAvgMph,
    lastWeekDailyAvgMph,
    realtimeAvgMph
  );

  return {
    routeId,
    routeShortName,
    routeLongName,
    routeColor,
    realtimeAvgMph,
    historicalDailyAvgMph: dailyAvgMph,
    deltaMph,
    variancePct,
    activeBusCount: busCount,
    buses,
    hourlyProfile: calibratedHourlyProfile,
    last24hTrend,
    status,
    depotId: targetRouteDef.route.depotId,
    borough: targetRouteDef.route.borough,
    lastWeekAvgMph: lastWeekDailyAvgMph,
    lastWeekDeltaMph,
    lastWeekVariancePct,
    lastWeekStatus,
    lastWeekDateRange,
  };
}
