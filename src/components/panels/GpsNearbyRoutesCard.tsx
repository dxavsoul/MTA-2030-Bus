import React, { useState } from 'react';
import {
  Navigation,
  MapPin,
  Compass,
  X,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  RefreshCw,
  Bus,
  Building2,
  Check,
  AlertCircle,
  LocateFixed,
} from 'lucide-react';
import { GpsLocation, NearbyRouteMatch, GpsPreset } from '../../services/gpsLocationService';

interface GpsNearbyRoutesCardProps {
  userLocation: GpsLocation | null;
  isLocating: boolean;
  gpsError: string | null;
  isGpsActive: boolean;
  nearbyRoutes: NearbyRouteMatch[];
  nearestDepot: { depot: any; distanceFormatted: string } | null;
  filterRadiusMeters: number;
  filterMapToNearby: boolean;
  presets: GpsPreset[];
  selectedRouteId: string;
  onRequestGps: () => void;
  onSelectPreset: (preset: GpsPreset) => void;
  onClearGps: () => void;
  onSelectRoute: (routeId: string) => void;
  onSetRadius: (radius: number) => void;
  onToggleFilterMap: (enabled: boolean) => void;
  onRecenterGps: () => void;
  popoverMode?: boolean;
  onClose?: () => void;
  className?: string;
}

