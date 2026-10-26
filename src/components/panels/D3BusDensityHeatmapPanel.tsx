import React, { useState, useMemo } from 'react';
import {
  Flame,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Sliders,
  Layers,
  MapPin,
  TrendingDown,
  Navigation,
  Eye,
  EyeOff,
  Sparkles,
} from 'lucide-react';
import { SiriVehicleActivity } from '../../types/transit';
import {
  extractBusPoints,
  identifyCongestionBottlenecks,
  CongestionBottleneck,
} from '../../services/busDensityService';

interface D3BusDensityHeatmapPanelProps {
  activities: SiriVehicleActivity[];
  visible: boolean;
  onToggleVisible: (visible: boolean) => void;
  boroughFilter: 'ALL' | 'MANHATTAN' | 'BROOKLYN' | 'QUEENS' | 'MANHATTAN_BROOKLYN';
  onChangeBoroughFilter: (filter: 'ALL' | 'MANHATTAN' | 'BROOKLYN' | 'QUEENS' | 'MANHATTAN_BROOKLYN') => void;
  colorScheme: 'INFERNO' | 'TURBO' | 'YLORRD';
  onChangeColorScheme: (scheme: 'INFERNO' | 'TURBO' | 'YLORRD') => void;
  bandwidth: number;
  onChangeBandwidth: (val: number) => void;
  opacity: number;
  onChangeOpacity: (val: number) => void;
  onSelectRoute?: (routeId: string) => void;
  className?: string;
}

