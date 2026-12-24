import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import useSWR from 'swr';
import {
  RefreshCw,
  Layers,
  Eye,
  Compass,
  RotateCcw,
  Shield,
  Bell,
  Sparkles,
  User,
  UserPlus,
  LogIn,
  LogOut,
  Building2,
  Bus,
  ChevronDown,
  ChevronUp,
  Palette,
  Gauge,
  LocateFixed,
  X,
  Search,
  Pause,
  Play,
  Zap,
} from 'lucide-react';
import { SiriVehicleActivity } from './types/transit';
import { useGpsLocation } from './hooks/useGpsLocation';
import { GpsNearbyRoutesCard } from './components/panels/GpsNearbyRoutesCard';
import {
  fetchEnvConfigStatus,
  fetchMtaDepotsAndRoutes,
  fetchSiriMonitoredVehicleJourney,
  fetchSiriVehicleMonitoring,
  normalizeSiriVehicleActivity,
} from './services/siriApi';
import {
  fetchObaScheduleForRoute,
  fetchObaStopsForRoute,
} from './services/oneBusAwayApi';
import {
  MTA_DEPOTS,
  ROUTE_CATALOG,
  generateMonitoredVehicleJourneyTrace,
  generateObaScheduleForRoute,
  generateSiriVehicleMonitoringPayload,
} from './data/nycMtaCache';
import {
  CameraPresetMode,
  NYC3DCityscapeCanvas,
} from './components/map/NYC3DCityscapeCanvas';
import { GoogleMapsWebGLCanvas } from './components/map/GoogleMapsWebGLCanvas';
import {
  DepotCommandPanel,
  LeftSidebarTab,
} from './components/panels/DepotCommandPanel';
import { BusJourneyInspector } from './components/panels/BusJourneyInspector';
import { SiriBlueprintModal } from './components/panels/SiriBlueprintModal';
import { RouteColorLegendPanel } from './components/panels/RouteColorLegendPanel';
import { RouteSpeedAnalyticsPanel } from './components/panels/RouteSpeedAnalyticsPanel';
import { AdminDashboardView } from './components/admin/AdminDashboardView';
import { CommuterAlertsModal } from './components/panels/CommuterAlertsModal';
import { TransitAlertBannerOverlay } from './components/panels/TransitAlertBannerOverlay';
import { useAuth } from './context/AuthContext';
import {
  subscribeDepotRouteOverrides,
  subscribeAdWordsCampaigns,
  subscribeTransitAlerts,
} from './services/firebaseClient';
import { AdWordsCampaign, TransitAlert } from './types/admin';

