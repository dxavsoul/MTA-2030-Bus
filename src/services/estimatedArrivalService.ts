import {
  LatLngPoint,
  ObaScheduleForRouteEntry,
  ObaScheduleFrequencyWindow,
  ObaStop,
  ScheduleAdherenceStatus,
  SiriVehicleActivity,
} from '../types/transit';
import { generateObaScheduleForRoute, ROUTE_CATALOG } from '../data/nycMtaCache';

export interface StopArrivalEstimate {
  stopId: string;
  stopName: string;
  stopsAway: number;
  distanceMeters: number;
  estimatedWaitSeconds: number;
  estimatedWaitMinutes: number;
  formattedWaitTime: string;
  estimatedArrivalIso: string;
  formattedArrivalClock: string;
  obaScheduledArrivalClock: string;
  scheduleDeltaSeconds: number;
}

export interface VehicleEstimatedArrivalResult {
  vehicleRef: string;
  lineRef: string;
  publishedLineName: string;
  directionRef: '0' | '1';
  /** Next stop estimated wait in seconds (hybrid of GPS position kinematics + OBA schedule runtime) */
  nextStopWaitSeconds: number;
  /** Next stop estimated wait rounded in minutes */
  nextStopWaitMinutes: number;
  /** Human-readable wait label, e.g. "Arriving (<1 min)" or "3 min wait" */
  formattedWaitLabel: string;
  /** Short badge text, e.g. "< 1m" or "3m" */
  shortWaitBadge: string;
  /** Clock time of estimated arrival at next stop (HH:MM:SS) */
  estimatedArrivalClock: string;
  /** OBA scheduled arrival clock time at next stop (HH:MM:SS) */
  obaScheduledClock: string;
  /** Difference in seconds vs OBA schedule (+ means late, - means early) */
  scheduleDeviationSeconds: number;
  /** Formatted OBA schedule comparison label */
  obaComparisonLabel: string;
  adherenceStatus: ScheduleAdherenceStatus;
  /** Distance from current vehicle GPS position to next stop in meters */
  distanceToNextStopMeters: number;
  /** Formatted distance string */
  formattedDistance: string;
  /** Current vehicle speed in mph */
  speedMph: number;
  /** Estimated remaining minutes to final route terminal using OBA runtime + GPS progress */
  terminalRemainingMinutes: number;
  /** Estimated arrival clock at terminal destination */
  terminalArrivalClock: string;
  /** Active OBA Schedule Frequency Window used for baseline calculation */
  activeObaWindow: ObaScheduleFrequencyWindow;
  /** OBA Scheduled headway in minutes */
  obaHeadwayMinutes: number;
  /** Next 3 upcoming stops with estimated wait times */
  upcomingStopEstimates: StopArrivalEstimate[];
}

export interface FleetWaitTimeSummary {
  fastestWaitSeconds: number;
  fastestWaitLabel: string;
   fastestVehicleRef: string | null;
  fastestStopName: string | null;
  averageWaitMinutes: number;
  obaScheduledHeadwayMinutes: number;
  activePeriodName: string;
  onTimeCount: number;
  delayedCount: number;
}

/**
 * Computes Haversine distance in meters between two GPS coordinates.
 */
export function calculateHaversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Selects the active OneBusAway frequency window based on current local time.
 */
export function selectActiveObaWindow(
  schedule: ObaScheduleForRouteEntry,
  nowDate: Date = new Date()
): ObaScheduleFrequencyWindow {
  const windows = schedule.frequencyWindows;
  if (!windows || windows.length === 0) {
    return {
      periodName: 'Standard Service',
      timeRange: '00:00 - 23:59',
      headwayMinutes: 10,
      scheduledBuses: 6,
      activeBuses: 6,
      runTimeMinutes: 42,
    };
  }

  const minutesOfDay = nowDate.getHours() * 60 + nowDate.getMinutes();

  // AM Peak: 06:30 (390) - 09:30 (570)
  if (minutesOfDay >= 390 && minutesOfDay < 570 && windows[0]) {
    return windows[0];
  }
  // Midday Base: 09:30 (570) - 15:30 (930)
  if (minutesOfDay >= 570 && minutesOfDay < 930 && windows[1]) {
    return windows[1];
  }
  // PM Peak: 15:30 (930) - 19:30 (1170)
  if (minutesOfDay >= 930 && minutesOfDay < 1170 && windows[2]) {
    return windows[2];
  }

  return windows[1] || windows[0];
}