export const D3BusDensityHeatmapPanel: React.FC<D3BusDensityHeatmapPanelProps> = ({
  activities,
  visible,
  onToggleVisible,
  boroughFilter,
  onChangeBoroughFilter,
  colorScheme,
  onChangeColorScheme,
  bandwidth,
  onChangeBandwidth,
  opacity,
  onChangeOpacity,
  onSelectRoute,
  className = '',
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'BOTTLENECKS' | 'SETTINGS'>('BOTTLENECKS');

  const busPoints = useMemo(() => {
    return extractBusPoints(activities, boroughFilter);
  }, [activities, boroughFilter]);

  const bottlenecks = useMemo(() => {
    return identifyCongestionBottlenecks(busPoints);
  }, [busPoints]);

  const manhattanCount = useMemo(
    () => activities.filter((a) => a.MonitoredVehicleJourney.PublishedLineName?.startsWith('M') || a.MonitoredVehicleJourney.LineRef?.includes('_M')).length,
    [activities]
  );
  const brooklynCount = useMemo(
    () => activities.filter((a) => a.MonitoredVehicleJourney.PublishedLineName?.startsWith('B') || a.MonitoredVehicleJourney.LineRef?.includes('_B')).length,
    [activities]
  );

  return (
    <div
      className={`w-80 sm:w-96 rounded-xl border border-slate-800 bg-[#0B0F17]/95 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden text-slate-100 transition-all ${className}`}
    >
      {/* Header Contract */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-800/80 bg-slate-900/60">
        <div className="flex items-center gap-2">
          <div className={`p-1.5 rounded-md ${visible ? 'bg-orange-500/20 text-orange-400' : 'bg-slate-800 text-slate-400'}`}>
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold tracking-tight">D3 Density Heatmap</span>
              {visible && (
                <span className="font-mono text-[10px] text-orange-400 font-bold px-1 py-0.2 rounded bg-orange-950/60 border border-orange-800/60">
                  LIVE
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-400">
              {busPoints.length} buses · {bottlenecks.length} bottlenecks
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleVisible(!visible)}
            className={`px-2 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
              visible
                ? 'bg-orange-500 text-slate-950 border-orange-400 font-bold shadow-xs'
                : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            {visible ? 'Layer Active' : 'Enable Layer'}
          </button>
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1 text-slate-400 hover:text-slate-100 rounded transition-colors"
            title={isExpanded ? 'Collapse panel' : 'Expand panel'}
          >
            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="flex flex-col max-h-96 overflow-hidden">
          {/* Subheader: Borough Segmented Control */}
          <div className="p-2.5 border-b border-slate-800/80 bg-slate-950/40 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Borough Focus:</span>
              <div className="flex gap-1 font-mono text-[10px]">
                <span className="text-sky-400">MN: {manhattanCount}</span>
                <span>·</span>
                <span className="text-amber-400">BK: {brooklynCount}</span>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1 p-0.5 bg-slate-900 border border-slate-800 rounded-lg text-[10px] font-medium">
              <button
                type="button"
                onClick={() => onChangeBoroughFilter('MANHATTAN_BROOKLYN')}
                className={`py-1 rounded text-center truncate transition-colors ${
                  boroughFilter === 'MANHATTAN_BROOKLYN'
                    ? 'bg-sky-400 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                MN + BK
              </button>
              <button
                type="button"
                onClick={() => onChangeBoroughFilter('MANHATTAN')}
                className={`py-1 rounded text-center truncate transition-colors ${
                  boroughFilter === 'MANHATTAN'
                    ? 'bg-sky-400 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Manhattan
              </button>
              <button
                type="button"
                onClick={() => onChangeBoroughFilter('BROOKLYN')}
                className={`py-1 rounded text-center truncate transition-colors ${
                  boroughFilter === 'BROOKLYN'
                    ? 'bg-sky-400 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Brooklyn
              </button>
              <button
                type="button"
                onClick={() => onChangeBoroughFilter('ALL')}
                className={`py-1 rounded text-center truncate transition-colors ${
                  boroughFilter === 'ALL'
                    ? 'bg-sky-400 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                All NYC
              </button>
            </div>

            {/* D3 Density Scale Gradient Bar */}
            <div className="pt-1">
              <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1 font-mono">
                <span>0 buses/km² (Free Flow)</span>
                <span className="text-orange-400 font-semibold">12+ (Congested Hotspot)</span>
              </div>
              <div
                className="h-2 rounded-full w-full border border-slate-700/60 shadow-inner"
                style={{
                  background:
                    colorScheme === 'TURBO'
                      ? 'linear-gradient(to right, #30123b, #4686fb, #1ae4b6, #a2fc3c, #fbb41a, #e4460a, #7a0403)'
                      : colorScheme === 'YLORRD'
                      ? 'linear-gradient(to right, #ffffb2, #fed976, #feb24c, #fd8d3c, #f03b20, #bd0026)'
                      : 'linear-gradient(to right, #000004, #320a5e, #781c6d, #bb3754, #ed6925, #fcb014, #fcffa4)',
                }}
              />
            </div>
          </div>

          {/* Tab buttons */}
          <div className="flex border-b border-slate-800 text-xs font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('BOTTLENECKS')}
              className={`flex-1 py-1.5 text-center transition-colors border-b-2 ${
                activeTab === 'BOTTLENECKS'
                  ? 'border-orange-400 text-orange-400 font-semibold bg-orange-500/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Congestion Bottlenecks ({bottlenecks.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('SETTINGS')}
              className={`flex-1 py-1.5 text-center transition-colors border-b-2 ${
                activeTab === 'SETTINGS'
                  ? 'border-sky-400 text-sky-400 font-semibold bg-sky-500/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Heatmap Settings
            </button>
          </div>

          {/* Tab Body */}
          <div className="flex-1 overflow-y-auto p-3">
            {activeTab === 'BOTTLENECKS' && (
              <div className="space-y-2">
                {bottlenecks.map((bn) => {
                  const isSevere = bn.severity === 'SEVERE';
                  const isHigh = bn.severity === 'HIGH';

                  return (
                    <div
                      key={bn.id}
                      className={`p-2.5 rounded-lg border text-xs space-y-1.5 transition-colors ${
                        isSevere
                          ? 'bg-rose-950/40 border-rose-600/60 hover:border-rose-500'
                          : isHigh
                          ? 'bg-amber-950/30 border-amber-600/50 hover:border-amber-400'
                          : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.2 rounded font-mono font-bold text-[10px] ${
                                isSevere
                                  ? 'bg-rose-900/80 text-rose-300 border border-rose-700'
                                  : isHigh
                                  ? 'bg-amber-900/80 text-amber-300 border border-amber-700'
                                  : 'bg-sky-900/80 text-sky-300 border border-sky-700'
                              }`}
                            >
                              {bn.severity}
                            </span>
                            <span className="font-semibold text-slate-100">{bn.corridorName}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                            {bn.borough} · Routes: {bn.affectedRoutes.join(', ')}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectRoute?.(bn.dominantRoute)}
                          className="px-2 py-1 rounded text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 transition-colors whitespace-nowrap"
                        >
                          Focus
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-300 pt-1 border-t border-slate-800/60">
                        <span>Cluster: {bn.busCount} buses bunched</span>
                        <span
                          className={`font-bold ${
                            isSevere ? 'text-rose-400' : isHigh ? 'text-amber-400' : 'text-emerald-400'
                          }`}
                        >
                          Avg Speed: {bn.avgSpeedMph} mph
                        </span>
                      </div>
                    </div>
                  );
                })}

                {bottlenecks.length === 0 && (
                  <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-lg">
                    No severe congestion bottlenecks detected in {boroughFilter.replace('_', ' & ')}.
                    Bus flow is moving smoothly.
                  </div>
                )}
              </div>
            )}

            {activeTab === 'SETTINGS' && (
              <div className="space-y-3.5 text-xs">
                {/* Color Scheme */}
                <div>
                  <label className="block text-slate-400 text-[11px] font-medium mb-1.5">
                    D3 Heatmap Color Palette:
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['INFERNO', 'TURBO', 'YLORRD'] as const).map((scheme) => (
                      <button
                        key={scheme}
                        type="button"
                        onClick={() => onChangeColorScheme(scheme)}
                        className={`py-1 px-2 rounded text-[11px] font-mono border transition-colors ${
                          colorScheme === scheme
                            ? 'bg-sky-950 text-sky-300 border-sky-400 font-bold'
                            : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                        }`}
                      >
                        {scheme}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Bandwidth / Radius */}
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Kernel Bandwidth / Radius:</span>
                    <span className="font-mono text-slate-200">{bandwidth}px</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={55}
                    step={5}
                    value={bandwidth}
                    onChange={(e) => onChangeBandwidth(Number(e.target.value))}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>

                {/* Layer Opacity */}
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Heatmap Opacity:</span>
                    <span className="font-mono text-slate-200">{Math.round(opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={0.9}
                    step={0.05}
                    value={opacity}
                    onChange={(e) => onChangeOpacity(Number(e.target.value))}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