export default function App() {
  const { currentUser, isAdmin, signIn, signOut } = useAuth();
  const [activeView, setActiveView] = useState<'LIVE_MAP' | 'ADMIN_DASHBOARD'>('LIVE_MAP');
  const [isCommuterAlertsOpen, setIsCommuterAlertsOpen] = useState<boolean>(false);

  // Firestore Live States
  const [depotOverrides, setDepotOverrides] = useState<Record<string, string>>({});
  const [adwordsCampaigns, setAdwordsCampaigns] = useState<AdWordsCampaign[]>([]);
  const [transitAlerts, setTransitAlerts] = useState<TransitAlert[]>([]);

  // Default to ALL NYC Depots so all routes across Queens, Brooklyn, and Manhattan appear immediately on the map
  const [selectedDepotId, setSelectedDepotId] = useState<string>('ALL');
  const [selectedRouteId, setSelectedRouteId] = useState<string>('ALL');
  const [selectedVehicleRef, setSelectedVehicleRef] = useState<string | null>(null);
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<LeftSidebarTab>('DEPOT_COMMAND');
  const [mobileTab, setMobileTab] = useState<'MAP' | 'PANEL'>('MAP');
  const [mobileOverlay, setMobileOverlay] = useState<'NONE' | 'LEGEND' | 'SPEED' | 'GPS'>('NONE');
  const [isLayerControlsOpen, setIsLayerControlsOpen] = useState<boolean>(false);

  // GPS Location & Nearby Routes Hook
  const gps = useGpsLocation();
  const [gpsCenterTrigger, setGpsCenterTrigger] = useState<number>(0);

  const [buildingOpacity, setBuildingOpacity] = useState<number>(0.25);
  const [showBuildings, setShowBuildings] = useState<boolean>(true);
  const [showRouteShapes, setShowRouteShapes] = useState<boolean>(true);
  const [showStops, setShowStops] = useState<boolean>(true);
  const [routeShapeFilter, setRouteShapeFilter] = useState<string>('');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetMode>('STREET_3D');

  // Count of routes matching the routeShapeFilter
  const matchingRouteCount = useMemo(() => {
    const q = routeShapeFilter.trim().toLowerCase();
    if (!q) return ROUTE_CATALOG.length;
    return ROUTE_CATALOG.filter(
      (def) =>
        def.route.shortName.toLowerCase().includes(q) ||
        def.route.id.toLowerCase().includes(q) ||
        (def.route.longName && def.route.longName.toLowerCase().includes(q))
    ).length;
  }, [routeShapeFilter]);
  const [cameraResetTrigger, setCameraResetTrigger] = useState<number>(0);
  const [renderEngine, setRenderEngine] = useState<'NYC_3D_CACHE' | 'GOOGLE_MAPS_WEBGL'>(
    'GOOGLE_MAPS_WEBGL'
  );

  const [isBlueprintOpen, setIsBlueprintOpen] = useState<boolean>(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(false);
  const [pollIntervalSec, setPollIntervalSec] = useState<10 | 15>(10);

  // Auto-Sync state: global switch + per-route disabled list (persisted in localStorage for mobile battery/API savings)
  const [isGlobalAutoSyncEnabled, setIsGlobalAutoSyncEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('mta_auto_sync_global');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [pausedAutoSyncRoutes, setPausedAutoSyncRoutes] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('mta_auto_sync_paused_routes');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isAutoSyncMenuOpen, setIsAutoSyncMenuOpen] = useState<boolean>(false);
  const [autoSyncRouteSearch, setAutoSyncRouteSearch] = useState<string>('');
  const frozenRouteActivitiesRef = useRef<Record<string, SiriVehicleActivity[]>>({});

  useEffect(() => {
    try {
      localStorage.setItem('mta_auto_sync_global', JSON.stringify(isGlobalAutoSyncEnabled));
    } catch {
      // Ignore storage errors in restricted WebViews
    }
  }, [isGlobalAutoSyncEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem('mta_auto_sync_paused_routes', JSON.stringify(pausedAutoSyncRoutes));
    } catch {
      // Ignore storage errors in restricted WebViews
    }
  }, [pausedAutoSyncRoutes]);

  useEffect(() => {
    const handleQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Subscribe to live Firestore admin changes
  useEffect(() => {
    const unsubOverrides = subscribeDepotRouteOverrides(setDepotOverrides);
    const unsubAds = subscribeAdWordsCampaigns(setAdwordsCampaigns);
    const unsubAlerts = subscribeTransitAlerts(setTransitAlerts);

    return () => {
      unsubOverrides();
      unsubAds();
      unsubAlerts();
    };
  }, []);

  const { data: envConfig } = useSWR('env-config', fetchEnvConfigStatus, {
    revalidateOnFocus: false,
  });

  const { data: depotsData, mutate: mutateDepots } = useSWR('mta-depots', fetchMtaDepotsAndRoutes, {
    fallbackData: {
      depots: MTA_DEPOTS,
      routes: ROUTE_CATALOG.map((r) => r.route),
      timestamp: new Date().toISOString(),
    },
    revalidateOnFocus: false,
  });

  const rawDepots = depotsData?.depots ?? MTA_DEPOTS;
  const rawRoutes = depotsData?.routes ?? ROUTE_CATALOG.map((r) => r.route);

  // Dynamically overlay admin depot assignments from Firestore
  const routes = useMemo(() => {
    return rawRoutes.map((r) => {
      const overrideDepot = depotOverrides[r.id];
      if (overrideDepot && overrideDepot !== r.depotId) {
        return { ...r, depotId: overrideDepot };
      }
      return r;
    });
  }, [rawRoutes, depotOverrides]);

  const depots = useMemo(() => {
    return rawDepots.map((d) => {
      const assigned = routes.filter((r) => r.depotId === d.id).map((r) => r.id);
      return {
        ...d,
        assignedRouteIds: assigned.length > 0 ? assigned : d.assignedRouteIds,
      };
    });
  }, [rawDepots, routes]);

  const selectedDepot = useMemo(
    () => depots.find((d) => d.id === selectedDepotId) || null,
    [depots, selectedDepotId]
  );

  const fallbackSiriPayload = useMemo(
    () =>
      generateSiriVehicleMonitoringPayload({
        depotId: selectedDepotId,
        lineRef: selectedRouteId,
      }),
    [selectedDepotId, selectedRouteId]
  );

  const pausedRoutesSet = useMemo(() => new Set(pausedAutoSyncRoutes), [pausedAutoSyncRoutes]);

  // Determine whether automatic polling should run for the current route/depot selection
  const isCurrentSelectionAutoSyncActive = useMemo(() => {
    if (!isGlobalAutoSyncEnabled) return false;
    if (selectedRouteId !== 'ALL') {
      return !pausedRoutesSet.has(selectedRouteId);
    }
    const scopedRouteIds = selectedDepot
      ? selectedDepot.assignedRouteIds
      : routes.map((r) => r.id);
    if (scopedRouteIds.length === 0) return true;
    return scopedRouteIds.some((id) => !pausedRoutesSet.has(id));
  }, [isGlobalAutoSyncEnabled, selectedRouteId, pausedRoutesSet, selectedDepot, routes]);

  const effectiveRefreshIntervalMs = isCurrentSelectionAutoSyncActive
    ? pollIntervalSec * 1000
    : 0;

  const {
    data: siriPayload,
    isValidating: isPollingSiri,
    mutate: refreshSiriNow,
  } = useSWR(
    ['siri-vehicle-monitoring', selectedDepotId, selectedRouteId],
    () =>
      fetchSiriVehicleMonitoring({
        depotId: selectedDepotId,
        lineRef: selectedRouteId,
        detailLevel: 'calls',
      }),
    {
      fallbackData: fallbackSiriPayload,
      refreshInterval: effectiveRefreshIntervalMs,
      revalidateOnFocus: false,
      keepPreviousData: true,
    }
  );

  const rawActivities =
    siriPayload?.Siri?.ServiceDelivery?.VehicleMonitoringDelivery?.[0]?.VehicleActivity ??
    fallbackSiriPayload.Siri.ServiceDelivery.VehicleMonitoringDelivery[0].VehicleActivity;

  const deduplicatedActivities = useMemo(() => {
    const seen = new Set<string>();
    const normalized: SiriVehicleActivity[] = [];
    for (const raw of rawActivities) {
      const a = normalizeSiriVehicleActivity(raw);
      const ref = a?.MonitoredVehicleJourney?.VehicleRef;
      if (!ref || seen.has(ref)) continue;
      seen.add(ref);
      normalized.push(a);
    }
    return normalized;
  }, [rawActivities]);

  // Keep frozen snapshots for routes with Auto-Sync disabled so paused routes don't update in ALL-routes mode
  const activities = useMemo(() => {
    const byRoute: Record<string, SiriVehicleActivity[]> = {};
    for (const act of deduplicatedActivities) {
      const lineRef = act.MonitoredVehicleJourney.LineRef;
      if (!byRoute[lineRef]) byRoute[lineRef] = [];
      byRoute[lineRef].push(act);
    }

    // Update cached snapshot for any active (non-paused) route
    for (const [lineRef, routeActs] of Object.entries(byRoute)) {
      if (!pausedRoutesSet.has(lineRef) || !frozenRouteActivitiesRef.current[lineRef]) {
        frozenRouteActivitiesRef.current[lineRef] = routeActs;
      }
    }

    if (pausedRoutesSet.size === 0) {
      return deduplicatedActivities;
    }

    const result: SiriVehicleActivity[] = [];
    const seenVehicles = new Set<string>();

    // Include live activities for non-paused routes
    for (const act of deduplicatedActivities) {
      const lineRef = act.MonitoredVehicleJourney.LineRef;
      const vRef = act.MonitoredVehicleJourney.VehicleRef;
      if (!pausedRoutesSet.has(lineRef)) {
        if (!seenVehicles.has(vRef)) {
          seenVehicles.add(vRef);
          result.push(act);
        }
      }
    }

    // Include frozen snapshot activities for paused routes
    for (const pausedRouteId of pausedRoutesSet) {
      if (selectedRouteId !== 'ALL' && selectedRouteId !== pausedRouteId) continue;
      const frozen = frozenRouteActivitiesRef.current[pausedRouteId] || byRoute[pausedRouteId] || [];
      for (const act of frozen) {
        const vRef = act.MonitoredVehicleJourney.VehicleRef;
        if (!seenVehicles.has(vRef)) {
          seenVehicles.add(vRef);
          result.push(act);
        }
      }
    }

    return result;
  }, [deduplicatedActivities, pausedRoutesSet, selectedRouteId]);

  const toggleRouteAutoSync = useCallback(
    (routeId: string) => {
      setPausedAutoSyncRoutes((prev) => {
        const isPaused = prev.includes(routeId);
        if (isPaused) {
          return prev.filter((id) => id !== routeId);
        } else {
          // Snapshot current activities for this route before pausing
          const currentForRoute = deduplicatedActivities.filter(
            (a) => a.MonitoredVehicleJourney.LineRef === routeId
          );
          if (currentForRoute.length > 0) {
            frozenRouteActivitiesRef.current[routeId] = currentForRoute;
          }
          return [...prev, routeId];
        }
      });
    },
    [deduplicatedActivities]
  );

  const pauseAllRoutesAutoSync = useCallback(() => {
    const allIds = routes.map((r) => r.id);
    setPausedAutoSyncRoutes(allIds);
  }, [routes]);

  const resumeAllRoutesAutoSync = useCallback(() => {
    setPausedAutoSyncRoutes([]);
    setIsGlobalAutoSyncEnabled(true);
  }, []);

  // Filter activities to nearby routes when GPS is active and user wants map focused on their location
  const displayActivities = useMemo(() => {
    if (
      gps.filterMapToNearby &&
      gps.isGpsActive &&
      gps.nearbyRoutes.length > 0 &&
      selectedRouteId === 'ALL'
    ) {
      const nearbyRouteIds = new Set(
        gps.nearbyRoutes.flatMap((m) => [m.routeDef.route.id, m.routeDef.route.shortName])
      );
      const filtered = activities.filter(
        (a) =>
          nearbyRouteIds.has(a.MonitoredVehicleJourney.LineRef) ||
          nearbyRouteIds.has(a.MonitoredVehicleJourney.PublishedLineName)
      );
      return filtered.length > 0 ? filtered : activities;
    }
    return activities;
  }, [activities, gps.filterMapToNearby, gps.isGpsActive, gps.nearbyRoutes, selectedRouteId]);

  const fallbackJourneyTrace = useMemo(
    () => (selectedVehicleRef ? generateMonitoredVehicleJourneyTrace(selectedVehicleRef) : null),
    [selectedVehicleRef]
  );

  const selectedVehicleActivity = useMemo(
    () =>
      selectedVehicleRef
        ? activities.find((a) => a.MonitoredVehicleJourney.VehicleRef === selectedVehicleRef) ?? null
        : null,
    [activities, selectedVehicleRef]
  );

  const isSelectedVehicleRouteAutoSyncActive = useMemo(() => {
    if (!isCurrentSelectionAutoSyncActive) return false;
    if (!selectedVehicleActivity) return true;
    return !pausedRoutesSet.has(selectedVehicleActivity.MonitoredVehicleJourney.LineRef);
  }, [isCurrentSelectionAutoSyncActive, selectedVehicleActivity, pausedRoutesSet]);

  const { data: journeyTrace, isLoading: isLoadingTrace } = useSWR(
    selectedVehicleRef ? ['siri-monitored-journey', selectedVehicleRef] : null,
    () => fetchSiriMonitoredVehicleJourney(selectedVehicleRef!),
    {
      fallbackData: fallbackJourneyTrace ?? undefined,
      refreshInterval: isSelectedVehicleRouteAutoSyncActive ? pollIntervalSec * 1000 : 0,
      revalidateOnFocus: false,
      keepPreviousData: true,
    }
  );

  const effectiveScheduleRouteId = useMemo(() => {
    if (selectedRouteId !== 'ALL') return selectedRouteId;
    if (selectedDepot && selectedDepot.assignedRouteIds.length > 0) {
      return selectedDepot.assignedRouteIds[0];
    }
    return 'MTA NYCT_Q44+';
  }, [selectedRouteId, selectedDepot]);

  const { data: obaStopsRes } = useSWR(
    ['oba-stops-for-route', effectiveScheduleRouteId],
    () => fetchObaStopsForRoute(effectiveScheduleRouteId),
    { revalidateOnFocus: false }
  );

  const { data: obaScheduleRes } = useSWR(
    ['oba-schedule-for-route', effectiveScheduleRouteId],
    () => fetchObaScheduleForRoute(effectiveScheduleRouteId),
    { revalidateOnFocus: false }
  );

  const routeStops = useMemo(() => {
    if (obaStopsRes?.data?.references?.stops?.length) {
      return obaStopsRes.data.references.stops;
    }
    return (
      ROUTE_CATALOG.find((r) => r.route.id === effectiveScheduleRouteId)?.stops ??
      ROUTE_CATALOG[0].stops
    );
  }, [obaStopsRes, effectiveScheduleRouteId]);

  const routeSchedule = useMemo(() => {
    if (obaScheduleRes?.data?.entry) {
      return obaScheduleRes.data.entry;
    }
    return generateObaScheduleForRoute(effectiveScheduleRouteId);
  }, [obaScheduleRes, effectiveScheduleRouteId]);

  const handleSelectDepot = useCallback((depotId: string) => {
    setSelectedDepotId(depotId);
    setSelectedRouteId('ALL');
    setSelectedVehicleRef(null);
  }, []);

  const handleSelectRoute = useCallback(
    (routeId: string) => {
      setSelectedRouteId(routeId);
      if (routeId !== 'ALL') {
        const routeObj = routes.find((r) => r.id === routeId || r.shortName === routeId);
        if (routeObj && selectedDepotId !== 'ALL' && routeObj.depotId !== selectedDepotId) {
          setSelectedDepotId(routeObj.depotId);
        }
      }
    },
    [routes, selectedDepotId]
  );

  const handleSelectVehicle = useCallback((vehicleRef: string | null) => {
    setSelectedVehicleRef(vehicleRef);
  }, []);

  const handleSelectRouteFromPanel = useCallback(
    (routeId: string) => {
      handleSelectRoute(routeId);
      setMobileTab('MAP');
    },
    [handleSelectRoute]
  );

  const handleSelectVehicleFromPanel = useCallback(
    (vehicleRef: string | null) => {
      handleSelectVehicle(vehicleRef);
      if (vehicleRef) {
        setMobileTab('MAP');
      }
    },
    [handleSelectVehicle]
  );

  const clientGoogleMapsKey =
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ||
    envConfig?.googleMapsApiKey ||
    '';

  return (
    <div className="flex flex-col w-screen h-screen bg-[#0B0F17] text-slate-100 overflow-hidden">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Bar Contract: 1 row, 3 zones separated by gap-8 */}
      {/* Top Bar Contract: 1 row, 3 zones separated by gap-8 */}
      <header className="h-14 shrink-0 flex items-center justify-between gap-4 md:gap-8 px-4 md:px-6 border-b border-slate-800/90 bg-[#0B0F17] z-40">
        <div className="flex items-center gap-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('LIVE_MAP');
              setCameraResetTrigger((c) => c + 1);
            }}
            className="text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 font-display flex items-center gap-2"
          >
            <span>MetroGlass NYC</span>
          </a>

          {/* Primary View Switcher: 2D Map vs 3D Map vs Administration */}
          <div
            role="group"
            aria-label="Workspace and Map View Switcher"
            className="flex items-center p-1 bg-slate-900/95 border border-slate-800 rounded-lg gap-1"
          >
            <button
              type="button"
              onClick={() => {
                setActiveView('LIVE_MAP');
                setRenderEngine('GOOGLE_MAPS_WEBGL');
              }}
              title="Interactive 2D Street Map"
              className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                activeView === 'LIVE_MAP' && renderEngine === 'GOOGLE_MAPS_WEBGL'
                  ? 'bg-sky-400 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>2D Map</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('LIVE_MAP');
                setRenderEngine('NYC_3D_CACHE');
                setShowBuildings(true);
              }}
              title="Interactive 3D Digital Twin Map"
              className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                activeView === 'LIVE_MAP' && renderEngine === 'NYC_3D_CACHE'
                  ? 'bg-sky-400 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>3D Map</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('ADMIN_DASHBOARD')}
              title="Operations & Depot Administration"
              className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                activeView === 'ADMIN_DASHBOARD'
                  ? 'bg-sky-400 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
              }`}
            >
              <Shield className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Administration</span>
            </button>
          </div>
        </div>

        {activeView === 'LIVE_MAP' ? (
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-400">
            <button
              type="button"
              onClick={() => setLeftTab('DEPOT_COMMAND')}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline ${
                leftTab === 'DEPOT_COMMAND' ? 'text-sky-400 underline' : ''
              }`}
            >
              Depot Command
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('ROUTE_MONITOR')}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline ${
                leftTab === 'ROUTE_MONITOR' ? 'text-sky-400 underline' : ''
              }`}
            >
              Fleet Monitor
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('SCHEDULE_MATRIX')}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline ${
                leftTab === 'SCHEDULE_MATRIX' ? 'text-sky-400 underline' : ''
              }`}
            >
              Schedules
            </button>
            <button
              type="button"
              onClick={() => setIsBlueprintOpen(true)}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline"
            >
              SIRI Blueprint
            </button>
          </nav>
        ) : (
          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400">
            <span className="font-medium text-slate-300">Operations Control Center</span>
            <span>·</span>
            <span>Depot Fleet Allocation &amp; Moderation</span>
          </div>
        )}

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Auto-Sync Per-Route & Global Toggle Control */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsAutoSyncMenuOpen((prev) => !prev)}
              aria-expanded={isAutoSyncMenuOpen}
              title="Configure Auto-Sync per route to reduce API usage and mobile battery consumption"
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                !isCurrentSelectionAutoSyncActive
                  ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/40'
                  : pausedAutoSyncRoutes.length > 0
                  ? 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border-sky-500/40'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-800'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  !isCurrentSelectionAutoSyncActive
                    ? 'bg-amber-400'
                    : isPollingSiri
                    ? 'bg-emerald-400 animate-ping'
                    : 'bg-emerald-400'
                }`}
              />
              <span>Auto-Sync</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider ${
                  !isCurrentSelectionAutoSyncActive
                    ? 'bg-amber-500/20 text-amber-300'
                    : pausedAutoSyncRoutes.length > 0
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {!isGlobalAutoSyncEnabled
                  ? 'OFF'
                  : selectedRouteId !== 'ALL' && pausedRoutesSet.has(selectedRouteId)
                  ? 'PAUSED'
                  : pausedAutoSyncRoutes.length > 0
                  ? `${ Math.max(0, routes.length - pausedAutoSyncRoutes.length)}/${routes.length}`
                  : `${pollIntervalSec}s`}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  isAutoSyncMenuOpen ? 'rotate-180 text-sky-400' : ''
                }`}
              />
            </button>

            {isAutoSyncMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsAutoSyncMenuOpen(false)}
                />
                <div className="fixed sm:absolute right-2 sm:right-0 top-14 sm:top-full sm:mt-2 z-50 w-[calc(100vw-1rem)] max-w-sm bg-slate-950/95 backdrop-blur-xl border border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
                  {/* Header */}
                  <div className="px-3.5 py-3 border-b border-slate-800/90 flex items-start justify-between gap-2 bg-slate-900/60">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                          Auto-Sync &amp; Battery Saver
                        </h3>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Disable automatic SIRI polling on specific routes to save mobile battery &amp; API bandwidth.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAutoSyncMenuOpen(false)}
                      className="p-1 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800/80 transition-colors"
                      aria-label="Close Auto-Sync settings"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Global Auto-Sync Master Controls */}
                  <div className="p-3 border-b border-slate-800/80 bg-slate-900/30 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-slate-200">
                          Master Auto-Sync Polling
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {isGlobalAutoSyncEnabled
                            ? `Active routes poll every ${pollIntervalSec}s`
                            : 'All background API polling paused'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsGlobalAutoSyncEnabled((prev) => !prev)}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          isGlobalAutoSyncEnabled
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                        }`}
                      >
                        {isGlobalAutoSyncEnabled ? (
                          <>
                            <Pause className="w-3 h-3" />
                            <span>Pause All</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3" />
                            <span>Resume</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/60">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <span>Poll Interval:</span>
                        <button
                          type="button"
                          onClick={() => setPollIntervalSec(10)}
                          className={`px-2 py-0.5 rounded font-mono text-[11px] transition-colors cursor-pointer ${
                            pollIntervalSec === 10
                              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 font-semibold'
                              : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
                          }`}
                        >
                          10s
                        </button>
                        <button
                          type="button"
                          onClick={() => setPollIntervalSec(15)}
                          className={`px-2 py-0.5 rounded font-mono text-[11px] transition-colors cursor-pointer ${
                            pollIntervalSec === 15
                              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 font-semibold'
                              : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
                          }`}
                        >
                          15s (Battery Saver)
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => refreshSiriNow()}
                        className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium border border-slate-700 transition-colors cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3 h-3 text-sky-400 ${isPollingSiri ? 'animate-spin' : ''}`}
                        />
                        <span>Sync Now</span>
                      </button>
                    </div>

                    {/* Quick Toggle for Currently Selected Route */}
                    {selectedRouteId !== 'ALL' && (
                      <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono uppercase tracking-wider text-sky-400">
                            Selected Route
                          </div>
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {routes.find((r) => r.id === selectedRouteId)?.shortName ??
                              selectedRouteId}{' '}
                            Auto-Sync
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleRouteAutoSync(selectedRouteId)}
                          className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors shrink-0 cursor-pointer ${
                            pausedRoutesSet.has(selectedRouteId)
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                          }`}
                        >
                          {pausedRoutesSet.has(selectedRouteId) ? 'Paused (Tap to Enable)' : 'Enabled'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Per-Route Filter & Bulk Actions */}
                  <div className="p-2.5 border-b border-slate-800/80 bg-slate-950 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Per-Route Auto-Sync ({Math.max(0, routes.length - pausedAutoSyncRoutes.length)}/{routes.length} Active)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={resumeAllRoutesAutoSync}
                          className="text-[11px] text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
                        >
                          Enable All
                        </button>
                        <span className="text-slate-700">·</span>
                        <button
                          type="button"
                          onClick={pauseAllRoutesAutoSync}
                          className="text-[11px] text-amber-400 hover:text-amber-300 font-medium cursor-pointer"
                        >
                          Disable All
                        </button>
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={autoSyncRouteSearch}
                        onChange={(e) => setAutoSyncRouteSearch(e.target.value)}
                        placeholder="Filter routes (e.g. Q58, B24, M60)..."
                        className="w-full pl-8 pr-7 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500/60"
                      />
                      {autoSyncRouteSearch && (
                        <button
                          type="button"
                          onClick={() => setAutoSyncRouteSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Per-Route List */}
                  <div className="overflow-y-auto divide-y divide-slate-800/60 max-h-64">
                    {routes
                      .filter((r) => {
                        const q = autoSyncRouteSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          r.shortName.toLowerCase().includes(q) ||
                          r.longName.toLowerCase().includes(q) ||
                          r.id.toLowerCase().includes(q)
                        );
                      })
                      .map((route) => {
                        const isRoutePaused =
                          !isGlobalAutoSyncEnabled || pausedRoutesSet.has(route.id);
                        const isSpecificallyPaused = pausedRoutesSet.has(route.id);
                        const busCount = deduplicatedActivities.filter(
                          (a) => a.MonitoredVehicleJourney.LineRef === route.id
                        ).length;

                        return (
                          <div
                            key={route.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-900/50 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="px-2 py-0.5 rounded text-[11px] font-bold font-mono shrink-0"
                                style={{
                                  backgroundColor: `#${route.color || '0284c7'}`,
                                  color: `#${route.textColor || 'ffffff'}`,
                                }}
                              >
                                {route.shortName}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-slate-200 truncate">
                                  {route.longName}
                                </div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  {busCount} {busCount === 1 ? 'bus' : 'buses'} ·{' '}
                                  {isRoutePaused ? 'Polling paused' : `Every ${pollIntervalSec}s`}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleRouteAutoSync(route.id)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors shrink-0 cursor-pointer ${
                                isSpecificallyPaused
                                  ? 'bg-slate-900 text-amber-400 border-amber-500/40 hover:bg-amber-500/15'
                                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                              }`}
                            >
                              {isSpecificallyPaused ? 'Paused' : 'Auto-Sync ON'}
                            </button>
                          </div>
                        );
                      })}
                  </div>

                  {/* Footer Status */}
                  <div className="px-3.5 py-2 bg-slate-900/80 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between gap-2">
                    <span>
                      {!isGlobalAutoSyncEnabled
                        ? 'Battery Saver: 100% background polling paused'
                        : pausedAutoSyncRoutes.length > 0
                        ? `Battery Saver: ${pausedAutoSyncRoutes.length} route${
                            pausedAutoSyncRoutes.length === 1 ? '' : 's'
                          } paused`
                        : 'All routes syncing automatically'}
                    </span>
                    {pausedAutoSyncRoutes.length > 0 && (
                      <button
                        type="button"
                        onClick={resumeAllRoutesAutoSync}
                        className="text-sky-400 hover:underline font-medium shrink-0 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsCommuterAlertsOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Bell className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Route Alerts</span>
          </button>

          {currentUser ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-300 hidden xl:inline font-mono">
                {currentUser.displayName || currentUser.email?.split('@')[0]}
              </span>
              <button
                type="button"
                onClick={() => signOut()}
                title="Sign out of your account"
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-rose-300 bg-slate-900 hover:bg-rose-950/40 border border-slate-800 hover:border-rose-500/40 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => signIn('login')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-sky-400" />
                <span>Log In</span>
              </button>
              <button
                type="button"
                onClick={() => signIn('register')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsBlueprintOpen(true)}
            className="hidden sm:inline-flex px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            SDK
          </button>
        </div>
      </header>

      {/* Main Workspace: Admin Dashboard View vs Live Map Operations */}
      {activeView === 'ADMIN_DASHBOARD' ? (
        <div className="flex-1 min-h-0 relative overflow-hidden">
          <AdminDashboardView
            depots={depots}
            routes={routes}
            onBackToMap={() => setActiveView('LIVE_MAP')}
            onRefreshData={() => mutateDepots()}
          />
        </div>
      ) : (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 relative overflow-hidden">
          {/* Left Sidebar: Queens & Brooklyn Depots, Corridors, and Rosters */}
          <DepotCommandPanel
            depots={depots}
            routes={routes}
            activities={activities}
            selectedDepotId={selectedDepotId}
            selectedRouteId={selectedRouteId}
            selectedVehicleRef={selectedVehicleRef}
            activeTab={leftTab}
            routeStops={routeStops}
            routeSchedule={routeSchedule}
            onSelectDepot={handleSelectDepot}
            onSelectRoute={handleSelectRouteFromPanel}
            onSelectVehicle={handleSelectVehicleFromPanel}
            onChangeTab={setLeftTab}
            onSwitchToMap={() => setMobileTab('MAP')}
            className={mobileTab === 'MAP' ? 'hidden lg:flex' : 'flex'}
          />

          {/* Center: 3D Cityscape Viewport */}
          <main
            className={`flex-1 relative h-full min-w-0 overflow-hidden ${
              mobileTab === 'PANEL' ? 'hidden lg:block' : 'block'
            }`}
          >
            {/* Top-Docked Transit Alert Bulletins */}
            <TransitAlertBannerOverlay
              alerts={transitAlerts}
              selectedDepotId={selectedDepotId}
              selectedRouteId={selectedRouteId}
            />

            {renderEngine === 'GOOGLE_MAPS_WEBGL' && clientGoogleMapsKey ? (
              <GoogleMapsWebGLCanvas
                apiKey={clientGoogleMapsKey}
                mapId="DEMO_MAP_ID"
                activities={displayActivities}
                selectedDepot={selectedDepot}
                selectedRouteId={selectedRouteId}
                selectedVehicleRef={selectedVehicleRef}
                journeyTrace={journeyTrace || null}
                routeStops={routeStops}
                buildingOpacity={buildingOpacity}
                showBuildings={showBuildings}
                showRouteShapes={showRouteShapes}
                showStops={showStops}
                hoveredRouteId={hoveredRouteId}
                sponsoredCampaigns={adwordsCampaigns}
                userLocation={gps.userLocation}
                gpsCenterTrigger={gpsCenterTrigger}
                cameraResetTrigger={cameraResetTrigger}
                routeShapeFilter={routeShapeFilter}
                onSelectVehicle={handleSelectVehicle}
                onSelectDepot={handleSelectDepot}
                onSelectRoute={handleSelectRoute}
                onHoverRoute={setHoveredRouteId}
                onSwitchTo3DMap={() => {
                  setRenderEngine('NYC_3D_CACHE');
                  setShowBuildings(true);
                }}
              />
            ) : (
              <NYC3DCityscapeCanvas
                activities={displayActivities}
                selectedDepot={selectedDepot}
                selectedRouteId={selectedRouteId}
                selectedVehicleRef={selectedVehicleRef}
                journeyTrace={journeyTrace || null}
                routeStops={routeStops}
                buildingOpacity={buildingOpacity}
                showBuildings={showBuildings}
                showRouteShapes={showRouteShapes}
                showStops={showStops}
                cameraPreset={cameraPreset}
                hoveredRouteId={hoveredRouteId}
                sponsoredCampaigns={adwordsCampaigns}
                userLocation={gps.userLocation}
                gpsCenterTrigger={gpsCenterTrigger}
                routeShapeFilter={routeShapeFilter}
                onSelectVehicle={handleSelectVehicle}
                onSelectRoute={handleSelectRoute}
                onSelectDepot={handleSelectDepot}
                onHoverRoute={setHoveredRouteId}
                cameraResetTrigger={cameraResetTrigger}
              />
            )}

            {/* Top-Left Floating Controls: GPS Nearby Routes & 3D Layer Options */}
            <div className="absolute top-3 sm:top-4 left-3 sm:left-4 z-40 flex items-center gap-2 pointer-events-auto">
              <GpsNearbyRoutesCard
                userLocation={gps.userLocation}
                isLocating={gps.isLocating}
                gpsError={gps.gpsError}
                isGpsActive={gps.isGpsActive}
                nearbyRoutes={gps.nearbyRoutes}
                nearestDepot={gps.nearestDepot}
                filterRadiusMeters={gps.filterRadiusMeters}
                filterMapToNearby={gps.filterMapToNearby}
                presets={gps.presets}
                selectedRouteId={selectedRouteId}
                onRequestGps={gps.requestCurrentPosition}
                onSelectPreset={gps.setPresetLocation}
                onClearGps={gps.clearGps}
                onSelectRoute={handleSelectRoute}
                onSetRadius={gps.setFilterRadiusMeters}
                onToggleFilterMap={gps.setFilterMapToNearby}
                onRecenterGps={() => setGpsCenterTrigger((c) => c + 1)}
              />

              {/* 3D Layers Toggle Button */}
              <button
                type="button"
                onClick={() => setIsLayerControlsOpen((v) => !v)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl backdrop-blur-md border text-xs font-semibold shadow-xl active:scale-95 transition-all cursor-pointer ${
                  routeShapeFilter.trim()
                    ? 'bg-sky-500/20 text-sky-300 border-sky-400'
                    : 'bg-slate-950/90 hover:bg-slate-900 border-slate-700/80 text-sky-400'
                }`}
                title="Toggle 3D Glass Opacity and Map Layers"
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Layers</span>
                {routeShapeFilter.trim() && (
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
                )}
                {isLayerControlsOpen ? (
                  <ChevronUp className="w-3 h-3 text-slate-400" />
                ) : (
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                )}
              </button>
            </div>

            {/* Collapsible 3D Layer Controls Dropdown */}
            {isLayerControlsOpen && (
              <div className="absolute top-14 left-3 sm:left-4 z-50 p-3 rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-slate-700/80 shadow-2xl flex flex-col gap-3 text-xs w-76 sm:w-84 pointer-events-auto animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-sky-400" />
                    <span>3D Display Options</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsLayerControlsOpen(false)}
                    className="p-1 text-slate-400 hover:text-white rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 text-slate-300">
                    <Eye className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <label htmlFor="building-opacity-slider" className="font-medium whitespace-nowrap">
                      3D Glass Opacity:
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="building-opacity-slider"
                      type="range"
                      min={15}
                      max={85}
                      step={5}
                      value={Math.round(buildingOpacity * 100)}
                      onChange={(e) => setBuildingOpacity(Number(e.target.value) / 100)}
                      className="w-20 accent-sky-400 cursor-pointer"
                    />
                    <span className="font-mono font-semibold text-sky-400 tabular-nums w-8 text-right">
                      {Math.round(buildingOpacity * 100)}%
                    </span>
                  </div>
                </div>

                {/* Route Tubes & Stops Section with Text-Based Filter Input */}
                <div className="flex flex-col gap-2 pt-2 border-t border-slate-800/80">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-200 flex items-center gap-1">
                      <Bus className="w-3.5 h-3.5 text-sky-400" />
                      <span>Route Tubes & Stops</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {routeShapeFilter.trim()
                        ? `${matchingRouteCount} of ${ROUTE_CATALOG.length} visible`
                        : `${ROUTE_CATALOG.length} routes`}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowBuildings((v) => !v)}
                      className={`flex-1 py-1 px-2 text-xs font-medium rounded-lg border transition-colors ${
                        showBuildings
                          ? 'bg-sky-500/20 text-sky-300 border-sky-500/60 font-semibold'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      3D Buildings
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRouteShapes((v) => !v)}
                      className={`flex-1 py-1 px-2 text-xs font-medium rounded-lg border transition-colors ${
                        showRouteShapes
                          ? 'bg-sky-500/20 text-sky-300 border-sky-500/60 font-semibold'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      Route Tubes
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowStops((v) => !v)}
                      className={`flex-1 py-1 px-2 text-xs font-medium rounded-lg border transition-colors ${
                        showStops
                          ? 'bg-sky-500/20 text-sky-300 border-sky-500/60 font-semibold'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      Stops
                    </button>
                  </div>

                  {/* Text-based filter input field for route shapes and stops */}
                  <div className="relative flex items-center mt-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={routeShapeFilter}
                      onChange={(e) => setRouteShapeFilter(e.target.value)}
                      placeholder="Filter shapes by ID/name (e.g. Q44, M15, B62)..."
                      className="w-full pl-8 pr-7 py-1.5 bg-slate-900/90 border border-slate-700/80 focus:border-sky-400 focus:ring-1 focus:ring-sky-400/40 rounded-lg text-xs text-slate-100 placeholder:text-slate-500 outline-none font-mono transition-all"
                    />
                    {routeShapeFilter && (
                      <button
                        type="button"
                        onClick={() => setRouteShapeFilter('')}
                        title="Clear route filter"
                        className="absolute right-2 p-0.5 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {routeShapeFilter.trim() && (
                    <div className="flex items-center justify-between text-[11px] px-1 font-mono">
                      <span className="text-sky-400 font-semibold">
                        {matchingRouteCount} matching {matchingRouteCount === 1 ? 'route' : 'routes'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRouteShapeFilter('')}
                        className="text-slate-400 hover:text-sky-300 underline cursor-pointer"
                      >
                        Reset Filter
                      </button>
                    </div>
                  )}
                </div>

                {selectedDepot && (
                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
                    <span className="font-mono text-amber-300 bg-amber-950/60 border border-amber-600/40 px-2 py-0.5 rounded font-semibold truncate">
                      Depot: {selectedDepot.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectDepot('ALL');
                        handleSelectRoute('ALL');
                      }}
                      className="text-[11px] text-sky-400 hover:text-sky-300 underline font-medium ml-2 shrink-0"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>
            )}

          {/* Top-Right Floating SIRI Feed Polling Controls */}
          <div className="hidden sm:flex absolute top-3 sm:top-4 right-2 sm:right-4 z-30 items-center gap-2 pointer-events-auto">
            <div className="px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-xl bg-slate-950/90 backdrop-blur-md border border-slate-700/80 shadow-xl flex items-center gap-2 sm:gap-2.5 text-xs shrink-0 whitespace-nowrap">
              <div className="text-slate-300 font-mono tabular-nums">
                SIRI Poll:{' '}
                {isCurrentSelectionAutoSyncActive ? (
                  <button
                    type="button"
                    onClick={() => setPollIntervalSec((p) => (p === 10 ? 15 : 10))}
                    className="text-sky-400 hover:underline font-semibold cursor-pointer"
                    title="Toggle SIRI Polling Interval"
                  >
                    {pollIntervalSec}s
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsAutoSyncMenuOpen(true)}
                    className="text-amber-400 hover:underline font-semibold cursor-pointer"
                    title="Auto-Sync is paused for this selection. Click to configure."
                  >
                    PAUSED
                  </button>
                )}
              </div>

              <span aria-hidden="true" className="text-slate-700">
                ·
              </span>

              <button
                type="button"
                onClick={() => refreshSiriNow()}
                className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-200 hover:border-sky-500/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3 h-3 text-sky-400 ${isPollingSiri ? 'animate-spin' : ''}`}
                />
                <span>Sync Feed</span>
              </button>
            </div>
          </div>

          {/* Bottom-Center Floating 3D Camera Presets (Shown only in 3D Map mode) */}
          {renderEngine === 'NYC_3D_CACHE' && (
            <div className="hidden md:block absolute bottom-16 lg:bottom-4 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
              <div className="px-3 py-2 rounded-lg bg-slate-950/85 backdrop-blur-md border border-slate-800/90 shadow-xl flex items-center gap-2">
                <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0 mr-1" />
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowBuildings(true);
                      setCameraPreset('STREET_3D');
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      cameraPreset === 'STREET_3D'
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    Street 3D (54°)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowBuildings(true);
                      setCameraPreset('ISOMETRIC_3D');
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      cameraPreset === 'ISOMETRIC_3D'
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    Skyline 3D (38°)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCameraPreset('TACTICAL_TOP');
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      cameraPreset === 'TACTICAL_TOP'
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    Top-Down Plan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCameraPreset('STREET_3D');
                      setCameraResetTrigger((c) => c + 1);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Re-center</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Floating Route Color Legend Panel (maps colors to lines & distinguishes overlapping routes) - Desktop Only */}
          <RouteColorLegendPanel
            routes={routes}
            activities={activities}
            selectedDepot={selectedDepot}
            selectedRouteId={selectedRouteId}
            selectedVehicleRef={selectedVehicleRef}
            hoveredRouteId={hoveredRouteId}
            onSelectRoute={handleSelectRoute}
            onSelectVehicle={handleSelectVehicle}
            onHoverRoute={setHoveredRouteId}
            className="hidden lg:block absolute bottom-4 left-4 z-30"
          />

          {/* D3 Real-Time Speed vs Historical Daily Average Analytics Panel in Bottom-Right Corner - Desktop Only */}
          <RouteSpeedAnalyticsPanel
            routes={routes}
            activities={activities}
            selectedRouteId={selectedRouteId}
            onSelectRoute={handleSelectRoute}
            selectedDepotId={selectedDepotId}
            onSelectDepot={handleSelectDepot}
            className="hidden lg:block absolute bottom-4 right-4 z-30"
          />

          {/* Mobile Bottom Quick-Access Floating Pills */}
          <div className="lg:hidden absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={() => {
                if (!gps.isGpsActive) {
                  gps.requestCurrentPosition();
                }
                setMobileOverlay((o) => (o === 'GPS' ? 'NONE' : 'GPS'));
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full backdrop-blur-md border text-xs font-semibold shadow-xl active:scale-95 transition-all cursor-pointer ${
                mobileOverlay === 'GPS' || gps.isGpsActive
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-bold'
                  : 'bg-slate-950/90 border-slate-800 text-sky-400'
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>{gps.isGpsActive ? `GPS (${gps.nearbyRoutes.length})` : 'GPS Nearby'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileOverlay((o) => (o === 'LEGEND' ? 'NONE' : 'LEGEND'))}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full backdrop-blur-md border text-xs font-semibold shadow-xl active:scale-95 transition-all cursor-pointer ${
                mobileOverlay === 'LEGEND'
                  ? 'bg-sky-500 text-slate-950 border-sky-400 font-bold'
                  : 'bg-slate-950/90 border-slate-800 text-sky-400'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Colors</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileOverlay((o) => (o === 'SPEED' ? 'NONE' : 'SPEED'))}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full backdrop-blur-md border text-xs font-semibold shadow-xl active:scale-95 transition-all cursor-pointer ${
                mobileOverlay === 'SPEED'
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold'
                  : 'bg-slate-950/90 border-slate-800 text-emerald-400'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" />
              <span>Speed</span>
            </button>
          </div>

          {/* Mobile Overlay Drawer: GPS Nearby Routes */}
          {mobileOverlay === 'GPS' && (
            <div className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center p-3 animate-in fade-in duration-200">
              <div className="w-full max-w-sm max-h-[85vh] flex flex-col pointer-events-auto">
                <GpsNearbyRoutesCard
                  userLocation={gps.userLocation}
                  isLocating={gps.isLocating}
                  gpsError={gps.gpsError}
                  isGpsActive={gps.isGpsActive}
                  nearbyRoutes={gps.nearbyRoutes}
                  nearestDepot={gps.nearestDepot}
                  filterRadiusMeters={gps.filterRadiusMeters}
                  filterMapToNearby={gps.filterMapToNearby}
                  presets={gps.presets}
                  selectedRouteId={selectedRouteId}
                  onRequestGps={gps.requestCurrentPosition}
                  onSelectPreset={gps.setPresetLocation}
                  onClearGps={gps.clearGps}
                  onSelectRoute={(r) => {
                    handleSelectRoute(r);
                    setMobileOverlay('NONE');
                  }}
                  onSetRadius={gps.setFilterRadiusMeters}
                  onToggleFilterMap={gps.setFilterMapToNearby}
                  onRecenterGps={() => {
                    setGpsCenterTrigger((c) => c + 1);
                    setMobileOverlay('NONE');
                  }}
                  className="w-full max-w-full shadow-2xl"
                />
                <button
                  type="button"
                  onClick={() => setMobileOverlay('NONE')}
                  className="mt-2 w-full py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-xs font-semibold text-slate-200 active:scale-98 transition-all"
                >
                  Close GPS Routes
                </button>
              </div>
            </div>
          )}

          {/* Mobile Overlay Drawer: Route Colors Legend */}
          {mobileOverlay === 'LEGEND' && (
            <div className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center p-3 animate-in fade-in duration-200">
              <div className="w-full max-w-sm max-h-[82vh] flex flex-col pointer-events-auto">
                <RouteColorLegendPanel
                  routes={routes}
                  activities={activities}
                  selectedDepot={selectedDepot}
                  selectedRouteId={selectedRouteId}
                  selectedVehicleRef={selectedVehicleRef}
                  hoveredRouteId={hoveredRouteId}
                  onSelectRoute={(r) => {
                    handleSelectRoute(r);
                    setMobileOverlay('NONE');
                  }}
                  onSelectVehicle={(v) => {
                    handleSelectVehicle(v);
                    setMobileOverlay('NONE');
                  }}
                  onHoverRoute={setHoveredRouteId}
                  className="w-full max-w-full shadow-2xl"
                />
                <button
                  type="button"
                  onClick={() => setMobileOverlay('NONE')}
                  className="mt-2 w-full py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-xs font-semibold text-slate-200 active:scale-98 transition-all"
                >
                  Close Route Colors
                </button>
              </div>
            </div>
          )}

          {/* Mobile Overlay Drawer: Route Speed Analytics */}
          {mobileOverlay === 'SPEED' && (
            <div className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center p-3 animate-in fade-in duration-200">
              <div className="w-full max-w-sm max-h-[82vh] flex flex-col pointer-events-auto">
                <RouteSpeedAnalyticsPanel
                  routes={routes}
                  activities={activities}
                  selectedRouteId={selectedRouteId}
                  onSelectRoute={(r) => {
                    handleSelectRoute(r);
                    setMobileOverlay('NONE');
                  }}
                  selectedDepotId={selectedDepotId}
                  onSelectDepot={(d) => {
                    handleSelectDepot(d);
                    setMobileOverlay('NONE');
                  }}
                  className="w-full max-w-full shadow-2xl"
                />
                <button
                  type="button"
                  onClick={() => setMobileOverlay('NONE')}
                  className="mt-2 w-full py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-xs font-semibold text-slate-200 active:scale-98 transition-all"
                >
                  Close Speed Analytics
                </button>
              </div>
            </div>
          )}
        </main>

        {/* Right Sidebar: Individual Bus Journey Tracking */}
        {(selectedVehicleRef || journeyTrace) && (
          <BusJourneyInspector
            trace={journeyTrace || null}
            activities={activities}
            isLoading={isLoadingTrace}
            cameraPreset={cameraPreset}
            onSetCameraPreset={setCameraPreset}
            onClose={() => {
              setSelectedVehicleRef(null);
              if (cameraPreset === 'FOLLOW_BUS') {
                setCameraPreset('STREET_3D');
              }
            }}
          />
        )}
      </div>
      )}

      {/* Mobile Bottom Navigation Bar for Live Map / Fleet / Schedules / Alerts */}
      {activeView === 'LIVE_MAP' && (
        <nav
          aria-label="Mobile Navigation"
          className="lg:hidden shrink-0 h-14 bg-[#0B0F17]/95 backdrop-blur-md border-t border-slate-800/90 flex items-center justify-around px-2 z-40"
        >
          <button
            type="button"
            onClick={() => setMobileTab('MAP')}
            className={`flex flex-col items-center justify-center flex-1 py-1 transition-colors cursor-pointer ${
              mobileTab === 'MAP'
                ? 'text-sky-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Compass className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">Live Map</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileTab('PANEL');
              setLeftTab('DEPOT_COMMAND');
            }}
            className={`flex flex-col items-center justify-center flex-1 py-1 transition-colors cursor-pointer ${
              mobileTab === 'PANEL' && leftTab === 'DEPOT_COMMAND'
                ? 'text-sky-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div className="relative flex items-center justify-center">
              <Building2 className="w-5 h-5 mb-0.5" />
              <span className="absolute -top-1 -right-2 px-1 text-[8px] font-mono bg-sky-500 text-slate-950 font-bold rounded-full">
                {depots.length}
              </span>
            </div>
            <span className="text-[10px]">Depots</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileTab('PANEL');
              setLeftTab('ROUTE_MONITOR');
            }}
            className={`flex flex-col items-center justify-center flex-1 py-1 transition-colors cursor-pointer ${
              mobileTab === 'PANEL' && leftTab === 'ROUTE_MONITOR'
                ? 'text-sky-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div className="relative flex items-center justify-center">
              <Bus className="w-5 h-5 mb-0.5" />
              <span className="absolute -top-1 -right-2 px-1 text-[8px] font-mono bg-emerald-400 text-slate-950 font-bold rounded-full">
                {activities.length}
              </span>
            </div>
            <span className="text-[10px]">Fleet</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCommuterAlertsOpen(true)}
            className="flex flex-col items-center justify-center flex-1 py-1 text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
          >
            <div className="relative flex items-center justify-center">
              <Bell className="w-5 h-5 mb-0.5 text-amber-400" />
              {transitAlerts.length > 0 && (
                <span className="absolute -top-1 -right-2 px-1 text-[8px] font-mono bg-amber-400 text-slate-950 font-bold rounded-full">
                  {transitAlerts.length}
                </span>
              )}
            </div>
            <span className="text-[10px]">Alerts</span>
          </button>
        </nav>
      )}

      <CommuterAlertsModal
        isOpen={isCommuterAlertsOpen}
        onClose={() => setIsCommuterAlertsOpen(false)}
        availableRoutes={routes}
      />

      <SiriBlueprintModal
        isOpen={isBlueprintOpen}
        onClose={() => setIsBlueprintOpen(false)}
        siriPayload={siriPayload || null}
        journeyTrace={journeyTrace || null}
        envConfig={envConfig || null}
      />
    </div>
  );
}