function formatClockTime(date: Date): string {
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function formatWaitDuration(seconds: number): {
  formattedWaitLabel: string;
  shortWaitBadge: string;
  waitMinutes: number;
} {
  const clamped = Math.max(0, Math.round(seconds));
  if (clamped <= 35) {
    return {
      formattedWaitLabel: 'Arriving now (<1 min)',
      shortWaitBadge: ' NOW',
      waitMinutes: 0,
    };
  }
  if (clamped < 60) {
    return {
      formattedWaitLabel: `${clamped}s wait`,
      shortWaitBadge: '< 1m',
      waitMinutes: 1,
    };
  }
  const mins = Math.round(clamped / 60);
  return {
    formattedWaitLabel: `${mins} min wait`,
    shortWaitBadge: `${mins} min`,
    waitMinutes: mins,
  };
}

/**
 * Calculates the Estimated Arrival and Wait Time for a single vehicle by combining:
 * 1. OBA Schedule data (active frequency window runtime, scheduled stop spacing, headway)
 * 2. Current Vehicle GPS Position & Kinematics (Haversine distance to stop, live speed, progress ratio, dwell delay)
 */
export function calculateVehicleEstimatedArrival(
  activity: SiriVehicleActivity,
  providedSchedule?: ObaScheduleForRouteEntry | null,
  providedStops?: ObaStop[],
  referenceNowMs: number = Date.now()
): VehicleEstimatedArrivalResult {
  const mvj = activity.MonitoredVehicleJourney;
  const lineRef = mvj.LineRef;
  const dirRef: '0' | '1' = String(mvj.DirectionRef) === '0' ? '0' : '1';

  // Resolve OBA schedule for this vehicle's route (use passed schedule if matching, else lookup from cache)
  const routeSchedule =
    (providedSchedule &&
      (providedSchedule.routeId === lineRef ||
        providedSchedule.routeId.endsWith(`_${mvj.PublishedLineName}`))
      ? providedSchedule
      : null) ||
    generateObaScheduleForRoute(lineRef) || {
      routeId: lineRef,
      scheduleDate: new Date(referenceNowMs).toISOString().slice(0, 10),
      serviceIds: ['MTA NYCT_WEEKDAY_SDON'],
      frequencyWindows: [
        {
          periodName: 'Base Schedule',
          timeRange: 'All Day',
          headwayMinutes: 9,
          scheduledBuses: 6,
          activeBuses: 6,
          runTimeMinutes: 42,
        },
      ],
      upcomingDepartures: [],
    };

  const activeObaWindow = selectActiveObaWindow(routeSchedule, new Date(referenceNowMs));

  // Resolve route stops for exact GPS coordinate lookup
  const catalogDef = ROUTE_CATALOG.find(
    (r) => r.route.id === lineRef || r.route.shortName === mvj.PublishedLineName
  );
  const stopsList =
    providedStops && providedStops.length > 0 && providedSchedule?.routeId === lineRef
      ? providedStops
      : catalogDef?.stops || [];

  const totalStopsCount = Math.max(2, stopsList.length || 10);
  const obaScheduledSecondsPerStop =
    (activeObaWindow.runTimeMinutes * 60) / Math.max(1, totalStopsCount - 1);

  const vehicleLatLng: LatLngPoint = {
    lat: mvj.VehicleLocation.Latitude,
    lng: mvj.VehicleLocation.Longitude,
  };

  const meta = mvj.Extensions?.OperationalMeta;
  const speedMph = Math.max(3.5, meta?.SpeedMph ?? 13.5);
  const speedMetersPerSec = Math.max(1.8, speedMph * 0.44704);

  // Match next stop coordinates from OBA stops list to compute real GPS Haversine distance
  const nextStopRef = mvj.MonitoredCall?.StopPointRef;
  const matchedNextStop = stopsList.find((s) => s.id === nextStopRef);
  const siriDistanceMeters = mvj.MonitoredCall?.Extensions?.Distances?.DistanceFromCall;

  let distanceToNextStopMeters = 280;
  if (typeof siriDistanceMeters === 'number' && siriDistanceMeters > 0) {
    distanceToNextStopMeters = siriDistanceMeters;
  } else if (matchedNextStop) {
    // Convert straight-line Haversine to Manhattan-grid street distance (~1.28x factor)
    distanceToNextStopMeters = Math.round(
      calculateHaversineMeters(vehicleLatLng, {
        lat: matchedNextStop.lat,
        lng: matchedNextStop.lon,
      }) * 1.28
    );
  }

  // 1. Kinematic travel time from current GPS position & real-time speed
  const trafficSignalDwellSeconds = mvj.ProgressRate === 'slowProgress' ? 28 : 14;
  const kinematicSeconds = distanceToNextStopMeters / speedMetersPerSec + trafficSignalDwellSeconds;

  // 2. OBA Schedule-based travel time for the current stop segment
  const siriExpectedMs = mvj.MonitoredCall?.ExpectedArrivalTime
    ? Date.parse(mvj.MonitoredCall.ExpectedArrivalTime)
    : NaN;
  const siriExpectedSeconds = !Number.isNaN(siriExpectedMs)
    ? Math.max(0, (siriExpectedMs - referenceNowMs) / 1000)
    : kinematicSeconds;

  const fractionOfSegmentRemaining = Math.min(
    1.3,
    Math.max(0.05, distanceToNextStopMeters / 420)
  );
  const obaSegmentBaselineSeconds = obaScheduledSecondsPerStop * fractionOfSegmentRemaining;

  // Blend 65% real-time GPS kinematics + 35% OBA schedule runtime model
  const blendedWaitSeconds = Math.max(
    5,
    Math.round(kinematicSeconds * 0.5 + siriExpectedSeconds * 0.25 + obaSegmentBaselineSeconds * 0.25)
  );

  // Schedule adherence comparison against OBA aimed schedule
  const rawAdherenceSec = meta?.ScheduleAdherenceSeconds ?? 0;
  // In SIRI cache, negative adherenceSeconds means behind schedule (late)
  const scheduleDeviationSeconds = -rawAdherenceSec;

  const estimatedArrivalDate = new Date(referenceNowMs + blendedWaitSeconds * 1000);
  const obaScheduledArrivalDate = new Date(
    estimatedArrivalDate.getTime() - scheduleDeviationSeconds * 1000
  );

  const { formattedWaitLabel, shortWaitBadge, waitMinutes } =
    formatWaitDuration(blendedWaitSeconds);

  const adherenceStatus: ScheduleAdherenceStatus =
    meta?.ScheduleAdherenceStatus ||
    (scheduleDeviationSeconds > 120
      ? 'DELAYED'
      : scheduleDeviationSeconds < -60
      ? 'EARLY'
      : 'ON_TIME');

  const absDevMin = (Math.abs(scheduleDeviationSeconds) / 60).toFixed(1);
  const obaComparisonLabel =
    Math.abs(scheduleDeviationSeconds) <= 45
      ? 'On OBA Schedule'
      : scheduleDeviationSeconds > 0
      ? `+${absDevMin}m vs OBA Sched`
      : `-${absDevMin}m vs OBA Sched`;

  // Terminal ETA calculation using OBA active window runTimeMinutes & vehicle ProgressRatio
  const progressRatio = Math.min(0.98, Math.max(0.02, meta?.ProgressRatio ?? 0.5));
  const obaScheduledSpeedFactor = 14.0 / Math.max(6.0, speedMph);
  const terminalRemainingMinutes = Math.max(
    1,
    Math.round((1 - progressRatio) * activeObaWindow.runTimeMinutes * obaScheduledSpeedFactor)
  );
  const terminalArrivalClock = formatClockTime(
    new Date(referenceNowMs + terminalRemainingMinutes * 60000)
  );

  // Build upcoming stop estimates (Next Stop + Onward Calls)
  const upcomingStopEstimates: StopArrivalEstimate[] = [];

  if (mvj.MonitoredCall) {
    upcomingStopEstimates.push({
      stopId: mvj.MonitoredCall.StopPointRef,
      stopName: mvj.MonitoredCall.StopPointName,
      stopsAway: mvj.MonitoredCall.Extensions?.Distances?.StopsFromCall ?? 0,
      distanceMeters: Math.round(distanceToNextStopMeters),
      estimatedWaitSeconds: blendedWaitSeconds,
      estimatedWaitMinutes: waitMinutes,
      formattedWaitTime: shortWaitBadge,
      estimatedArrivalIso: estimatedArrivalDate.toISOString(),
      formattedArrivalClock: formatClockTime(estimatedArrivalDate),
      obaScheduledArrivalClock: formatClockTime(obaScheduledArrivalDate),
      scheduleDeltaSeconds: scheduleDeviationSeconds,
    });
  }

  const onwardList = mvj.OnwardCalls?.OnwardCall || [];
  for (let i = 0; i < Math.min(2, onwardList.length); i++) {
    const call = onwardList[i];
    const distMeters =
      call.Extensions?.Distances?.DistanceFromCall ??
      distanceToNextStopMeters + (i + 1) * 410;
    const stopsAway = call.Extensions?.Distances?.StopsFromCall ?? i + 1;

    // Combine kinematic travel time + OBA per-stop scheduled runtime + 18s boarding dwell per stop
    const kinematicOnwardSec = distMeters / speedMetersPerSec + (i + 1) * 18;
    const obaOnwardSec = blendedWaitSeconds + (i + 1) * obaScheduledSecondsPerStop;
    const estWaitSec = Math.round(kinematicOnwardSec * 0.6 + obaOnwardSec * 0.4);

    const arrDate = new Date(referenceNowMs + estWaitSec * 1000);
    const schedDate = new Date(arrDate.getTime() - scheduleDeviationSeconds * 1000);
    const fmt = formatWaitDuration(estWaitSec);

    upcomingStopEstimates.push({
      stopId: call.StopPointRef,
      stopName: call.StopPointName,
      stopsAway,
      distanceMeters: Math.round(distMeters),
      estimatedWaitSeconds: estWaitSec,
      estimatedWaitMinutes: fmt.waitMinutes,
      formattedWaitTime: fmt.shortWaitBadge,
      estimatedArrivalIso: arrDate.toISOString(),
      formattedArrivalClock: formatClockTime(arrDate),
      obaScheduledArrivalClock: formatClockTime(schedDate),
      scheduleDeltaSeconds: scheduleDeviationSeconds,
    });
  }

  const formattedDistance =
    distanceToNextStopMeters < 1000
      ? `${Math.round(distanceToNextStopMeters)}m`
      : `${(distanceToNextStopMeters / 1609.34).toFixed(2)} mi`;

  return {
    vehicleRef: mvj.VehicleRef,
    lineRef,
    publishedLineName: mvj.PublishedLineName,
    directionRef: dirRef,
    nextStopWaitSeconds: blendedWaitSeconds,
    nextStopWaitMinutes: waitMinutes,
    formattedWaitLabel,
    shortWaitBadge,
    estimatedArrivalClock: formatClockTime(estimatedArrivalDate),
    obaScheduledClock: formatClockTime(obaScheduledArrivalDate),
    scheduleDeviationSeconds,
    obaComparisonLabel,
    adherenceStatus,
    distanceToNextStopMeters: Math.round(distanceToNextStopMeters),
    formattedDistance,
    speedMph,
    terminalRemainingMinutes,
    terminalArrivalClock,
    activeObaWindow,
    obaHeadwayMinutes: activeObaWindow.headwayMinutes,
    upcomingStopEstimates,
  };
}

/**
 * Computes fleet-wide wait time metrics across all filtered vehicles in the Fleet Monitor tab.
 */
export function calculateFleetWaitTimeSummary(
  estimates: VehicleEstimatedArrivalResult[]
): FleetWaitTimeSummary {
  if (estimates.length === 0) {
    return {
      fastestWaitSeconds: 0,
      fastestWaitLabel: '—',
      fastestVehicleRef: null,
      fastestStopName: null,
      averageWaitMinutes: 0,
      obaScheduledHeadwayMinutes: 10,
      activePeriodName: 'Standard Service',
      onTimeCount: 0,
      delayedCount: 0,
    };
  }

  let minSec = Number.POSITIVE_INFINITY;
  let fastestEst: VehicleEstimatedArrivalResult = estimates[0];
  let sumWaitSec = 0;
  let sumHeadway = 0;
  let onTimeCount = 0;
  let delayedCount = 0;

  for (const est of estimates) {
    sumWaitSec += est.nextStopWaitSeconds;
    sumHeadway += est.obaHeadwayMinutes;
    if (est.adherenceStatus === 'DELAYED') {
      delayedCount++;
    } else {
      onTimeCount++;
    }
    if (est.nextStopWaitSeconds < minSec) {
      minSec = est.nextStopWaitSeconds;
      fastestEst = est;
    }
  }

  const avgWaitMinutes = Number((sumWaitSec / estimates.length / 60).toFixed(1));
  const avgHeadway = Math.round(sumHeadway / estimates.length);

  return {
    fastestWaitSeconds: fastestEst.nextStopWaitSeconds,
    fastestWaitLabel: fastestEst.shortWaitBadge,
    fastestVehicleRef: fastestEst.vehicleRef,
    fastestStopName: fastestEst.upcomingStopEstimates[0]?.stopName || null,
    averageWaitMinutes: avgWaitMinutes,
    obaScheduledHeadwayMinutes: avgHeadway,
    activePeriodName: fastestEst.activeObaWindow.periodName.split(' (')[0],
    onTimeCount,
    delayedCount,
  };
}
