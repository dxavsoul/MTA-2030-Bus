import React, { useState, useMemo, useEffect, useRef } from 'react';
import * as d3 from 'd3';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import {
  Gauge,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  TrendingDown,
  Minus,
  Bus,
  Clock,
  Sparkles,
  History,
  X,
} from 'lucide-react';
import { ObaRoute, SiriVehicleActivity } from '../../types/transit';
import { ROUTE_CATALOG } from '../../data/nycMtaCache';
import {
  getRealtimeRouteSpeedStats,
  RouteSpeedStats,
  RouteSpeed24hPoint,
} from '../../services/routeSpeedService';

interface RouteSpeedAnalyticsPanelProps {
  routes: ObaRoute[];
  activities: SiriVehicleActivity[];
  selectedRouteId: string;
  onSelectRoute: (routeId: string) => void;
  selectedDepotId?: string;
  onSelectDepot?: (depotId: string) => void;
  defaultExpanded?: boolean;
  onClose?: () => void;
  className?: string;
}

export const RouteSpeedAnalyticsPanel: React.FC<RouteSpeedAnalyticsPanelProps> = ({
  routes,
  activities,
  selectedRouteId,
  onSelectRoute,
  selectedDepotId,
  onSelectDepot,
  defaultExpanded,
  onClose,
  className = '',
}) => {
  const [isExpanded, setIsExpanded] = useState(() =>
    defaultExpanded !== undefined
      ? defaultExpanded
      : typeof window !== 'undefined'
      ? window.innerWidth >= 1024
      : false
  );
  const [compareHistorical, setCompareHistorical] = useState(true);
  const [activeSpeedTab, setActiveSpeedTab] = useState<'TIMELINE' | 'OVERVIEW' | 'BUSES'>('TIMELINE');

  // SVG Refs for D3 Renderings (Radial Gauge & Bus Distribution)
  const gaugeSvgRef = useRef<SVGSVGElement | null>(null);
  const busesSvgRef = useRef<SVGSVGElement | null>(null);

  // Calculate speed statistics for the selected route
  const stats: RouteSpeedStats = useMemo(() => {
    return getRealtimeRouteSpeedStats(selectedRouteId, activities);
  }, [selectedRouteId, activities]);

  // 24-hour trend summary statistics for the Recharts line graph
  const trend24hSummary = useMemo(() => {
    const pts = stats.last24hTrend;
    if (!pts.length) {
      return {
        avgMph: stats.realtimeAvgMph,
        peakPoint: null as RouteSpeed24hPoint | null,
        lowPoint: null as RouteSpeed24hPoint | null,
        yMax: 24,
      };
    }
    let sum = 0;
    let peak = pts[0];
    let low = pts[0];
    let maxVal = 0;

    for (const pt of pts) {
      sum += pt.avgSpeedMph;
      if (pt.avgSpeedMph > peak.avgSpeedMph) peak = pt;
      if (pt.avgSpeedMph < low.avgSpeedMph) low = pt;
      maxVal = Math.max(maxVal, pt.avgSpeedMph, pt.historicalMph, pt.lastWeekMph);
    }

    return {
      avgMph: Number((sum / pts.length).toFixed(1)),
      peakPoint: peak,
      lowPoint: low,
      yMax: Math.max(20, Math.ceil((maxVal + 2) / 5) * 5),
    };
  }, [stats]);

  const trendStrokeColor =
    stats.status === 'FASTER'
      ? '#10B981'
      : stats.status === 'CONGESTED'
      ? '#F43F5E'
      : '#38BDF8';

  // Grand Avenue Depot routes list for quick selection
  const grandAveRoutes = useMemo(() => {
    return ROUTE_CATALOG.filter((r) => r.route.depotId === 'GA').map((r) => r.route);
  }, []);

  // 1. D3 RADIAL VELOCITY GAUGE (Real-Time vs Historical Daily Average / Last Week)
  useEffect(() => {
    if (!gaugeSvgRef.current || !isExpanded || activeSpeedTab !== 'OVERVIEW') return;

    const svg = d3.select(gaugeSvgRef.current);
    svg.selectAll('*').remove();

    const width = 220;
    const height = 120;
    const radius = 95;

    const g = svg
      .append('g')
      .attr('transform', `translate(${width / 2}, ${height - 12})`);

    // Speed Scale: 0 to 25 mph mapped from -Math.PI / 2 to Math.PI / 2
    const maxScaleMph = 25;
    const angleScale = d3
      .scaleLinear()
      .domain([0, maxScaleMph])
      .range([-Math.PI / 2, Math.PI / 2])
      .clamp(true);

    // Background track arc
    const backgroundArc = d3
      .arc()
      .innerRadius(radius - 16)
      .outerRadius(radius)
      .startAngle(-Math.PI / 2)
      .endAngle(Math.PI / 2)
      .cornerRadius(8);

    g.append('path')
      .attr('d', backgroundArc as any)
      .attr('fill', '#1E293B')
      .attr('opacity', 0.85);

    // Historical Daily Average Arc (all-time benchmark band)
    const histAngle = angleScale(stats.historicalDailyAvgMph);
    const histArc = d3
      .arc()
      .innerRadius(radius - 16)
      .outerRadius(radius)
      .startAngle(-Math.PI / 2)
      .endAngle(histAngle)
      .cornerRadius(8);

    g.append('path')
      .attr('d', histArc as any)
      .attr('fill', '#38BDF8')
      .attr('opacity', compareHistorical ? 0.2 : 0.35);

    // If Compare Historical is ON: overlay Last Week's Average Arc & Tick
    if (compareHistorical) {
      const lwAngle = angleScale(stats.lastWeekAvgMph);
      const lwArc = d3
        .arc()
        .innerRadius(radius - 16)
        .outerRadius(radius)
        .startAngle(-Math.PI / 2)
        .endAngle(lwAngle)
        .cornerRadius(8);

      g.append('path')
        .attr('d', lwArc as any)
        .attr('fill', '#A855F7')
        .attr('opacity', 0.45);

      // Last Week benchmark tick line (Purple)
      const lwTickOuterX = Math.cos(lwAngle - Math.PI / 2) * (radius + 5);
      const lwTickOuterY = Math.sin(lwAngle - Math.PI / 2) * (radius + 5);
      const lwTickInnerX = Math.cos(lwAngle - Math.PI / 2) * (radius - 20);
      const lwTickInnerY = Math.sin(lwAngle - Math.PI / 2) * (radius - 20);

      g.append('line')
        .attr('x1', lwTickInnerX)
        .attr('y1', lwTickInnerY)
        .attr('x2', lwTickOuterX)
        .attr('y2', lwTickOuterY)
        .attr('stroke', '#C084FC')
        .attr('stroke-width', 2.5)
        .attr('stroke-dasharray', '3,2');

      // Small marker dot for Last Week tick
      g.append('circle')
        .attr('cx', lwTickOuterX)
        .attr('cy', lwTickOuterY)
        .attr('r', 2.5)
        .attr('fill', '#C084FC');
    }

    // Real-Time Speed Arc
    const rtAngle = angleScale(stats.realtimeAvgMph);
    const rtColor =
      stats.status === 'FASTER'
        ? '#10B981' // Emerald
        : stats.status === 'CONGESTED'
        ? '#F43F5E' // Rose
        : '#F59E0B'; // Amber

    const rtArc = d3
      .arc()
      .innerRadius(radius - 16)
      .outerRadius(radius)
      .startAngle(-Math.PI / 2)
      .endAngle(rtAngle)
      .cornerRadius(8);

    g.append('path')
      .attr('d', rtArc as any)
      .attr('fill', rtColor)
      .attr('opacity', 0.95);

    // Historical benchmark tick line (Sky)
    const tickOuterX = Math.cos(histAngle - Math.PI / 2) * (radius + 4);
    const tickOuterY = Math.sin(histAngle - Math.PI / 2) * (radius + 4);
    const tickInnerX = Math.cos(histAngle - Math.PI / 2) * (radius - 20);
    const tickInnerY = Math.sin(histAngle - Math.PI / 2) * (radius - 20);

    g.append('line')
      .attr('x1', tickInnerX)
      .attr('y1', tickInnerY)
      .attr('x2', tickOuterX)
      .attr('y2', tickOuterY)
      .attr('stroke', '#38BDF8')
      .attr('stroke-width', 2)
      .attr('stroke-dasharray', '2,2');

    // Central speed value text
    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('y', compareHistorical ? -22 : -16)
      .attr('fill', '#F8FAFC')
      .attr('font-size', '24px')
      .attr('font-weight', '800')
      .attr('font-family', 'monospace')
      .text(`${stats.realtimeAvgMph.toFixed(1)}`);

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('y', compareHistorical ? -8 : 0)
      .attr('fill', '#94A3B8')
      .attr('font-size', '9px')
      .attr('font-weight', '600')
      .attr('letter-spacing', '0.05em')
      .text('REAL-TIME MPH');

    // If Compare Historical is ON: show secondary comparison subtext
    if (compareHistorical) {
      const diff = stats.lastWeekDeltaMph;
      const diffSign = diff >= 0 ? '+' : '';
      const diffColor = diff >= 0 ? '#34D399' : '#F87171';

      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', 6)
        .attr('fill', diffColor)
        .attr('font-size', '9px')
        .attr('font-family', 'monospace')
        .attr('font-weight', '700')
        .text(`${diffSign}${diff.toFixed(1)} mph vs LW`);
    }

    // Min & Max scale labels
    g.append('text')
      .attr('x', -radius + 4)
      .attr('y', -4)
      .attr('fill', '#64748B')
      .attr('font-size', '9px')
      .attr('font-mono', 'true')
      .text('0');

    g.append('text')
      .attr('x', radius - 16)
      .attr('y', -4)
      .attr('fill', '#64748B')
      .attr('font-size', '9px')
      .attr('font-mono', 'true')
      .text('25');
  }, [stats, isExpanded, activeSpeedTab, compareHistorical]);

  // 2. 24-HOUR SPEED TREND LINE GRAPH IS RENDERED DECLARATIVELY VIA RECHARTS BELOW


  // 3. D3 INDIVIDUAL BUS SPEED DISTRIBUTION (With Last Week Benchmark Overlay)
  useEffect(() => {
    if (!busesSvgRef.current || !isExpanded || activeSpeedTab !== 'BUSES') return;

    const svg = d3.select(busesSvgRef.current);
    svg.selectAll('*').remove();

    const buses = stats.buses.slice(0, 6);
    if (!buses.length) return;

    const margin = { top: 12, right: 36, bottom: 20, left: 56 };
    const width = 310 - margin.left - margin.right;
    const height = Math.max(90, buses.length * 20) - margin.top - margin.bottom;

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const yScale = d3
      .scaleBand()
      .domain(buses.map((b) => b.vehicleNumber))
      .range([0, height])
      .padding(0.28);

    const maxSpeed = Math.max(
      22,
      d3.max(buses, (b) => b.speedMph) || 20,
      stats.lastWeekAvgMph + 2
    );
    const xScale = d3
      .scaleLinear()
      .domain([0, maxSpeed])
      .range([0, width]);

    // Benchmark vertical line for Historical Daily Average (Sky)
    const histX = xScale(stats.historicalDailyAvgMph);
    g.append('line')
      .attr('x1', histX)
      .attr('y1', 0)
      .attr('x2', histX)
      .attr('y2', height)
      .attr('stroke', '#38BDF8')
      .attr('stroke-width', 1.5)
      .attr('stroke-dasharray', '2,2')
      .attr('opacity', 0.8);

    // IF COMPARE HISTORICAL IS ON: Benchmark vertical line for Last Week Average (Purple)
    if (compareHistorical) {
      const lwX = xScale(stats.lastWeekAvgMph);
      g.append('line')
        .attr('x1', lwX)
        .attr('y1', 0)
        .attr('x2', lwX)
        .attr('y2', height)
        .attr('stroke', '#C084FC')
        .attr('stroke-width', 1.8)
        .attr('stroke-dasharray', '3,2');

      g.append('text')
        .attr('x', lwX)
        .attr('y', -3)
        .attr('text-anchor', 'middle')
        .attr('fill', '#C084FC')
        .attr('font-size', '8px')
        .attr('font-mono', 'true')
        .attr('font-weight', '700')
        .text('LW');
    }

    // Horizontal bars for each bus
    g.selectAll('.bus-bar')
      .data(buses)
      .enter()
      .append('rect')
      .attr('class', 'bus-bar')
      .attr('y', (d) => yScale(d.vehicleNumber) || 0)
      .attr('x', 0)
      .attr('height', yScale.bandwidth())
      .attr('width', (d) => Math.max(4, xScale(d.speedMph)))
      .attr('rx', 3)
      .attr('fill', (d) => {
        if (compareHistorical) {
          return d.speedMph >= stats.lastWeekAvgMph ? '#10B981' : '#F59E0B';
        }
        return d.speedMph >= stats.historicalDailyAvgMph ? '#10B981' : '#F59E0B';
      })
      .attr('opacity', 0.9);

    // Speed value text at end of each bar
    g.selectAll('.bus-label')
      .data(buses)
      .enter()
      .append('text')
      .attr('class', 'bus-label')
      .attr('x', (d) => xScale(d.speedMph) + 4)
      .attr('y', (d) => (yScale(d.vehicleNumber) || 0) + yScale.bandwidth() / 2 + 3)
      .attr('fill', '#E2E8F0')
      .attr('font-size', '9px')
      .attr('font-family', 'monospace')
      .attr('font-weight', '600')
      .text((d) => `${d.speedMph}`);

    // Y Axis (Bus numbers)
    const yAxis = d3
      .axisLeft(yScale)
      .tickFormat((d) => `#${d}`);

    g.append('g')
      .attr('color', '#94A3B8')
      .attr('font-size', '9px')
      .call(yAxis);
  }, [stats, isExpanded, activeSpeedTab, compareHistorical]);

  // Collapsed Minimal State
  if (!isExpanded) {
    return (
      <div
        className={`pointer-events-auto transition-all duration-200 ${className}`}
        role="region"
        aria-label="Collapsed route speed monitor"
      >
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-950/90 hover:bg-slate-900 backdrop-blur-md border border-slate-800 hover:border-slate-700 shadow-2xl text-xs text-slate-200 hover:text-white transition-all group"
          title="Expand Route Speed Velocity Analytics"
        >
          <div className="flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-emerald-400 group-hover:scale-110 transition-transform" />
            <span className="font-semibold tracking-tight">Speed Analytics:</span>
          </div>

          <div
            className="px-1.5 py-0.2 rounded text-[10px] font-mono font-bold border"
            style={{
              backgroundColor: `#${stats.routeColor}22`,
              color: `#${stats.routeColor}`,
              borderColor: `#${stats.routeColor}66`,
            }}
          >
            {stats.routeShortName}
          </div>

          <span className="font-mono font-bold text-emerald-400 tabular-nums">
            {stats.realtimeAvgMph.toFixed(1)} mph
          </span>

          {compareHistorical ? (
            <span className="text-[10px] text-purple-300 font-mono bg-purple-500/15 px-1.5 py-0.2 rounded border border-purple-500/30">
              LW: {stats.lastWeekAvgMph.toFixed(1)} mph
            </span>
          ) : (
            <span className="text-[10px] text-slate-400 font-mono">
              (hist: {stats.historicalDailyAvgMph} mph)
            </span>
          )}

          <ChevronUp className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-200 transition-colors ml-1" />
        </button>
      </div>
    );
  }

  return (
    <div
      className={`pointer-events-auto w-84 sm:w-88 max-w-[calc(100vw-2rem)] rounded-xl bg-slate-950/95 backdrop-blur-md border border-slate-800/90 shadow-2xl flex flex-col text-slate-200 transition-all duration-200 ${className}`}
      role="region"
      aria-label="Route speed velocity analytics panel"
    >
      {/* Header Bar */}
      <div className="px-3.5 py-2.5 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Gauge className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-bold text-slate-100 tracking-tight whitespace-nowrap">
                Route Speed Velocity
              </h3>
              <span
                className="px-1.5 py-0.2 rounded text-[10px] font-mono font-bold border shrink-0"
                style={{
                  backgroundColor: `#${stats.routeColor}22`,
                  color: `#${stats.routeColor}`,
                  borderColor: `#${stats.routeColor}66`,
                }}
              >
                {stats.routeShortName}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 truncate">
              {stats.routeLongName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => (onClose ? onClose() : setIsExpanded(false))}
            className="p-1 text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 rounded transition-colors cursor-pointer"
            title={onClose ? 'Close Speed Analytics' : 'Minimize Speed Analytics'}
            aria-label={onClose ? 'Close Speed Analytics Panel' : 'Minimize Speed Analytics Panel'}
          >
            {onClose ? <X className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Compare Historical Toggle Banner */}
      <div className="px-3 py-1.5 bg-slate-900/90 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <History className={`w-3.5 h-3.5 shrink-0 ${compareHistorical ? 'text-purple-400' : 'text-slate-500'}`} />
          <span className="text-[11px] font-semibold text-slate-200 truncate">
            Compare Historical
          </span>
          <span
            className={`text-[9px] px-1.5 py-0.2 rounded-full font-mono transition-colors ${
              compareHistorical
                ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                : 'bg-slate-800 text-slate-400 border border-slate-700/60'
            }`}
          >
            Last Week ({stats.lastWeekDateRange})
          </span>
        </div>

        {/* Switch Control */}
        <button
          type="button"
          role="switch"
          aria-checked={compareHistorical}
          onClick={() => setCompareHistorical(!compareHistorical)}
          className={`relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-1 focus:ring-purple-400 ${
            compareHistorical ? 'bg-purple-600' : 'bg-slate-700'
          }`}
          title="Toggle D3 overlay of last week's historical speeds vs today"
          aria-label="Toggle Compare Historical"
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-md transition-transform duration-200 ${
              compareHistorical ? 'translate-x-4' : 'translate-x-0.5'
            }`}
          />
        </button>
      </div>

      {/* Route Selector + Grand Avenue Quick Presets Banner */}
      <div className="px-3 py-1.5 bg-slate-900/50 border-b border-slate-800/70 space-y-1.5 text-[10px]">
        <div className="flex items-center gap-2">
          <label
            htmlFor="speed-analytics-route-select"
            className="text-slate-400 font-semibold shrink-0"
          >
            Route:
          </label>
          <select
            id="speed-analytics-route-select"
            value={selectedRouteId}
            onChange={(e) => onSelectRoute(e.target.value)}
            className="flex-1 min-w-0 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-md px-2 py-1 text-[11px] font-medium text-slate-100 outline-none cursor-pointer"
          >
            <option value="ALL">All Routes (NYC Fleet Composite)</option>
            {routes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.shortName} — {r.longName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          <span className="text-amber-400 font-semibold shrink-0 flex items-center gap-1">
            <Sparkles className="w-2.5 h-2.5" />
            Grand Ave:
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {grandAveRoutes.map((r) => {
              const isSelected = selectedRouteId === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    onSelectRoute(r.id);
                    if (onSelectDepot) onSelectDepot('GA');
                  }}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                  title={`Grand Avenue Depot: ${r.shortName} (${r.longName})`}
                >
                  {r.shortName}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Velocity Comparison Status Bar */}
      <div className="px-3 py-2 bg-slate-900/40 border-b border-slate-800/60 flex items-center justify-between text-xs">
        <div>
          <div className="text-[10px] text-slate-400">Today Real-Time</div>
          <div className="flex items-baseline gap-1 font-mono">
            <span className="text-base font-extrabold text-white">
              {stats.realtimeAvgMph.toFixed(1)}
            </span>
            <span className="text-[10px] text-slate-400">mph</span>
          </div>
        </div>

        <div className="text-center">
          <div className="text-[10px] text-slate-400">
            {compareHistorical ? "Last Week's Avg" : 'Historical Daily Avg'}
          </div>
          <div className="flex items-baseline justify-center gap-1 font-mono">
            <span
              className={`text-base font-bold ${
                compareHistorical ? 'text-purple-300' : 'text-sky-300'
              }`}
            >
              {compareHistorical
                ? stats.lastWeekAvgMph.toFixed(1)
                : stats.historicalDailyAvgMph.toFixed(1)}
            </span>
            <span className="text-[10px] text-slate-400">mph</span>
          </div>
        </div>

        <div className="text-right">
          <div className="text-[10px] text-slate-400">
            {compareHistorical ? 'vs Last Week' : 'Variance Delta'}
          </div>
          {compareHistorical ? (
            <div
              className={`flex items-center justify-end gap-0.5 font-mono text-xs font-bold ${
                stats.lastWeekStatus === 'FASTER'
                  ? 'text-emerald-400'
                  : stats.lastWeekStatus === 'CONGESTED'
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            >
              {stats.lastWeekStatus === 'FASTER' ? (
                <TrendingUp className="w-3 h-3" />
              ) : stats.lastWeekStatus === 'CONGESTED' ? (
                <TrendingDown className="w-3 h-3" />
              ) : (
                <Minus className="w-3 h-3" />
              )}
              <span>
                {stats.lastWeekDeltaMph > 0
                  ? `+${stats.lastWeekDeltaMph}`
                  : `${stats.lastWeekDeltaMph}`}{' '}
                mph
              </span>
            </div>
          ) : (
            <div
              className={`flex items-center justify-end gap-0.5 font-mono text-xs font-bold ${
                stats.status === 'FASTER'
                  ? 'text-emerald-400'
                  : stats.status === 'CONGESTED'
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            >
              {stats.status === 'FASTER' ? (
                <TrendingUp className="w-3 h-3" />
              ) : stats.status === 'CONGESTED' ? (
                <TrendingDown className="w-3 h-3" />
              ) : (
                <Minus className="w-3 h-3" />
              )}
              <span>
                {stats.deltaMph > 0 ? `+${stats.deltaMph}` : `${stats.deltaMph}`} mph
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Analytical Tab Toggle: 24h Trend (Recharts) / Gauge / Buses */}
      <div className="flex items-center border-b border-slate-800/70 px-2 pt-1 bg-slate-900/30 text-[10px]">
        <button
          type="button"
          onClick={() => setActiveSpeedTab('TIMELINE')}
          className={`flex-1 py-1.5 px-1.5 flex items-center justify-center gap-1 font-semibold border-b-2 transition-colors cursor-pointer ${
            activeSpeedTab === 'TIMELINE'
              ? 'border-sky-400 text-sky-300 bg-sky-500/10'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Clock className="w-3 h-3" />
          <span>24h Trend</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSpeedTab('OVERVIEW')}
          className={`flex-1 py-1.5 px-1.5 flex items-center justify-center gap-1 font-semibold border-b-2 transition-colors cursor-pointer ${
            activeSpeedTab === 'OVERVIEW'
              ? 'border-emerald-400 text-emerald-300 bg-emerald-500/10'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Gauge className="w-3 h-3" />
          <span>Speed Gauge</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSpeedTab('BUSES')}
          className={`flex-1 py-1.5 px-1.5 flex items-center justify-center gap-1 font-semibold border-b-2 transition-colors cursor-pointer ${
            activeSpeedTab === 'BUSES'
              ? 'border-amber-400 text-amber-300 bg-amber-500/10'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Bus className="w-3 h-3" />
          <span>Buses ({stats.activeBusCount})</span>
        </button>
      </div>

      {/* D3 VISUALIZATION DISPLAY AREA */}
      <div className="p-2.5 flex flex-col items-center justify-center min-h-[135px]">
        {/* Tab 1: D3 Radial Gauge */}
        {activeSpeedTab === 'OVERVIEW' && (
          <div className="flex flex-col items-center justify-center w-full">
            <svg
              ref={gaugeSvgRef}
              width={220}
              height={120}
              className="overflow-visible"
              aria-label="Real-time vs historical speed radial gauge"
            />
            <div className="w-full flex items-center justify-between text-[10px] text-slate-400 px-2 pt-1 border-t border-slate-800/60 mt-1">
              {compareHistorical ? (
                <>
                  <span className="flex items-center gap-1 text-purple-300 font-mono">
                    <span className="w-2 h-0.5 bg-purple-400 inline-block border border-purple-400" />
                    <span>LW: {stats.lastWeekAvgMph} mph</span>
                  </span>
                  <span className="flex items-center gap-1 text-sky-300 font-mono">
                    <span className="w-2 h-0.5 bg-sky-400 inline-block border border-sky-400" />
                    <span>Hist: {stats.historicalDailyAvgMph} mph</span>
                  </span>
                  <span
                    className={`font-semibold ${
                      stats.lastWeekStatus === 'FASTER'
                        ? 'text-emerald-400'
                        : stats.lastWeekStatus === 'CONGESTED'
                        ? 'text-rose-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {stats.lastWeekStatus === 'FASTER'
                      ? 'Ahead (+)'
                      : stats.lastWeekStatus === 'CONGESTED'
                      ? 'Delayed (-)'
                      : 'On Pace'}
                  </span>
                </>
              ) : (
                <>
                  <span className="flex items-center gap-1 text-sky-300">
                    <span className="w-2 h-0.5 bg-sky-400 border border-sky-400 inline-block" />
                    <span>Hist Avg: {stats.historicalDailyAvgMph} mph</span>
                  </span>
                  <span
                    className={`font-semibold ${
                      stats.status === 'FASTER'
                        ? 'text-emerald-400'
                        : stats.status === 'CONGESTED'
                        ? 'text-rose-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {stats.status === 'FASTER'
                      ? 'Pacing Optimal (+)'
                      : stats.status === 'CONGESTED'
                      ? 'Peak Delay (-)'
                      : 'Normal Flow'}
                  </span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Tab 1: Recharts 24-Hour Average Speed Trends Line Graph */}
        {activeSpeedTab === 'TIMELINE' && (
          <div className="flex flex-col w-full">
            <div className="flex items-center justify-between px-1 mb-1.5 text-[10px]">
              <span className="font-semibold text-slate-300">
                Last 24h Avg Speed ({stats.routeShortName})
              </span>
              <span className="font-mono text-slate-400 tabular-nums">
                mph · hourly
              </span>
            </div>

            <div
              className="w-full h-[175px]"
              role="img"
              aria-label={`Last 24 hours average speed trend line graph for ${stats.routeShortName}`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={stats.last24hTrend}
                  margin={{ top: 8, right: 10, left: -16, bottom: 2 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis
                    dataKey="timeLabel"
                    interval={3}
                    tick={{ fill: '#94A3B8', fontSize: 10 }}
                    axisLine={{ stroke: '#334155' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, trend24hSummary.yMax]}
                    tick={{ fill: '#94A3B8', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    tickCount={5}
                  />
                  <ReferenceLine
                    y={stats.historicalDailyAvgMph}
                    stroke="#38BDF8"
                    strokeDasharray="3 3"
                    strokeOpacity={0.55}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const pt = payload[0]?.payload as RouteSpeed24hPoint | undefined;
                      if (!pt) return null;
                      const compareBase = compareHistorical ? pt.lastWeekMph : pt.historicalMph;
                      const diff = Number((pt.avgSpeedMph - compareBase).toFixed(1));
                      return (
                        <div className="rounded-lg bg-slate-950/95 border border-slate-700/90 px-2.5 py-2 shadow-xl text-[11px] font-mono space-y-1">
                          <div className="font-sans font-semibold text-slate-100 border-b border-slate-800 pb-1">
                            {pt.fullTimeLabel}
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-slate-400">24h Avg:</span>
                            <span className="font-bold text-emerald-300">
                              {pt.avgSpeedMph.toFixed(1)} mph
                            </span>
                          </div>
                          {compareHistorical && (
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-slate-400">Last Week:</span>
                              <span className="text-purple-300">
                                {pt.lastWeekMph.toFixed(1)} mph
                              </span>
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-slate-400">Hist Base:</span>
                            <span className="text-sky-300">
                              {pt.historicalMph.toFixed(1)} mph
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3 pt-0.5 border-t border-slate-800/80">
                            <span className="text-slate-400">
                              {compareHistorical ? 'vs LW:' : 'vs Hist:'}
                            </span>
                            <span
                              className={`font-bold ${
                                diff >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {diff >= 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1)} mph
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="historicalMph"
                    name="Historical Avg"
                    stroke="#38BDF8"
                    strokeWidth={1.4}
                    strokeDasharray="2 3"
                    strokeOpacity={0.65}
                    dot={false}
                    activeDot={{ r: 3, fill: '#38BDF8', stroke: '#0F172A', strokeWidth: 1 }}
                    isAnimationActive={false}
                  />
                  {compareHistorical && (
                    <Line
                      type="monotone"
                      dataKey="lastWeekMph"
                      name="Last Week"
                      stroke="#C084FC"
                      strokeWidth={1.8}
                      strokeDasharray="5 3"
                      dot={false}
                      activeDot={{ r: 3.5, fill: '#C084FC', stroke: '#0F172A', strokeWidth: 1.5 }}
                      isAnimationActive={false}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="avgSpeedMph"
                    name="Last 24h Avg"
                    stroke={trendStrokeColor}
                    strokeWidth={2.4}
                    dot={(dotProps: any) => {
                      if (!dotProps?.payload?.isCurrentHour) {
                        return <g key={`empty-${dotProps.index}`} />;
                      }
                      return (
                        <g key={`now-${dotProps.index}`}>
                          <circle
                            cx={dotProps.cx}
                            cy={dotProps.cy}
                            r={6}
                            fill={trendStrokeColor}
                            fillOpacity={0.28}
                          />
                          <circle
                            cx={dotProps.cx}
                            cy={dotProps.cy}
                            r={3.5}
                            fill={trendStrokeColor}
                            stroke="#0F172A"
                            strokeWidth={1.8}
                          />
                        </g>
                      );
                    }}
                    activeDot={{
                      r: 4.5,
                      fill: trendStrokeColor,
                      stroke: '#0F172A',
                      strokeWidth: 2,
                    }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* 24h Summary Metrics Strip */}
            <div className="w-full grid grid-cols-3 gap-1.5 pt-2 mt-1 border-t border-slate-800/70 text-center">
              <div className="rounded-md bg-slate-900/70 border border-slate-800/80 px-1.5 py-1">
                <div className="text-[9px] text-slate-400">24h Mean</div>
                <div className="font-mono text-[11px] font-bold text-slate-100 tabular-nums">
                  {trend24hSummary.avgMph.toFixed(1)} mph
                </div>
              </div>
              <div className="rounded-md bg-slate-900/70 border border-slate-800/80 px-1.5 py-1">
                <div className="text-[9px] text-slate-400">
                  Peak ({trend24hSummary.peakPoint?.timeLabel ?? '--'})
                </div>
                <div className="font-mono text-[11px] font-bold text-emerald-400 tabular-nums">
                  {trend24hSummary.peakPoint
                    ? `${trend24hSummary.peakPoint.avgSpeedMph.toFixed(1)} mph`
                    : '--'}
                </div>
              </div>
              <div className="rounded-md bg-slate-900/70 border border-slate-800/80 px-1.5 py-1">
                <div className="text-[9px] text-slate-400">
                  Low ({trend24hSummary.lowPoint?.timeLabel ?? '--'})
                </div>
                <div className="font-mono text-[11px] font-bold text-rose-400 tabular-nums">
                  {trend24hSummary.lowPoint
                    ? `${trend24hSummary.lowPoint.avgSpeedMph.toFixed(1)} mph`
                    : '--'}
                </div>
              </div>
            </div>

            {/* Compact Legend */}
            <div className="w-full flex items-center justify-between text-[9px] text-slate-400 px-1 pt-1.5 mt-1 flex-wrap gap-x-2">
              <span className="flex items-center gap-1 font-mono" style={{ color: trendStrokeColor }}>
                <span
                  className="w-2.5 h-0.5 inline-block"
                  style={{ backgroundColor: trendStrokeColor }}
                />
                <span>24h Avg ({stats.realtimeAvgMph} now)</span>
              </span>
              {compareHistorical && (
                <span className="flex items-center gap-1 text-purple-300 font-mono">
                  <span className="w-2.5 h-0.5 bg-purple-400 inline-block border-b border-dashed" />
                  <span>Last Week</span>
                </span>
              )}
              <span className="flex items-center gap-1 text-sky-400/80 font-mono">
                <span className="w-2.5 h-0.5 bg-sky-400 inline-block border-b border-dotted" />
                <span>Hist Base</span>
              </span>
            </div>
          </div>
        )}

        {/* Tab 3: D3 Bus-by-Bus Speed Distribution */}
        {activeSpeedTab === 'BUSES' && (
          <div className="flex flex-col items-center justify-center w-full">
            {stats.buses.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No active coaches currently in service on this line
              </div>
            ) : (
              <>
                <svg
                  ref={busesSvgRef}
                  width={310}
                  height={Math.max(90, Math.min(6, stats.buses.length) * 20)}
                  className="overflow-visible"
                  aria-label="Individual coach speed distribution"
                />
                <div className="w-full flex items-center justify-between text-[10px] text-slate-400 px-2 pt-1 border-t border-slate-800/60 mt-1">
                  {compareHistorical ? (
                    <>
                      <span className="text-purple-300 font-mono text-[9px] flex items-center gap-1">
                        <span className="w-2 h-0.5 bg-purple-400 inline-block" />
                        <span>LW Avg: {stats.lastWeekAvgMph} mph</span>
                      </span>
                      <span className="text-emerald-400 font-mono text-[9px]">
                        {stats.buses.filter((b) => b.speedMph >= stats.lastWeekAvgMph).length}/{stats.buses.length} faster than LW
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-sky-300 font-mono text-[9px]">
                        Dashed line = {stats.historicalDailyAvgMph} mph daily benchmark
                      </span>
                      <span className="text-emerald-400 font-mono text-[9px]">
                        {stats.buses.filter((b) => b.speedMph >= stats.historicalDailyAvgMph).length}/{stats.buses.length} fast
                      </span>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Footer Corridor Benchmark Context */}
      <div className="px-3 py-1.5 bg-slate-950 border-t border-slate-800/80 rounded-b-xl flex items-center justify-between text-[10px] text-slate-400">
        <span className="truncate">
          {stats.depotId === 'GA' ? 'Grand Avenue Depot Fleet' : `${stats.borough || 'NYC'} Transit Grid`}
        </span>
        <button
          type="button"
          onClick={() => {
            onSelectRoute('MTA NYCT_B38');
            if (onSelectDepot) onSelectDepot('GA');
          }}
          className="text-amber-400 hover:text-amber-300 underline font-semibold shrink-0"
          title="Switch to Grand Avenue Depot B38 Corridor"
        >
          Grand Ave Hub
        </button>
      </div>
    </div>
  );
};