export const GpsNearbyRoutesCard: React.FC<GpsNearbyRoutesCardProps> = ({
  userLocation,
  isLocating,
  gpsError,
  isGpsActive,
  nearbyRoutes,
  nearestDepot,
  filterRadiusMeters,
  filterMapToNearby,
  presets,
  selectedRouteId,
  onRequestGps,
  onSelectPreset,
  onClearGps,
  onSelectRoute,
  onSetRadius,
  onToggleFilterMap,
  onRecenterGps,
  popoverMode = false,
  onClose,
  className = '',
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(popoverMode);
  const [showPresetsMenu, setShowPresetsMenu] = useState<boolean>(false);

  // If GPS is not active
  if (!isGpsActive || !userLocation) {
    if (popoverMode) {
      return (
        <div
          className={`pointer-events-auto w-full max-w-full sm:w-88 bg-[#0B0F17]/98 backdrop-blur-xl border border-slate-800 rounded-xl shadow-2xl overflow-hidden text-xs ${className}`}
        >
          <div className="px-3.5 py-3 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <LocateFixed className="w-4 h-4 text-sky-400" />
              <span className="font-semibold text-slate-100">Nearby Bus Routes</span>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 cursor-pointer"
                aria-label="Close GPS popover"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="p-3 space-y-3">
            <button
              type="button"
              onClick={onRequestGps}
              disabled={isLocating}
              className="w-full py-2 px-3 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isLocating ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5" />
              )}
              <span>{isLocating ? 'Locating you...' : 'Use My Current Location'}</span>
            </button>

            {gpsError && (
              <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-rose-950/60 border border-rose-800/70 text-rose-300 text-[11px]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                <span>{gpsError}</span>
              </div>
            )}

            <div className="pt-2 border-t border-slate-800/80">
              <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                Or jump to an NYC transit hub
              </div>
              <div className="space-y-1 max-h-52 overflow-y-auto">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectPreset(p);
                      setIsExpanded(true);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-800/80 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-100 truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">{p.description}</div>
                    </div>
                    <span className="text-[10px] text-slate-500 shrink-0">{p.borough}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className={`pointer-events-auto flex items-center gap-1.5 ${className}`}>
        <button
          type="button"
          onClick={onRequestGps}
          disabled={isLocating}
          title="Detect GPS location and show nearby bus routes"
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-sky-500/50 hover:border-sky-400 text-sky-400 font-semibold text-xs shadow-xl active:scale-95 transition-all cursor-pointer backdrop-blur-md group"
        >
          {isLocating ? (
            <RefreshCw className="w-4 h-4 text-sky-400 animate-spin" />
          ) : (
            <LocateFixed className="w-4 h-4 text-sky-400 group-hover:scale-110 transition-transform" />
          )}
          <span>{isLocating ? 'Acquiring GPS...' : 'GPS Nearby Routes'}</span>
        </button>

        {/* Preset Locations Quick Picker */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowPresetsMenu((v) => !v)}
            title="Choose NYC corridor or transit hub"
            className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-slate-700 text-slate-300 hover:text-white text-xs font-medium shadow-md backdrop-blur-md transition-all cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-amber-400" />
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {showPresetsMenu && (
            <div className="absolute top-full mt-2 left-0 sm:right-0 sm:left-auto w-64 bg-[#0B0F17]/98 border border-slate-700 rounded-xl shadow-2xl p-2 z-50 backdrop-blur-md text-xs animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-800">
                <span className="font-semibold text-slate-200">Simulate Location</span>
                <button
                  type="button"
                  onClick={() => setShowPresetsMenu(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1 max-h-56 overflow-y-auto no-scrollbar">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectPreset(p);
                      setShowPresetsMenu(false);
                      setIsExpanded(true);
                    }}
                    className="w-full text-left p-2 rounded-lg hover:bg-slate-800/80 transition-colors flex flex-col gap-0.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between font-semibold text-sky-300">
                      <span>{p.name}</span>
                      <span className="text-[10px] text-slate-400 font-normal">{p.borough}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 line-clamp-1">{p.description}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {gpsError && (
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-950/90 border border-rose-800 text-rose-300 text-[11px] max-w-xs truncate backdrop-blur-sm">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
            <span className="truncate">{gpsError}</span>
          </div>
        )}
      </div>
    );
  }

  // Active GPS State
  return (
    <div className={`pointer-events-auto flex flex-col w-full sm:w-auto max-w-full ${className}`}>
      {/* Minimized Pill Bar (Hidden in popoverMode) */}
      {!popoverMode && (
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-950/95 backdrop-blur-md border border-sky-500/60 shadow-2xl text-xs">
          <button
            type="button"
            onClick={onRecenterGps}
            title="Re-center map on GPS coordinates"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-semibold cursor-pointer transition-colors"
          >
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-sky-400" />
            </span>
            <span className="font-mono">{userLocation.name || 'GPS Active'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 cursor-pointer font-medium transition-colors"
          >
            <Bus className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {nearbyRoutes.length} Route{nearbyRoutes.length === 1 ? '' : 's'}
            </span>
            {isExpanded ? (
              <ChevronUp className="w-3 h-3 text-slate-400" />
            ) : (
              <ChevronDown className="w-3 h-3 text-slate-400" />
            )}
          </button>

          <button
            type="button"
            onClick={onClearGps}
            title="Close GPS route tracking"
            className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-900 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Expanded Details Card */}
      {(popoverMode || isExpanded) && (
        <div className={`${popoverMode ? '' : 'mt-2'} w-full max-w-full sm:w-96 max-h-[calc(100dvh-9.5rem)] sm:max-h-[75vh] flex flex-col bg-[#0A0E17]/98 backdrop-blur-xl border border-slate-800 rounded-xl shadow-2xl overflow-hidden z-40 animate-in fade-in zoom-in-95 duration-150`}>
          {/* Card Header */}
          <div className="p-3.5 border-b border-slate-800 bg-slate-900/40 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="p-1.5 rounded-lg bg-sky-500/15 text-sky-400 shrink-0">
                <LocateFixed className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-white flex items-center gap-1.5 truncate">
                  <span className="truncate">{userLocation.name || 'GPS Active'}</span>
                  {userLocation.isSimulated && (
                    <span className="text-[10px] font-mono px-1.5 py-0.2 bg-amber-950/80 text-amber-400 border border-amber-800/80 rounded font-normal shrink-0">
                      Simulated
                    </span>
                  )}
                </h3>
                <p className="text-[11px] text-slate-400 font-mono truncate">
                  {nearbyRoutes.length} nearby route{nearbyRoutes.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onClearGps}
                className="px-2 py-1 text-[11px] text-slate-400 hover:text-rose-300 rounded hover:bg-slate-800 cursor-pointer"
                title="Clear GPS location"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => (onClose ? onClose() : setIsExpanded(false))}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                aria-label="Close GPS card"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Nearest Depot Insight */}
          {nearestDepot && (
            <div className="px-3.5 py-2 bg-slate-900/60 border-b border-slate-800/80 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-slate-300 min-w-0 flex-1">
                <Building2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-[11px] truncate">
                  Closest Depot: <strong>{nearestDepot.depot.name}</strong>
                </span>
              </div>
              <span className="text-[11px] font-mono text-amber-300 font-bold shrink-0">
                {nearestDepot.distanceFormatted}
              </span>
            </div>
          )}

          {/* Search Radius & Filter Controls */}
          <div className="p-3 border-b border-slate-800 flex flex-col gap-2 bg-slate-950/40">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-xs">
              <span className="text-slate-300 font-medium shrink-0">Detection Radius:</span>
              <div className="grid grid-cols-4 sm:flex items-center gap-1">
                {[
                  { r: 800, label: '0.5 mi' },
                  { r: 1500, label: '0.9 mi' },
                  { r: 2500, label: '1.5 mi' },
                  { r: 4000, label: '2.5 mi' },
                ].map((item) => (
                  <button
                    key={item.r}
                    type="button"
                    onClick={() => onSetRadius(item.r)}
                    className={`px-1.5 sm:px-2 py-1 sm:py-0.5 rounded text-[11px] font-mono font-semibold text-center transition-colors cursor-pointer whitespace-nowrap ${
                      filterRadiusMeters === item.r
                        ? 'bg-sky-500 text-slate-950 font-bold'
                        : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer pt-1">
              <span className="min-w-0 truncate">Filter map to only nearby routes</span>
              <input
                type="checkbox"
                checked={filterMapToNearby}
                onChange={(e) => onToggleFilterMap(e.target.checked)}
                className="rounded accent-sky-400 w-4 h-4 shrink-0 cursor-pointer"
              />
            </label>
          </div>

          {/* Nearby Routes List */}
          <div className="flex-1 min-h-0 overflow-y-auto max-h-60 p-2 space-y-1.5 no-scrollbar">
            {nearbyRoutes.length === 0 ? (
              <div className="py-6 text-center text-slate-400 text-xs">
                <Bus className="w-6 h-6 mx-auto mb-2 text-slate-600" />
                <p>No bus routes found within {Math.round(filterRadiusMeters / 1000)} km.</p>
                <p className="text-[11px] text-slate-500 mt-1">Try increasing the search radius above.</p>
              </div>
            ) : (
              nearbyRoutes.map((m) => {
                const isSelected =
                  selectedRouteId === m.routeDef.route.id ||
                  selectedRouteId === m.routeDef.route.shortName;
                return (
                  <div
                    key={m.routeDef.route.id}
                    onClick={() => onSelectRoute(m.routeDef.route.id)}
                    className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-sky-950/70 border-sky-400 ring-1 ring-sky-400'
                        : 'bg-slate-900/60 hover:bg-slate-800/80 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-3.5 h-3.5 rounded-full shrink-0 shadow-sm"
                        style={{ backgroundColor: `#${m.routeDef.route.color}` }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-xs text-white font-mono">
                            {m.routeDef.route.shortName}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 font-mono">
                            {m.routeDef.route.borough}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                          {m.closestStop
                            ? `Near: ${m.closestStop.name}`
                            : m.routeDef.route.longName}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs font-mono font-bold text-sky-400 block">
                        {m.distanceFormatted}
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {m.routeDef.headwayMinutes}m headway
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Quick Actions Footer */}
          <div className="p-2.5 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onRecenterGps}
              className="flex-1 py-1.5 px-3 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Center on Me</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectRoute('ALL')}
              className="py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-medium transition-colors cursor-pointer"
            >
              Show All Routes
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
