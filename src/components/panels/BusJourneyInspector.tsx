import React, { useState, useEffect } from 'react';
import {
  X,
  Crosshair,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Users,
  Clock,
  MapPin,
} from 'lucide-react';
import { SiriMonitoredJourneyTraceResponse, SiriVehicleActivity } from '../../types/transit';
import { parseVehicleOccupancy } from '../../services/siriPayloadParser';
import { getRouteDirectionBreakdown, ROUTE_CATALOG } from '../../data/nycMtaCache';
import { detectArticulatedCoach } from '../../lib/mtaBus3DFactory';
import { CameraPresetMode } from '../map/NYC3DCityscapeCanvas';

interface BusJourneyInspectorProps {
  trace: SiriMonitoredJourneyTraceResponse | null;
  activities?: SiriVehicleActivity[];
  isLoading: boolean;
  cameraPreset: CameraPresetMode;
  onSetCameraPreset: (preset: CameraPresetMode) => void;
  onClose: () => void;
  appMode?: 'SIMPLE' | 'PRO';
}

function formatWaitLabel(expectedIso?: string, fallbackDistance?: string): string {
  if (expectedIso) {
    const diffMs = new Date(expectedIso).getTime() - Date.now();
    if (Number.isFinite(diffMs)) {
      const mins = Math.max(0, Math.round(diffMs / 60000));
      if (mins <= 1) return 'Due now';
      if (mins < 90) return `${mins} min`;
    }
  }
  return fallbackDistance || 'Approaching';
}

function formatClockTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const BusJourneyInspector: React.FC<BusJourneyInspectorProps> = ({
  trace,
  activities = [],
  isLoading,
  cameraPreset,
  onSetCameraPreset,
  onClose,
  appMode = 'PRO',
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const isProMode = appMode === 'PRO';

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!trace && !isLoading) return null;

  const mvj = trace?.MonitoredVehicleJourney;
  const dirBreakdown = trace
    ? getRouteDirectionBreakdown(trace.MonitoredVehicleJourney.LineRef, activities)
    : null;
  const currentDirRef = mvj?.DirectionRef === '1' ? '1' : '0';
  const routeDef = trace
    ? ROUTE_CATALOG.find(
        (r) =>
          r.route.id === trace.MonitoredVehicleJourney.LineRef ||
          r.route.shortName === trace.PublishedLineName
      )
    : null;
  const routeColor = routeDef?.route.color ? `#${routeDef.route.color}` : '#0EA5E9';
  const isArticulated = mvj ? detectArticulatedCoach(mvj) : false;
  const occ = mvj ? parseVehicleOccupancy(mvj) : null;
  const nextStopName = mvj?.MonitoredCall?.StopPointName || 'Next Scheduled Stop';
  const nextDistance =
    mvj?.MonitoredCall?.Extensions?.Distances?.PresentableDistance || 'En route';
  const nextWaitLabel = formatWaitLabel(
    mvj?.MonitoredCall?.ExpectedArrivalTime,
    nextDistance
  );
  const onwardCalls = mvj?.OnwardCalls?.OnwardCall?.slice(1, 7) ?? [];

  return (
    <>
      {/* Mobile tap-outside scrim above the bottom sheet so riders can tap outside or press X */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/35 sm:hidden z-30"
      />
      <aside
        aria-label="Bus Details"
        className="fixed top-auto sm:top-14 right-0 bottom-0 inset-x-0 sm:inset-x-auto sm:w-[360px] max-h-[78dvh] sm:max-h-none bg-[#0D131F]/96 border-t sm:border-t-0 sm:border-l border-slate-800 rounded-t-2xl sm:rounded-none shadow-2xl backdrop-blur-xl flex flex-col z-40 overflow-hidden"
      >
        {/* Mobile Drawer Grab Handle (tap to close) */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss Bus Details"
          className="w-full py-2 flex items-center justify-center sm:hidden shrink-0 cursor-pointer"
        >
          <span className="w-10 h-1 bg-slate-600 rounded-full" />
        </button>

        {/* Clean Commuter Header */}
        <div className="px-4 py-3 sm:py-3.5 border-b border-slate-800/90 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {trace && mvj ? (
              <>
                <div className="flex items-center gap-2">
                  <span
                    className="px-2 py-0.5 rounded font-mono text-xs font-bold text-white shrink-0"
                    style={{ backgroundColor: routeColor }}
                  >
                    {trace.PublishedLineName}
                  </span>
                  <span className="text-xs text-slate-400 font-mono tabular-nums truncate">
                    Coach #{trace.VehicleRef.replace('MTA NYCT_', '')} ·{' '}
                    {isArticulated ? '60ft' : '40ft'}
                  </span>
                </div>
                <h2 className="text-sm font-semibold text-slate-100 mt-1.5 leading-snug line-clamp-2">
                  To {mvj.DestinationName}
                </h2>
              </>
            ) : (
              <div className="space-y-2">
                <div className="h-5 w-28 bg-slate-800 rounded" />
                <div className="h-4 w-48 bg-slate-800/70 rounded" />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            title="Close Bus Details"
            aria-label="Close Bus Details"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-slate-900 border border-slate-700/80 text-slate-300 hover:text-white hover:bg-slate-800 hover:border-slate-600 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

      {isLoading && !trace ? (
        <div className="p-4 space-y-3">
          <div className="h-24 bg-slate-900/70 rounded-lg border border-slate-800" />
          <div className="h-16 bg-slate-900/70 rounded-lg border border-slate-800" />
          <div className="h-40 bg-slate-900/70 rounded-lg border border-slate-800" />
        </div>
      ) : trace && mvj ? (
        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80">
          {/* Primary Commuter Summary: Next Stop + Live ETA + Load */}
          <div className="p-4 space-y-3.5">
            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] text-sky-400 font-medium">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>Next Stop</span>
                  </div>
                  <div className="text-sm font-semibold text-white mt-0.5 leading-snug">
                    {nextStopName}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5 font-mono tabular-nums">
                    <span>{nextDistance}</span>
                    <span aria-hidden="true">·</span>
                    <span>ETA {formatClockTime(mvj.MonitoredCall?.ExpectedArrivalTime)}</span>
                  </div>
                </div>

                <div className="text-right shrink-0 pl-2">
                  <div className="text-lg font-bold font-mono text-sky-400 tabular-nums leading-tight">
                    {nextWaitLabel}
                  </div>
                  <div
                    className={`mt-1 inline-flex items-center gap-1 text-[11px] font-medium ${
                      trace.ScheduleAdherence.status === 'DELAYED'
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {trace.ScheduleAdherence.status === 'DELAYED' ? (
                      <AlertTriangle className="w-3 h-3" />
                    ) : (
                      <CheckCircle2 className="w-3 h-3" />
                    )}
                    <span>
                      {trace.ScheduleAdherence.status === 'DELAYED'
                        ? 'Delayed'
                        : trace.ScheduleAdherence.status === 'EARLY'
                        ? 'Early'
                        : 'On time'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Passenger Load Bar */}
              {occ && (
                <div className="pt-2.5 border-t border-slate-800/80 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span>{occ.label}</span>
                    </span>
                    <span
                      className="font-mono text-xs font-semibold tabular-nums"
                      style={{ color: occ.colorHex }}
                    >
                      {occ.occupancyPercent !== undefined ? `${occ.occupancyPercent}%` : occ.shortCode}
                    </span>
                  </div>
                  <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${occ.occupancyPercent ?? 50}%`,
                        backgroundColor: occ.colorHex,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Follow Bus Camera Action (Pro Mode) */}
            {isProMode && (
              <button
                type="button"
                onClick={() =>
                  onSetCameraPreset(cameraPreset === 'FOLLOW_BUS' ? 'STREET_3D' : 'FOLLOW_BUS')
                }
                className={`w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  cameraPreset === 'FOLLOW_BUS'
                    ? 'bg-sky-500 text-slate-950 border-sky-400'
                    : 'bg-slate-900 text-slate-200 border-slate-800 hover:border-sky-500/60 hover:text-white'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{cameraPreset === 'FOLLOW_BUS' ? 'Following Bus (Stop)' : 'Follow This Bus'}</span>
              </button>
            )}
          </div>

          {/* Upcoming Stops Timeline */}
          <div className="p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-sky-400" />
                <span>Upcoming Stops</span>
              </h3>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {onwardCalls.length} stops ahead
              </span>
            </div>

            {onwardCalls.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">
                Approaching final terminal stop.
              </p>
            ) : (
              <div className="divide-y divide-slate-800/60 border border-slate-800/80 rounded-lg bg-slate-900/40">
                {onwardCalls.map((oc) => (
                  <div
                    key={oc.StopPointRef}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="text-slate-200 font-medium truncate">
                        {oc.StopPointName}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {oc.Extensions?.Distances?.PresentableDistance || 'Upcoming'}
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs text-slate-200 tabular-nums shrink-0">
                      {formatClockTime(oc.ExpectedArrivalTime)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Expandable Advanced Telemetry & Dispatch Details (Pro Mode Only) */}
          {isProMode && (
            <div className="p-4">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              aria-expanded={showAdvanced}
              className="w-full flex items-center justify-between py-1 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <span>Advanced Telemetry &amp; Dispatch Details</span>
              {showAdvanced ? (
                <ChevronDown className="w-4 h-4 text-sky-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-500" />
              )}
            </button>

            {showAdvanced && (
              <div className="mt-3 space-y-3 text-xs">
                {/* Key Technical Grid */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                    <div className="text-[11px] text-slate-400">Speed &amp; Heading</div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-100 tabular-nums">
                      {(mvj.Extensions?.OperationalMeta?.SpeedMph ?? 14.0).toFixed(1)} mph ·{' '}
                      {Math.round(mvj.Bearing)}°
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                    <div className="text-[11px] text-slate-400">Depot</div>
                    <div className="mt-0.5 font-medium text-slate-100 truncate">
                      {trace.DepotName}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                    <div className="text-[11px] text-slate-400">Schedule Variance</div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-100 tabular-nums">
                      {trace.ScheduleAdherence.formattedDeviation}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                    <div className="text-[11px] text-slate-400">Headway</div>
                    <div className="mt-0.5 font-mono text-slate-100 tabular-nums">
                      {trace.ScheduleAdherence.actualHeadwayMinutes}m /{' '}
                      {trace.ScheduleAdherence.headwayTargetMinutes}m
                    </div>
                  </div>
                </div>

                {/* Coordinates & Block */}
                <div className="p-2.5 rounded-lg bg-slate-900/50 border border-slate-800 space-y-1.5 font-mono text-[11px] text-slate-300 tabular-nums">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">GPS</span>
                    <span>
                      {mvj.VehicleLocation.Latitude.toFixed(5)}°N,{' '}
                      {mvj.VehicleLocation.Longitude.toFixed(5)}°W
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Block</span>
                    <span className="truncate">{mvj.BlockRef}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Origin</span>
                    <span className="truncate text-right">{mvj.OriginName}</span>
                  </div>
                  {occ?.passengerCount !== undefined && occ?.passengerCapacity !== undefined && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Est. Riders</span>
                      <span>
                        {occ.passengerCount} / {occ.passengerCapacity} pax
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Path Trace</span>
                    <span>
                      {trace.HistoricalPath.length} past · {trace.ProjectedPath.length} ahead
                    </span>
                  </div>
                </div>

                {/* Route Direction Breakdown */}
                {dirBreakdown && (
                  <div className="p-2.5 rounded-lg bg-slate-900/50 border border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Active {trace.PublishedLineName} Buses by Direction</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {dirBreakdown.totalBuses} total
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      <div
                        className={`p-2 rounded border ${
                          currentDirRef === '0'
                            ? 'bg-sky-500/10 border-sky-500/40 text-sky-200'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="font-mono font-semibold">
                          Way 1 · {dirBreakdown.way0.count}
                        </div>
                        <div className="truncate mt-0.5 text-[10px]">
                          To {dirBreakdown.way0.shortDestination}
                        </div>
                      </div>
                      <div
                        className={`p-2 rounded border ${
                          currentDirRef === '1'
                            ? 'bg-sky-500/10 border-sky-500/40 text-sky-200'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="font-mono font-semibold">
                          Way 2 · {dirBreakdown.way1.count}
                        </div>
                        <div className="truncate mt-0.5 text-[10px]">
                          To {dirBreakdown.way1.shortDestination}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
            </div>
          )}
        </div>
      ) : null}
      </aside>
    </>
  );
};
