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
  BellRing,
  UserPlus,
  LogIn,
  LogOut,
  Bus,
  ChevronDown,
  Palette,
  Gauge,
  LocateFixed,
  X,
  Search,
  Pause,
  Play,
  Zap,
  PanelLeft,
  SlidersHorizontal,
  MoreHorizontal,
  Code2,
  Sun,
  Moon,
  ArrowLeft,
  Building2,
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
  buildMonitoredVehicleJourneyTraceFromActivity,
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
import { UserAccountMenu } from './components/panels/UserAccountMenu';
import { UserProfileModal } from './components/panels/UserProfileModal';
import { useAuth } from './context/AuthContext';
import {
  subscribeDepotRouteOverrides,
  subscribeAdWordsCampaigns,
  subscribeTransitAlerts,
  subscribeUserSubscriptions,
} from './services/firebaseClient';
import { AdWordsCampaign, RouteSubscription, TransitAlert } from './types/admin';
import {
  initGoogleAnalytics,
  syncSeoDocumentMetadata,
  trackEvent,
  trackPageView,
} from './services/analytics';
import {
  ALERTS_UPDATED_EVENT,
  ArrivalNotificationToast,
  calculateBusEtaToStop,
  findClosestApproachingBusForRoute,
  loadLocalRouteSubscriptions,
  loadStoredAlerts,
  playTransitAlertChime,
  saveStoredAlerts,
  sendBrowserNotification,
} from './services/busAlertService';

export default function App() {
  const { currentUser, userProfile, isAdmin, signIn, signOut } = useAuth();

  // App Mode: 'SIMPLE' (regular commuters, default) vs 'PRO' (transit operations & analytics)
  const [appMode, setAppMode] = useState<'SIMPLE' | 'PRO'>(() => {
    try {
      const saved = localStorage.getItem('metroglass_app_mode');
      return saved === 'PRO' ? 'PRO' : 'SIMPLE';
    } catch {
      return 'SIMPLE';
    }
  });
  const isProMode = appMode === 'PRO';

  useEffect(() => {
    try {
      localStorage.setItem('metroglass_app_mode', appMode);
    } catch {
      // Ignore storage errors in restricted WebViews
    }
  }, [appMode]);

  const [activeView, setActiveView] = useState<'LIVE_MAP' | 'ADMIN_DASHBOARD'>('LIVE_MAP');
  const [isCommuterAlertsOpen, setIsCommuterAlertsOpen] = useState<boolean>(false);
  const [isUserProfileOpen, setIsUserProfileOpen] = useState<boolean>(false);

  // Immediately exit Administration view if user signs out or is not an authorized admin
  useEffect(() => {
    if (activeView === 'ADMIN_DASHBOARD' && !isAdmin) {
      setActiveView('LIVE_MAP');
    }
  }, [activeView, isAdmin]);

  // Firestore & Local Notification States
  const [depotOverrides, setDepotOverrides] = useState<Record<string, string>>({});
  const [adwordsCampaigns, setAdwordsCampaigns] = useState<AdWordsCampaign[]>([]);
  const [transitAlerts, setTransitAlerts] = useState<TransitAlert[]>([]);
  const [userRouteSubscriptions, setUserRouteSubscriptions] = useState<RouteSubscription[]>(() =>
    loadLocalRouteSubscriptions()
  );
  const [storedBusAlertsCount, setStoredBusAlertsCount] = useState<number>(
    () => loadStoredAlerts().filter((a) => a.isActive && !a.hasTriggered).length
  );
  const [arrivalToast, setArrivalToast] = useState<ArrivalNotificationToast | null>(null);
  const lastTriggeredSubRef = useRef<Record<string, number>>({});

  // Default to ALL NYC Depots so all routes across Queens, Brooklyn, and Manhattan appear immediately on the map
  const [selectedDepotId, setSelectedDepotId] = useState<string>('ALL');
  const [selectedRouteId, setSelectedRouteId] = useState<string>('ALL');
  const [selectedVehicleRef, setSelectedVehicleRef] = useState<string | null>(null);
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<LeftSidebarTab>('DEPOT_COMMAND');

  // Full-screen map layout: collapsible left Explore drawer (closed by default) & mutually exclusive map popovers
  const [isExploreDrawerOpen, setIsExploreDrawerOpen] = useState<boolean>(false);
  const [activeMapToolPopover, setActiveMapToolPopover] = useState<
    'NONE' | 'DEPOTS' | 'GPS' | 'MAP_TOOLS' | 'LEGEND' | 'SPEED'
  >('NONE');
  const [depotPopoverSearch, setDepotPopoverSearch] = useState<string>('');
  const [depotPopoverBorough, setDepotPopoverBorough] = useState<
    'ALL' | 'Brooklyn' | 'Queens' | 'Manhattan'
  >('ALL');
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState<boolean>(false);
  const [simpleRouteSearch, setSimpleRouteSearch] = useState<string>('');
  const [isSimpleSearchOpen, setIsSimpleSearchOpen] = useState<boolean>(false);

  // Controlled 2D Google Map display options (hosted in single top toolbar)
  const [googleMapTypeId, setGoogleMapTypeId] = useState<'roadmap' | 'satellite' | 'hybrid'>(
    'roadmap'
  );
  const [googleMapColorScheme, setGoogleMapColorScheme] = useState<'DARK' | 'LIGHT'>('DARK');
  const [routeDirectionFilter, setRouteDirectionFilter] = useState<'ALL' | '0' | '1'>('ALL');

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

  const filteredPopoverDepots = useMemo(() => {
    let list = depots;
    if (depotPopoverBorough !== 'ALL') {
      list = list.filter(
        (d) =>
          d.borough === depotPopoverBorough ||
          routes.some((r) => r.depotId === d.id && r.borough === depotPopoverBorough)
      );
    }
    const q = depotPopoverSearch.trim().toLowerCase();
    if (q) {
      list = list.filter((d) => {
        const assignedRoutes = routes.filter((r) => r.depotId === d.id);
        return (
          d.name.toLowerCase().includes(q) ||
          d.code.toLowerCase().includes(q) ||
          d.borough.toLowerCase().includes(q) ||
          d.address.toLowerCase().includes(q) ||
          assignedRoutes.some(
            (r) =>
              r.shortName.toLowerCase().includes(q) || r.longName.toLowerCase().includes(q)
          )
        );
      });
    }
    return list;
  }, [depots, routes, depotPopoverBorough, depotPopoverSearch]);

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

  const effectiveRefreshIntervalMs = !isProMode
    ? pollIntervalSec * 1000
    : isCurrentSelectionAutoSyncActive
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

    if (!isProMode || pausedRoutesSet.size === 0) {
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
  }, [deduplicatedActivities, pausedRoutesSet, selectedRouteId, isProMode]);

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

  const selectedVehicleActivity = useMemo(
    () =>
      selectedVehicleRef
        ? activities.find((a) => a.MonitoredVehicleJourney.VehicleRef === selectedVehicleRef) ?? null
        : null,
    [activities, selectedVehicleRef]
  );

  const selectedVehicleLineRef = selectedVehicleActivity?.MonitoredVehicleJourney.LineRef;

  const fallbackJourneyTrace = useMemo(() => {
    if (!selectedVehicleRef) return null;
    if (selectedVehicleActivity) {
      return buildMonitoredVehicleJourneyTraceFromActivity(selectedVehicleActivity);
    }
    return generateMonitoredVehicleJourneyTrace(selectedVehicleRef);
  }, [selectedVehicleRef, selectedVehicleActivity]);

  const isSelectedVehicleRouteAutoSyncActive = useMemo(() => {
    if (!isProMode) return true;
    if (!isCurrentSelectionAutoSyncActive) return false;
    if (!selectedVehicleActivity) return true;
    return !pausedRoutesSet.has(selectedVehicleActivity.MonitoredVehicleJourney.LineRef);
  }, [isProMode, isCurrentSelectionAutoSyncActive, selectedVehicleActivity, pausedRoutesSet]);

  const { data: rawJourneyTrace, isLoading: isLoadingTrace } = useSWR(
    selectedVehicleRef
      ? ['siri-monitored-journey', selectedVehicleRef, selectedVehicleLineRef ?? '']
      : null,
    () => fetchSiriMonitoredVehicleJourney(selectedVehicleRef!, selectedVehicleLineRef),
    {
      fallbackData: fallbackJourneyTrace ?? undefined,
      refreshInterval: isSelectedVehicleRouteAutoSyncActive ? pollIntervalSec * 1000 : 0,
      revalidateOnFocus: false,
      keepPreviousData: false,
    }
  );

  // Guarantee the displayed Bus Details always match the clicked live vehicle's actual route
  const journeyTrace = useMemo(() => {
    if (!selectedVehicleRef) return null;
    if (
      rawJourneyTrace &&
      (!selectedVehicleLineRef ||
        rawJourneyTrace.LineRef.toUpperCase() === selectedVehicleLineRef.toUpperCase())
    ) {
      return rawJourneyTrace;
    }
    return fallbackJourneyTrace;
  }, [selectedVehicleRef, rawJourneyTrace, selectedVehicleLineRef, fallbackJourneyTrace]);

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

  const selectedRouteObj = useMemo(
    () =>
      selectedRouteId !== 'ALL'
        ? routes.find((r) => r.id === selectedRouteId || r.shortName === selectedRouteId) || null
        : null,
    [routes, selectedRouteId]
  );

  // Quick inline route search matches for Simple Mode
  const simpleSearchMatches = useMemo(() => {
    const q = simpleRouteSearch.trim().toLowerCase();
    const busCountByRoute = new Map<string, number>();
    for (const act of activities) {
      const lineRef = act.MonitoredVehicleJourney.LineRef;
      busCountByRoute.set(lineRef, (busCountByRoute.get(lineRef) ?? 0) + 1);
    }

    const filtered = q
      ? routes.filter(
          (r) =>
            r.shortName.toLowerCase().includes(q) ||
            r.longName.toLowerCase().includes(q) ||
            r.description.toLowerCase().includes(q) ||
            r.borough.toLowerCase().includes(q)
        )
      : routes;

    return filtered
      .map((route) => ({
        route,
        busCount: busCountByRoute.get(route.id) ?? 0,
      }))
      .sort((a, b) => {
        if (q) {
          const aExact = a.route.shortName.toLowerCase() === q ? 1 : 0;
          const bExact = b.route.shortName.toLowerCase() === q ? 1 : 0;
          if (aExact !== bExact) return bExact - aExact;
          const aStarts = a.route.shortName.toLowerCase().startsWith(q) ? 1 : 0;
          const bStarts = b.route.shortName.toLowerCase().startsWith(q) ? 1 : 0;
          if (aStarts !== bStarts) return bStarts - aStarts;
        }
        return b.busCount - a.busCount || a.route.shortName.localeCompare(b.route.shortName);
      })
      .slice(0, 10);
  }, [routes, activities, simpleRouteSearch]);

  // Reset direction filter whenever the selected route changes
  useEffect(() => {
    setRouteDirectionFilter('ALL');
  }, [selectedRouteId]);

  // Escape key dismisses topmost popover, menu, or drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isSimpleSearchOpen) {
        setIsSimpleSearchOpen(false);
      } else if (activeMapToolPopover !== 'NONE') {
        setActiveMapToolPopover('NONE');
      } else if (isMoreMenuOpen) {
        setIsMoreMenuOpen(false);
      } else if (isAutoSyncMenuOpen) {
        setIsAutoSyncMenuOpen(false);
      } else if (selectedVehicleRef) {
        setSelectedVehicleRef(null);
      } else if (isExploreDrawerOpen) {
        setIsExploreDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isSimpleSearchOpen,
    activeMapToolPopover,
    isMoreMenuOpen,
    isAutoSyncMenuOpen,
    selectedVehicleRef,
    isExploreDrawerOpen,
  ]);

  const handleChangeAppMode = useCallback(
    (nextMode: 'SIMPLE' | 'PRO') => {
      setAppMode(nextMode);
      trackEvent('mode_switch', { app_mode: nextMode });
      setIsSimpleSearchOpen(false);
      if (nextMode === 'SIMPLE') {
        setActiveView('LIVE_MAP');
        setRenderEngine('GOOGLE_MAPS_WEBGL');
        setActiveMapToolPopover((prev) => (prev === 'GPS' ? 'GPS' : 'NONE'));
        setIsAutoSyncMenuOpen(false);
        setIsMoreMenuOpen(false);
        setIsBlueprintOpen(false);
        setRouteShapeFilter('');
        setLeftTab((prev) => (prev === 'SCHEDULE_MATRIX' ? 'DEPOT_COMMAND' : prev));
        setCameraPreset((prev) => (prev === 'FOLLOW_BUS' ? 'STREET_3D' : prev));
        if (selectedRouteId === 'ALL' && selectedDepotId !== 'ALL') {
          setSelectedDepotId('ALL');
        }
      }
    },
    [selectedRouteId, selectedDepotId]
  );

  const handleSelectDepot = useCallback((depotId: string) => {
    setSelectedDepotId(depotId);
    setSelectedRouteId('ALL');
    setSelectedVehicleRef(null);
    trackEvent('select_depot', { depot_id: depotId });
  }, []);

  const handleSelectRoute = useCallback(
    (routeId: string) => {
      setSelectedRouteId(routeId);
      trackEvent('select_route', { route_id: routeId });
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
    if (vehicleRef) {
      trackEvent('inspect_bus', { vehicle_ref: vehicleRef });
      setActiveMapToolPopover('NONE');
      if (typeof window !== 'undefined' && window.innerWidth < 1280) {
        setIsExploreDrawerOpen(false);
      }
    }
  }, []);

  const handleSelectRouteFromPanel = useCallback(
    (routeId: string) => {
      handleSelectRoute(routeId);
      if (!isProMode || (typeof window !== 'undefined' && window.innerWidth < 1280)) {
        setIsExploreDrawerOpen(false);
      }
    },
    [handleSelectRoute, isProMode]
  );

  const handleSelectVehicleFromPanel = useCallback(
    (vehicleRef: string | null) => {
      handleSelectVehicle(vehicleRef);
      if (vehicleRef && typeof window !== 'undefined' && window.innerWidth < 1280) {
        setIsExploreDrawerOpen(false);
      }
    },
    [handleSelectVehicle]
  );

  // Google Analytics 4 initialization (build-time VITE_GA_MEASUREMENT_ID or runtime /api/config/status)
  const gaMeasurementId =
    (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined) ||
    envConfig?.gaMeasurementId ||
    '';

  useEffect(() => {
    if (gaMeasurementId) {
      initGoogleAnalytics(gaMeasurementId);
    }
  }, [gaMeasurementId]);

  // Dynamic SEO metadata & GA4 page view tracking for SPA state changes
  useEffect(() => {
    let title = 'MTA Bus 2030 – Live NYC MTA Bus Tracker & 3D Map';
    let description =
      'Track live NYC MTA buses in real time across Brooklyn, Queens, and Manhattan. Check nearby stops, live ETAs, 3D city views, and route speed analytics.';
    let pagePath = '/';

    if (activeView === 'ADMIN_DASHBOARD') {
      title = 'Operations Admin – MTA Bus 2030';
      description = 'Manage NYC MTA depots, fleet alerts, and transit telemetry on MTA Bus 2030.';
      pagePath = '/admin';
    } else if (selectedRouteObj) {
      title = `${selectedRouteObj.shortName} Live Bus Tracker – MTA Bus 2030`;
      description = `Track live ${selectedRouteObj.shortName} (${selectedRouteObj.longName}) MTA buses in real time with stop ETAs and arrival alerts on MTA Bus 2030.`;
      pagePath = `/?route=${encodeURIComponent(selectedRouteObj.shortName)}`;
    }

    syncSeoDocumentMetadata({ title, description });
    trackPageView(pagePath, title);
  }, [activeView, selectedRouteObj, gaMeasurementId]);

  // Sync user route subscriptions (Firestore when signed in, localStorage for guests)
  useEffect(() => {
    const syncLocalCounts = () => {
      setStoredBusAlertsCount(loadStoredAlerts().filter((a) => a.isActive && !a.hasTriggered).length);
      if (!currentUser) {
        setUserRouteSubscriptions(loadLocalRouteSubscriptions());
      }
    };

    syncLocalCounts();

    let unsubCloud: (() => void) | undefined;
    if (currentUser?.uid) {
      unsubCloud = subscribeUserSubscriptions(currentUser.uid, (subs) => {
        setUserRouteSubscriptions(subs);
      });
    }

    window.addEventListener(ALERTS_UPDATED_EVENT, syncLocalCounts);
    window.addEventListener('storage', syncLocalCounts);

    return () => {
      if (unsubCloud) unsubCloud();
      window.removeEventListener(ALERTS_UPDATED_EVENT, syncLocalCounts);
      window.removeEventListener('storage', syncLocalCounts);
    };
  }, [currentUser]);

  // Auto-dismiss in-app arrival notification toast after 12 seconds
  useEffect(() => {
    if (!arrivalToast) return;
    const timer = window.setTimeout(() => {
      setArrivalToast(null);
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [arrivalToast]);

  // Keep fresh refs for the persistent background arrival alert monitor
  const activitiesRef = useRef(activities);
  activitiesRef.current = activities;
  const routesRef = useRef(routes);
  routesRef.current = routes;
  const userSubsRef = useRef(userRouteSubscriptions);
  userSubsRef.current = userRouteSubscriptions;
  const activePopoverRef = useRef(activeMapToolPopover);
  activePopoverRef.current = activeMapToolPopover;

  // Persistent background arrival monitor (works in Simple & Pro mode even when modals/popovers are closed)
  useEffect(() => {
    const checkArrivalNotifications = () => {
      const currentActivities = activitiesRef.current;
      if (currentActivities.length === 0) return;

      const nowMs = Date.now();
      const cooldownMs = 5 * 60 * 1000;

      // 1. Evaluate saved Commuter Route Subscriptions (guest localStorage or signed-in Firestore)
      const subs = userSubsRef.current;
      for (const sub of subs) {
        const routeObj = routesRef.current.find((r) => r.id === sub.routeId);
        const routeDef = ROUTE_CATALOG.find(
          (rc) => rc.route.id === sub.routeId || rc.route.shortName === routeObj?.shortName
        );
        const routeShortName =
          routeObj?.shortName ||
          routeDef?.route.shortName ||
          sub.routeId.replace(/^MTA\s+(?:NYCT|BC)_/i, '');
        const routeColor = routeObj?.color || routeDef?.route.color || '#38BDF8';

        let targetStopName: string | undefined;
        if (sub.stopId && routeDef) {
          const allStops = [
            ...routeDef.stops,
            ...(routeDef.directionalStops?.['0'] || []),
            ...(routeDef.directionalStops?.['1'] || []),
          ];
          targetStopName = allStops.find((s) => s.id === sub.stopId)?.name;
        }

        const closest = findClosestApproachingBusForRoute(
          currentActivities,
          sub.routeId,
          sub.stopId,
          targetStopName
        );

        if (closest && closest.etaMinutes <= sub.alertMinutesThreshold && closest.etaMinutes >= 0) {
          const vehicleRef = closest.activity.MonitoredVehicleJourney.VehicleRef;
          const cooldownKey = `${sub.id}::${vehicleRef}`;
          const lastFired = lastTriggeredSubRef.current[cooldownKey] || 0;

          if (nowMs - lastFired >= cooldownMs) {
            lastTriggeredSubRef.current[cooldownKey] = nowMs;
            const etaLabel =
              closest.etaMinutes < 1
                ? 'arriving now'
                : `${Math.max(1, Math.round(closest.etaMinutes))} min away`;
            const title = `MTA Bus 2030: ${routeShortName} Bus #${closest.vehicleNumber} Approaching`;
            const body = `Bus #${closest.vehicleNumber} is ${etaLabel} from ${closest.stopName}.`;

            if (userProfile?.alertSoundEnabled !== false) {
              playTransitAlertChime();
            }
            sendBrowserNotification(title, {
              body,
              tag: `mta-sub-${sub.id}`,
            });
            setArrivalToast({
              id: `sub-${sub.id}-${nowMs}`,
              routeId: sub.routeId,
              routeShortName,
              routeColor,
              vehicleRef,
              vehicleNumber: closest.vehicleNumber,
              stopName: closest.stopName,
              etaMinutes: closest.etaMinutes,
              thresholdMinutes: sub.alertMinutesThreshold,
              title,
              body,
            });
            trackEvent('arrival_alert_triggered', {
              source: 'route_subscription',
              route: routeShortName,
              eta_minutes: closest.etaMinutes,
            });
          }
        }
      }

      // 2. Evaluate specific bus 5-min arrival alerts when Legend popover is closed
      if (activePopoverRef.current !== 'LEGEND') {
        const storedAlerts = loadStoredAlerts();
        let alertsChanged = false;
        const updatedAlerts = storedAlerts.map((alert) => {
          if (!alert.isActive || alert.hasTriggered) return alert;

          const activity = currentActivities.find(
            (a) => a.MonitoredVehicleJourney.VehicleRef === alert.vehicleRef
          );
          if (!activity) return alert;

          const etaRes = calculateBusEtaToStop(activity, alert.stopId, alert.stopName);
          if (
            etaRes.etaMinutes !== null &&
            etaRes.etaMinutes <= alert.thresholdMinutes &&
            etaRes.etaMinutes >= -0.5
          ) {
            alertsChanged = true;
            const safeEta = Math.max(0, etaRes.etaMinutes);
            const etaLabel =
              safeEta < 1 ? 'arriving now' : `${Math.max(1, Math.round(safeEta))} min away`;
            const title = `MTA Bus 2030: ${alert.routeShortName} Bus #${alert.vehicleNumber} Arriving`;
            const body = `Bus #${alert.vehicleNumber} is ${etaLabel} from ${alert.stopName}.`;

            if (userProfile?.alertSoundEnabled !== false) {
              playTransitAlertChime();
            }
            sendBrowserNotification(title, {
              body,
              tag: `mta-bus-alert-${alert.id}`,
            });
            setArrivalToast({
              id: `bus-alert-${alert.id}-${nowMs}`,
              routeId: alert.routeId,
              routeShortName: alert.routeShortName,
              routeColor: alert.routeColor,
              vehicleRef: alert.vehicleRef,
              vehicleNumber: alert.vehicleNumber,
              stopName: alert.stopName,
              etaMinutes: safeEta,
              thresholdMinutes: alert.thresholdMinutes,
              title,
              body,
            });
            trackEvent('arrival_alert_triggered', {
              source: 'bus_stop_alert',
              route: alert.routeShortName,
              eta_minutes: safeEta,
            });

            return {
              ...alert,
              hasTriggered: true,
              triggeredAt: new Date().toISOString(),
              lastEtaMinutes: safeEta,
              lastCheckedAt: new Date().toISOString(),
            };
          }

          return alert;
        });

        if (alertsChanged) {
          saveStoredAlerts(updatedAlerts);
        }
      }
    };

    checkArrivalNotifications();
    const interval = window.setInterval(checkArrivalNotifications, 4000);
    return () => window.clearInterval(interval);
  }, []);

  const activeAlertsCount = useMemo(
    () => transitAlerts.filter((a) => a.isActive).length,
    [transitAlerts]
  );

  const personalAlertsCount = userRouteSubscriptions.length + storedBusAlertsCount;

  const clientGoogleMapsKey =
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ||
    envConfig?.googleMapsApiKey ||
    '';

  return (
    <div className="flex flex-col w-full h-[100dvh] max-w-full bg-[#0B0F17] text-slate-100 overflow-hidden">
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

      {/* Slim Single-Row Header */}
      <header className="h-14 shrink-0 flex items-center justify-between gap-2 sm:gap-3 px-2.5 sm:px-5 border-b border-slate-800/90 bg-[#0B0F17] z-40">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 overflow-hidden">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('LIVE_MAP');
              setCameraResetTrigger((c) => c + 1);
            }}
            className="text-sm sm:text-base lg:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap truncate min-w-0 font-display"
          >
            MTA Bus 2030
          </a>

          {/* Simple / Pro Mode Segmented Switcher */}
          <div
            role="group"
            aria-label="App Mode"
            className="flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-lg shrink-0"
          >
            <button
              type="button"
              onClick={() => handleChangeAppMode('SIMPLE')}
              aria-pressed={!isProMode}
              title="Simple commuter mode — clean 2D map, route search, Nearby GPS, and live ETAs"
              className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                !isProMode
                  ? 'bg-sky-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Simple
            </button>
            <button
              type="button"
              onClick={() => handleChangeAppMode('PRO')}
              aria-pressed={isProMode}
              title="Pro transit operations mode — 3D map, depots, speed analytics, Auto-Sync, and Admin"
              className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isProMode
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Pro
            </button>
          </div>

          {isProMode &&
            (activeView === 'ADMIN_DASHBOARD' ? (
              <button
                type="button"
                onClick={() => setActiveView('LIVE_MAP')}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-sky-400" />
                <span className="hidden sm:inline">Back to Map</span>
              </button>
            ) : (
              <div
                role="group"
                aria-label="Map View Switcher"
                className="hidden lg:flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-lg shrink-0"
              >
                <button
                  type="button"
                  onClick={() => {
                    setRenderEngine('GOOGLE_MAPS_WEBGL');
                    trackEvent('switch_map_engine', { engine: '2D' });
                  }}
                  title="2D Street Map"
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    renderEngine === 'GOOGLE_MAPS_WEBGL'
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>2D Map</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenderEngine('NYC_3D_CACHE');
                    setShowBuildings(true);
                    trackEvent('switch_map_engine', { engine: '3D' });
                  }}
                  title="3D City Map"
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    renderEngine === 'NYC_3D_CACHE'
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>3D Map</span>
                </button>
              </div>
            ))}
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Pro-Only: Auto-Sync Per-Route & Global Toggle Control */}
          {isProMode && (
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setIsAutoSyncMenuOpen((prev) => !prev);
                setIsMoreMenuOpen(false);
              }}
              aria-expanded={isAutoSyncMenuOpen}
              title="Configure Auto-Sync per route to reduce API usage and mobile battery consumption"
              className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 md:px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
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
                    : 'bg-emerald-400'
                }`}
              />
              <span className="hidden md:inline">Auto-Sync</span>
              <span
                className={`px-1 sm:px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums uppercase tracking-wider ${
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
                  ? `${Math.max(0, routes.length - pausedAutoSyncRoutes.length)}/${routes.length}`
                  : `${pollIntervalSec}s`}
              </span>
              <ChevronDown
                className={`hidden sm:block w-3.5 h-3.5 text-slate-400 transition-transform ${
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
                        const depotObj = depots.find((d) => d.id === r.depotId);
                        return (
                          r.shortName.toLowerCase().includes(q) ||
                          r.longName.toLowerCase().includes(q) ||
                          r.id.toLowerCase().includes(q) ||
                          (depotObj
                            ? depotObj.name.toLowerCase().includes(q) ||
                              depotObj.code.toLowerCase().includes(q)
                            : false)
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
          )}

          <button
            type="button"
            onClick={() => setIsCommuterAlertsOpen(true)}
            title="Bus arrival notifications & commuter alerts"
            aria-label="Bus arrival notifications"
            className="relative flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden md:inline">Alerts</span>
            {personalAlertsCount > 0 ? (
              <span className="px-1.5 py-0.5 text-[10px] leading-none font-mono font-bold rounded-full bg-amber-400 text-slate-950 shrink-0">
                {personalAlertsCount}
              </span>
            ) : (
              activeAlertsCount > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
              )
            )}
          </button>

          {currentUser ? (
            <UserAccountMenu
              currentUser={currentUser}
              userProfile={userProfile}
              isAdmin={isAdmin}
              personalAlertsCount={personalAlertsCount}
              routes={routes}
              depots={depots}
              activeView={activeView}
              onOpenProfile={() => setIsUserProfileOpen(true)}
              onOpenAlerts={() => setIsCommuterAlertsOpen(true)}
              onSelectRoute={(routeId) => {
                setActiveView('LIVE_MAP');
                handleSelectRoute(routeId);
              }}
              onSelectHomeDepot={(depotId) => {
                setActiveView('LIVE_MAP');
                handleSelectDepot(depotId);
              }}
              onToggleAdminView={() => {
                if (!isAdmin) return;
                setActiveView((prev) => (prev === 'ADMIN_DASHBOARD' ? 'LIVE_MAP' : 'ADMIN_DASHBOARD'));
              }}
              onSignOut={() => signOut()}
              onMenuOpen={() => {
                setIsMoreMenuOpen(false);
                setIsAutoSyncMenuOpen(false);
              }}
            />
          ) : (
            <div className="flex items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={() => signIn('login')}
                title="Log in to your account"
                aria-label="Log in"
                className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-sky-400" />
                <span className="hidden sm:inline">Log In</span>
              </button>
              <button
                type="button"
                onClick={() => signIn('register')}
                title="Create an account"
                aria-label="Register"
                className="hidden sm:flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register</span>
              </button>
            </div>
          )}

          {/* Pro-Only: Overflow Menu for Secondary Tools (2D/3D on smaller screens, Administration & SIRI SDK) */}
          {isProMode && (
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setIsMoreMenuOpen((prev) => !prev);
                setIsAutoSyncMenuOpen(false);
              }}
              aria-expanded={isMoreMenuOpen}
              aria-label="More options"
              title="Map View, Administration & Developer Tools"
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                isMoreMenuOpen
                  ? 'bg-slate-800 border-slate-700 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {isMoreMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsMoreMenuOpen(false)}
                />
                <div className="absolute right-0 top-full mt-2 z-50 w-56 bg-[#0B0F17]/98 backdrop-blur-xl border border-slate-800 rounded-xl shadow-2xl p-1.5 text-xs">
                  {activeView === 'LIVE_MAP' && (
                    <div className="lg:hidden pb-1.5 mb-1.5 border-b border-slate-800">
                      <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
                        Map Engine
                      </div>
                      <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-900 border border-slate-800 rounded-lg">
                        <button
                          type="button"
                          onClick={() => {
                            setRenderEngine('GOOGLE_MAPS_WEBGL');
                            trackEvent('switch_map_engine', { engine: '2D' });
                            setIsMoreMenuOpen(false);
                          }}
                          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                            renderEngine === 'GOOGLE_MAPS_WEBGL'
                              ? 'bg-sky-400 text-slate-950'
                              : 'text-slate-400 hover:text-slate-100'
                          }`}
                        >
                          <Compass className="w-3.5 h-3.5" />
                          <span>2D Map</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenderEngine('NYC_3D_CACHE');
                            setShowBuildings(true);
                            trackEvent('switch_map_engine', { engine: '3D' });
                            setIsMoreMenuOpen(false);
                          }}
                          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                            renderEngine === 'NYC_3D_CACHE'
                              ? 'bg-sky-400 text-slate-950'
                              : 'text-slate-400 hover:text-slate-100'
                          }`}
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>3D Map</span>
                        </button>
                      </div>
                    </div>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveView(
                          activeView === 'ADMIN_DASHBOARD' ? 'LIVE_MAP' : 'ADMIN_DASHBOARD'
                        );
                        setIsMoreMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-200 hover:bg-slate-800/80 hover:text-white transition-colors cursor-pointer text-left"
                    >
                      <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>
                        {activeView === 'ADMIN_DASHBOARD' ? 'Return to Live Map' : 'Administration'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIsBlueprintOpen(true);
                      setIsMoreMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-200 hover:bg-slate-800/80 hover:text-white transition-colors cursor-pointer text-left"
                  >
                    <Code2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>SIRI Blueprint &amp; SDK</span>
                  </button>
                </div>
              </>
            )}
          </div>
          )}
        </div>
      </header>

      {/* Main Workspace: Admin Dashboard (strictly authorized admins only) vs Full-Screen Map */}
      {isAdmin && activeView === 'ADMIN_DASHBOARD' ? (
        <div className="flex-1 min-h-0 relative overflow-hidden">
          <AdminDashboardView
            depots={depots}
            routes={routes}
            onBackToMap={() => setActiveView('LIVE_MAP')}
            onRefreshData={() => mutateDepots()}
          />
        </div>
      ) : (
        <main className="flex-1 relative min-h-0 overflow-hidden">
          {/* Full-Bleed 2D or 3D Map Canvas */}
          {(!isProMode || renderEngine === 'GOOGLE_MAPS_WEBGL') && clientGoogleMapsKey ? (
            <GoogleMapsWebGLCanvas
              apiKey={clientGoogleMapsKey}
              mapId="DEMO_MAP_ID"
              activities={displayActivities}
              selectedDepot={isProMode ? selectedDepot : null}
              selectedRouteId={selectedRouteId}
              selectedVehicleRef={selectedVehicleRef}
              journeyTrace={journeyTrace || null}
              routeStops={routeStops}
              buildingOpacity={buildingOpacity}
              showBuildings={isProMode ? showBuildings : false}
              showRouteShapes={isProMode ? showRouteShapes : true}
              showStops={isProMode ? showStops : true}
              showDepots={isProMode}
              hoveredRouteId={hoveredRouteId}
              sponsoredCampaigns={adwordsCampaigns}
              userLocation={gps.userLocation}
              gpsCenterTrigger={gpsCenterTrigger}
              cameraResetTrigger={cameraResetTrigger}
              routeShapeFilter={isProMode ? routeShapeFilter : ''}
              mapTypeId={isProMode ? googleMapTypeId : 'roadmap'}
              mapColorScheme={googleMapColorScheme}
              directionFilter={routeDirectionFilter}
              onSelectVehicle={handleSelectVehicle}
              onSelectDepot={handleSelectDepot}
              onSelectRoute={handleSelectRoute}
              onHoverRoute={setHoveredRouteId}
              onSwitchTo3DMap={() => {
                setAppMode('PRO');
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

          {/* Compact Service Alert Toast (positioned cleanly below the single top toolbar) */}
          <TransitAlertBannerOverlay
            alerts={transitAlerts}
            selectedDepotId={selectedDepotId}
            selectedRouteId={selectedRouteId}
          />

          {/* SINGLE COMPACT TOP MAP TOOLBAR */}
          <div
            className={`absolute top-3 right-3 z-30 pointer-events-none flex items-center gap-1.5 sm:gap-2 flex-wrap transition-all duration-200 ${
              isExploreDrawerOpen ? 'left-3 sm:left-[370px]' : 'left-3'
            }`}
          >
            {/* 1. Browse Routes & Depots Drawer Toggle */}
            <button
              type="button"
              onClick={() => {
                setIsExploreDrawerOpen((open) => {
                  const next = !open;
                  if (next) setActiveMapToolPopover('NONE');
                  return next;
                });
              }}
              aria-expanded={isExploreDrawerOpen}
              className={`pointer-events-auto flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 rounded-xl border text-xs font-semibold shadow-lg backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isExploreDrawerOpen
                  ? 'bg-sky-400 text-slate-950 border-sky-300'
                  : 'bg-[#0B0F17]/92 hover:bg-slate-900 text-slate-100 border-slate-700/80'
              }`}
            >
              {isExploreDrawerOpen ? (
                <>
                  <X className="w-3.5 h-3.5 shrink-0" />
                  <span>Close</span>
                </>
              ) : (
                <>
                  <PanelLeft className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Routes</span>
                  <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded bg-slate-800 text-slate-300">
                    {activities.length}
                  </span>
                </>
              )}
            </button>

            {/* 2A. Simple Mode: Quick Inline Route Search Combobox */}
            {!isProMode && (
              <div className="pointer-events-auto relative flex-1 min-w-0 sm:flex-none sm:w-64">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                  <input
                    type="text"
                    value={simpleRouteSearch}
                    onFocus={() => {
                      setIsSimpleSearchOpen(true);
                      setActiveMapToolPopover('NONE');
                    }}
                    onChange={(e) => {
                      setSimpleRouteSearch(e.target.value);
                      setIsSimpleSearchOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && simpleSearchMatches.length > 0) {
                        e.preventDefault();
                        handleSelectRoute(simpleSearchMatches[0].route.id);
                        setSimpleRouteSearch('');
                        setIsSimpleSearchOpen(false);
                      }
                    }}
                    placeholder="Find a route (e.g. B62, Q58)..."
                    aria-label="Search NYC bus routes"
                    className="w-full pl-8 pr-7 py-1.5 sm:py-2 rounded-xl bg-[#0B0F17]/92 backdrop-blur-md border border-slate-700/80 focus:border-sky-400 text-base sm:text-xs text-slate-100 placeholder:text-slate-400 shadow-lg outline-none transition-colors"
                  />
                  {simpleRouteSearch && (
                    <button
                      type="button"
                      onClick={() => setSimpleRouteSearch('')}
                      aria-label="Clear route search"
                      className="absolute right-2 p-0.5 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {isSimpleSearchOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setIsSimpleSearchOpen(false)}
                    />
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl bg-[#0B0F17]/98 backdrop-blur-xl border border-slate-800 shadow-2xl overflow-hidden">
                      <div className="px-3 py-1.5 border-b border-slate-800/80 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400">
                        <span>{simpleRouteSearch.trim() ? 'Matching Routes' : 'Popular Live Routes'}</span>
                        <span>{simpleSearchMatches.length}</span>
                      </div>
                      <div className="max-h-64 overflow-y-auto divide-y divide-slate-800/60">
                        {simpleSearchMatches.length === 0 ? (
                          <div className="px-3 py-5 text-center text-xs text-slate-400">
                            No routes match &quot;{simpleRouteSearch}&quot;.
                          </div>
                        ) : (
                          simpleSearchMatches.map(({ route, busCount }) => {
                            const isSelected = selectedRouteId === route.id;
                            return (
                              <button
                                key={route.id}
                                type="button"
                                onClick={() => {
                                  handleSelectRoute(route.id);
                                  setSimpleRouteSearch('');
                                  setIsSimpleSearchOpen(false);
                                }}
                                className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-sky-500/15 text-sky-200'
                                    : 'hover:bg-slate-900/90 text-slate-200'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="px-2 py-0.5 rounded font-mono text-[11px] font-bold shrink-0"
                                    style={{
                                      backgroundColor: `#${route.color || '0284c7'}`,
                                      color: `#${route.textColor || 'ffffff'}`,
                                    }}
                                  >
                                    {route.shortName}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-xs font-medium text-slate-100 truncate">
                                      {route.longName}
                                    </div>
                                    <div className="text-[10px] text-slate-400 truncate">
                                      {route.borough}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                                  <Bus className="w-3 h-3 text-sky-400" />
                                  <span>{busCount}</span>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 2B. Pro Mode: Filter by Depot Selector Button */}
            {isProMode && (
            <div className="pointer-events-auto flex items-center rounded-xl border shadow-lg backdrop-blur-md transition-colors overflow-hidden bg-[#0B0F17]/92 border-slate-700/80">
              <button
                type="button"
                onClick={() => {
                  setActiveMapToolPopover((prev) => (prev === 'DEPOTS' ? 'NONE' : 'DEPOTS'));
                }}
                aria-expanded={activeMapToolPopover === 'DEPOTS'}
                title="Filter map and routes by MTA Bus Depot"
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeMapToolPopover === 'DEPOTS' || selectedDepot
                    ? 'bg-amber-500/18 text-amber-200 hover:bg-amber-500/25'
                    : 'text-slate-200 hover:bg-slate-900'
                }`}
              >
                <Building2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="max-w-[130px] sm:max-w-[170px] truncate">
                  {selectedDepot ? selectedDepot.name.replace(/\s+Depot$/i, '') : 'By Depot'}
                </span>
                {selectedDepot ? (
                  <span className="px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 font-mono text-[10px] shrink-0">
                    {selectedDepot.code}
                  </span>
                ) : (
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform shrink-0 ${
                      activeMapToolPopover === 'DEPOTS' ? 'rotate-180 text-amber-300' : ''
                    }`}
                  />
                )}
              </button>
              {selectedDepot && (
                <button
                  type="button"
                  onClick={() => {
                    handleSelectDepot('ALL');
                    handleSelectRoute('ALL');
                    setRouteDirectionFilter('ALL');
                  }}
                  title="Clear depot filter (show all depots)"
                  aria-label="Clear depot filter"
                  className="px-2 py-2 bg-amber-500/18 hover:bg-amber-500/30 text-amber-300 hover:text-white border-l border-amber-500/30 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            )}

            {/* 3. Active Route Selection Chip (only visible when a route is selected) */}
            {selectedRouteObj && (
              <div className="pointer-events-auto flex items-center gap-1.5 pl-2.5 pr-1.5 py-1.5 rounded-xl bg-[#0B0F17]/92 backdrop-blur-md border border-slate-700/80 shadow-lg text-xs">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: `#${selectedRouteObj.color || '38BDF8'}` }}
                />
                <span className="font-mono font-bold text-slate-100 whitespace-nowrap">
                  {selectedRouteObj.shortName}
                </span>

                {(!isProMode || renderEngine === 'GOOGLE_MAPS_WEBGL') && (
                  <div className="hidden sm:flex items-center gap-0.5 ml-1 pl-1.5 border-l border-slate-800">
                    {(
                      [
                        { id: 'ALL', label: 'Both' },
                        { id: '0', label: 'Way 1' },
                        { id: '1', label: 'Way 2' },
                      ] as const
                    ).map((dir) => (
                      <button
                        key={dir.id}
                        type="button"
                        onClick={() => setRouteDirectionFilter(dir.id)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          routeDirectionFilter === dir.id
                            ? 'bg-sky-400/20 text-sky-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {dir.label}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    handleSelectRoute('ALL');
                    setRouteDirectionFilter('ALL');
                  }}
                  title="Clear active route filter"
                  aria-label="Clear route filter"
                  className="p-0.5 ml-0.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* 4. GPS Nearby Button */}
            <button
              type="button"
              onClick={() => {
                setIsSimpleSearchOpen(false);
                setActiveMapToolPopover((prev) => (prev === 'GPS' ? 'NONE' : 'GPS'));
              }}
              aria-expanded={activeMapToolPopover === 'GPS'}
              className={`pointer-events-auto flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold shadow-lg backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap ${
                activeMapToolPopover === 'GPS' || gps.isGpsActive
                  ? 'bg-sky-500/20 text-sky-300 border-sky-400/70'
                  : 'bg-[#0B0F17]/92 hover:bg-slate-900 text-slate-200 border-slate-700/80'
              }`}
              title="Find bus routes near your location"
            >
              <LocateFixed className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="hidden sm:inline">
                {gps.isGpsActive ? `Nearby (${gps.nearbyRoutes.length})` : 'Nearby'}
              </span>
            </button>

            {/* 5A. Simple Mode: Compact Light / Dark Map Theme Toggle */}
            {!isProMode && (
              <button
                type="button"
                onClick={() =>
                  setGoogleMapColorScheme((prev) => (prev === 'DARK' ? 'LIGHT' : 'DARK'))
                }
                title={
                  googleMapColorScheme === 'DARK'
                    ? 'Switch to Light Map'
                    : 'Switch to Dark Map'
                }
                aria-label="Toggle Light or Dark Map"
                className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold shadow-lg backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap bg-[#0B0F17]/92 hover:bg-slate-900 text-slate-200 border-slate-700/80"
              >
                {googleMapColorScheme === 'DARK' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="hidden md:inline">Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    <span className="hidden md:inline">Dark</span>
                  </>
                )}
              </button>
            )}

            {/* 5B. Pro Mode: Map & Tools Popover Button */}
            {isProMode && (
            <button
              type="button"
              onClick={() => {
                setActiveMapToolPopover((prev) =>
                  prev === 'MAP_TOOLS' || prev === 'LEGEND' || prev === 'SPEED'
                    ? 'NONE'
                    : 'MAP_TOOLS'
                );
              }}
              aria-expanded={
                activeMapToolPopover === 'MAP_TOOLS' ||
                activeMapToolPopover === 'LEGEND' ||
                activeMapToolPopover === 'SPEED'
              }
              className={`pointer-events-auto flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold shadow-lg backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap ${
                activeMapToolPopover === 'MAP_TOOLS' ||
                activeMapToolPopover === 'LEGEND' ||
                activeMapToolPopover === 'SPEED' ||
                routeShapeFilter.trim()
                  ? 'bg-sky-500/20 text-sky-300 border-sky-400/70'
                  : 'bg-[#0B0F17]/92 hover:bg-slate-900 text-slate-200 border-slate-700/80'
              }`}
              title="Map style, layers, route legend, and speed analytics"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Map &amp; Tools</span>
              {routeShapeFilter.trim() && (
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" />
              )}
            </button>
            )}
          </div>

          {/* ON-DEMAND MAP TOOL POPOVERS (Mutually Exclusive — Only One Open At A Time) */}
          {activeMapToolPopover !== 'NONE' && (
            <div
              className={`absolute right-3 z-40 pointer-events-none transition-all duration-200 sm:right-auto sm:top-16 ${
                selectedRouteObj ? 'top-[106px]' : 'top-[60px]'
              } ${
                isExploreDrawerOpen ? 'left-3 sm:left-[370px]' : 'left-3'
              }`}
            >
              {isProMode && activeMapToolPopover === 'DEPOTS' && (
                <div className="pointer-events-auto w-full max-w-full sm:w-[340px] rounded-xl bg-[#0B0F17]/96 backdrop-blur-xl border border-slate-800 shadow-2xl overflow-hidden text-xs">
                  <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="font-semibold text-slate-100 truncate">
                        Filter by Bus Depot ({depots.length})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {selectedDepotId !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectDepot('ALL');
                            setActiveMapToolPopover('NONE');
                          }}
                          className="text-[11px] text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
                        >
                          All Depots
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveMapToolPopover('NONE')}
                        className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                        aria-label="Close Depot Filter"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="p-3 border-b border-slate-800/80 space-y-2 bg-slate-950/60">
                    <div className="relative flex items-center">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" />
                      <input
                        type="text"
                        value={depotPopoverSearch}
                        onChange={(e) => setDepotPopoverSearch(e.target.value)}
                        placeholder="Search depot or route (e.g. Grand Ave, B62)..."
                        className="w-full pl-8 pr-7 py-1.5 bg-slate-900 border border-slate-800 focus:border-amber-400/70 rounded-lg text-xs text-slate-100 placeholder:text-slate-500 outline-none"
                      />
                      {depotPopoverSearch && (
                        <button
                          type="button"
                          onClick={() => setDepotPopoverSearch('')}
                          className="absolute right-2 text-slate-400 hover:text-white cursor-pointer"
                          aria-label="Clear depot search"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-4 gap-1 p-0.5 bg-slate-900 border border-slate-800 rounded-lg">
                      {(['ALL', 'Brooklyn', 'Queens', 'Manhattan'] as const).map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setDepotPopoverBorough(b)}
                          className={`py-1 px-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate ${
                            depotPopoverBorough === b
                              ? 'bg-amber-400 text-slate-950 font-semibold'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {b === 'ALL' ? 'All' : b}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-800/60">
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectDepot('ALL');
                        setActiveMapToolPopover('NONE');
                      }}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between transition-colors cursor-pointer ${
                        selectedDepotId === 'ALL'
                          ? 'bg-sky-500/12 text-sky-300'
                          : 'hover:bg-slate-900/70 text-slate-200'
                      }`}
                    >
                      <span className="font-semibold">All NYC Depots</span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {routes.length} routes
                      </span>
                    </button>

                    {filteredPopoverDepots.length === 0 ? (
                      <div className="px-3.5 py-6 text-center text-slate-400">
                        No depots match &quot;{depotPopoverSearch}&quot;.
                      </div>
                    ) : (
                      filteredPopoverDepots.map((depot) => {
                        const isSelected = selectedDepotId === depot.id;
                        const depotRoutes = routes.filter((r) => r.depotId === depot.id);
                        return (
                          <button
                            key={depot.id}
                            type="button"
                            onClick={() => {
                              handleSelectDepot(isSelected ? 'ALL' : depot.id);
                              setActiveMapToolPopover('NONE');
                            }}
                            className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-amber-500/14 border-l-2 border-l-amber-400'
                                : 'hover:bg-slate-900/70'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-100 truncate">
                                {depot.name}
                              </span>
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 shrink-0">
                                {depot.code} · {depot.borough}
                              </span>
                            </div>
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <div className="flex flex-wrap gap-1 min-w-0">
                                {depotRoutes.slice(0, 6).map((r) => (
                                  <span
                                    key={r.id}
                                    style={{ backgroundColor: `#${r.color || '0284c7'}` }}
                                    className="px-1.5 py-0.2 rounded font-mono text-[10px] font-bold text-white"
                                  >
                                    {r.shortName}
                                  </span>
                                ))}
                                {depotRoutes.length > 6 && (
                                  <span className="px-1 py-0.2 rounded bg-slate-800 font-mono text-[10px] text-slate-400">
                                    +{depotRoutes.length - 6}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                {depotRoutes.length} {depotRoutes.length === 1 ? 'route' : 'routes'}
                              </span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {activeMapToolPopover === 'GPS' && (
                <GpsNearbyRoutesCard
                  popoverMode
                  onClose={() => setActiveMapToolPopover('NONE')}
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
                    setActiveMapToolPopover('NONE');
                  }}
                  onSetRadius={gps.setFilterRadiusMeters}
                  onToggleFilterMap={gps.setFilterMapToNearby}
                  onRecenterGps={() => {
                    setGpsCenterTrigger((c) => c + 1);
                    setActiveMapToolPopover('NONE');
                  }}
                />
              )}

              {isProMode && activeMapToolPopover === 'MAP_TOOLS' && (
                <div className="pointer-events-auto w-full max-w-full sm:w-80 rounded-xl bg-[#0B0F17]/96 backdrop-blur-xl border border-slate-800 shadow-2xl overflow-hidden text-xs">
                  <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between">
                    <span className="font-semibold text-slate-100">Map &amp; Tools</span>
                    <button
                      type="button"
                      onClick={() => setActiveMapToolPopover('NONE')}
                      className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                      aria-label="Close Map & Tools"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-3.5 space-y-3.5 max-h-[75vh] overflow-y-auto">
                    {/* 2D Map Appearance OR 3D Camera Presets */}
                    {renderEngine === 'GOOGLE_MAPS_WEBGL' ? (
                      <div className="space-y-2">
                        <div className="text-[11px] font-medium text-slate-400">Map Style</div>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'roadmap', label: 'Road' },
                              { id: 'satellite', label: 'Satellite' },
                              { id: 'hybrid', label: 'Hybrid' },
                            ] as const
                          ).map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => setGoogleMapTypeId(mode.id)}
                              className={`py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                                googleMapTypeId === mode.id
                                  ? 'bg-sky-400/20 text-sky-300 border-sky-400/60 font-semibold'
                                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                              }`}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          <button
                            type="button"
                            onClick={() => setGoogleMapColorScheme('DARK')}
                            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                              googleMapColorScheme === 'DARK'
                                ? 'bg-sky-400/20 text-sky-300 border-sky-400/60 font-semibold'
                                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                            }`}
                          >
                            <Moon className="w-3.5 h-3.5" />
                            <span>Dark Theme</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setGoogleMapColorScheme('LIGHT')}
                            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                              googleMapColorScheme === 'LIGHT'
                                ? 'bg-sky-400/20 text-sky-300 border-sky-400/60 font-semibold'
                                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                            }`}
                          >
                            <Sun className="w-3.5 h-3.5" />
                            <span>Light Theme</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium text-slate-400">3D Camera</span>
                          <button
                            type="button"
                            onClick={() => {
                              setCameraPreset('STREET_3D');
                              setCameraResetTrigger((c) => c + 1);
                            }}
                            className="flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Re-center</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'STREET_3D', label: 'Street' },
                              { id: 'ISOMETRIC_3D', label: 'Skyline' },
                              { id: 'TACTICAL_TOP', label: 'Top-Down' },
                            ] as const
                          ).map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                if (preset.id !== 'TACTICAL_TOP') setShowBuildings(true);
                                setCameraPreset(preset.id);
                              }}
                              className={`py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                                cameraPreset === preset.id
                                  ? 'bg-sky-400/20 text-sky-300 border-sky-400/60 font-semibold'
                                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Map Layers */}
                    <div className="pt-3 border-t border-slate-800 space-y-2.5">
                      <div className="text-[11px] font-medium text-slate-400">Map Layers</div>
                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          onClick={() => setShowBuildings((v) => !v)}
                          className={`py-1.5 px-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                            showBuildings
                              ? 'bg-sky-400/20 text-sky-300 border-sky-400/60 font-semibold'
                              : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                          }`}
                        >
                          Buildings
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowRouteShapes((v) => !v)}
                          className={`py-1.5 px-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                            showRouteShapes
                              ? 'bg-sky-400/20 text-sky-300 border-sky-400/60 font-semibold'
                              : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                          }`}
                        >
                          Routes
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowStops((v) => !v)}
                          className={`py-1.5 px-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                            showStops
                              ? 'bg-sky-400/20 text-sky-300 border-sky-400/60 font-semibold'
                              : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                          }`}
                        >
                          Stops
                        </button>
                      </div>

                      {showBuildings && (
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <label
                            htmlFor="building-opacity-slider"
                            className="text-[11px] text-slate-400 flex items-center gap-1.5"
                          >
                            <Eye className="w-3 h-3 text-sky-400" />
                            <span>3D Building Opacity</span>
                          </label>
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
                            <span className="font-mono text-[11px] text-sky-400 tabular-nums w-8 text-right">
                              {Math.round(buildingOpacity * 100)}%
                            </span>
                          </div>
                        </div>
                      )}

                      <div className="relative flex items-center">
                        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" />
                        <input
                          type="text"
                          value={routeShapeFilter}
                          onChange={(e) => setRouteShapeFilter(e.target.value)}
                          placeholder="Filter route lines (e.g. Q44, B62)..."
                          className="w-full pl-8 pr-7 py-1.5 bg-slate-900 border border-slate-800 focus:border-sky-400 rounded-lg text-xs text-slate-100 placeholder:text-slate-500 outline-none"
                        />
                        {routeShapeFilter && (
                          <button
                            type="button"
                            onClick={() => setRouteShapeFilter('')}
                            className="absolute right-2 text-slate-400 hover:text-white cursor-pointer"
                            aria-label="Clear route line filter"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {routeShapeFilter.trim() && (
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>
                            Showing <strong className="text-sky-400">{matchingRouteCount}</strong> of{' '}
                            {ROUTE_CATALOG.length} lines
                          </span>
                          <button
                            type="button"
                            onClick={() => setRouteShapeFilter('')}
                            className="text-sky-400 hover:underline cursor-pointer"
                          >
                            Reset
                          </button>
                        </div>
                      )}
                    </div>

                    {/* On-Demand Analytics & Legend Launchers */}
                    <div className="pt-3 border-t border-slate-800 space-y-1.5">
                      <div className="text-[11px] font-medium text-slate-400 mb-1">
                        Tools &amp; Insights
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveMapToolPopover('LEGEND')}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-slate-200 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2 font-medium">
                          <Palette className="w-3.5 h-3.5 text-sky-400" />
                          <span>Route Colors &amp; 5-Min Alerts</span>
                        </span>
                        <span className="text-[11px] text-slate-500">Open</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveMapToolPopover('SPEED')}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-slate-200 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2 font-medium">
                          <Gauge className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Route Speed Analytics</span>
                        </span>
                        <span className="text-[11px] text-slate-500">Open</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => refreshSiriNow()}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-slate-200 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2 font-medium">
                          <RefreshCw
                            className={`w-3.5 h-3.5 text-sky-400 ${
                              isPollingSiri ? 'animate-spin' : ''
                            }`}
                          />
                          <span>Refresh Live Bus Feed</span>
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {isCurrentSelectionAutoSyncActive ? `${pollIntervalSec}s` : 'Paused'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {isProMode && activeMapToolPopover === 'LEGEND' && (
                <RouteColorLegendPanel
                  defaultExpanded
                  onClose={() => setActiveMapToolPopover('NONE')}
                  routes={routes}
                  activities={activities}
                  selectedDepot={selectedDepot}
                  selectedRouteId={selectedRouteId}
                  selectedVehicleRef={selectedVehicleRef}
                  hoveredRouteId={hoveredRouteId}
                  onSelectRoute={(r) => {
                    handleSelectRoute(r);
                  }}
                  onSelectVehicle={(v) => {
                    handleSelectVehicle(v);
                    setActiveMapToolPopover('NONE');
                  }}
                  onHoverRoute={setHoveredRouteId}
                />
              )}

              {isProMode && activeMapToolPopover === 'SPEED' && (
                <RouteSpeedAnalyticsPanel
                  defaultExpanded
                  onClose={() => setActiveMapToolPopover('NONE')}
                  routes={routes}
                  activities={activities}
                  selectedRouteId={selectedRouteId}
                  onSelectRoute={handleSelectRoute}
                  selectedDepotId={selectedDepotId}
                  onSelectDepot={handleSelectDepot}
                />
              )}
            </div>
          )}

          {/* Collapsible Left Slide-Over Drawer: Explore Routes, Live ETAs & Schedules */}
          {isExploreDrawerOpen && (
            <>
              <div
                className="xl:hidden absolute inset-0 bg-black/45 backdrop-blur-[1px] z-30 cursor-pointer"
                onClick={() => setIsExploreDrawerOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute inset-y-0 left-0 z-40 w-full sm:w-[356px] max-w-full shadow-2xl">
                <DepotCommandPanel
                  appMode={appMode}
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
                  onSwitchToMap={() => setIsExploreDrawerOpen(false)}
                  className="flex"
                />
              </div>
            </>
          )}

          {/* Collapsible Right Slide-Over Drawer: Commuter-First Bus Details */}
          {selectedVehicleRef && (
            <BusJourneyInspector
              appMode={appMode}
              trace={journeyTrace}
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
        </main>
      )}

      {/* Global Live Arrival Notification Toast */}
      {arrivalToast && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed top-16 right-3 sm:right-5 z-50 w-[calc(100vw-1.5rem)] sm:w-96 bg-[#0B0F17]/95 backdrop-blur-xl border border-amber-400/50 rounded-2xl shadow-2xl p-3.5 text-slate-100"
        >
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border border-white/15"
              style={{ backgroundColor: `${arrivalToast.routeColor}26` }}
            >
              <BellRing className="w-4 h-4 text-amber-400" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white shrink-0"
                  style={{ backgroundColor: arrivalToast.routeColor }}
                >
                  {arrivalToast.routeShortName}
                </span>
                <span className="text-[11px] font-mono text-amber-300 font-semibold">
                  {arrivalToast.etaMinutes < 1
                    ? 'Arriving now'
                    : `${Math.max(1, Math.round(arrivalToast.etaMinutes))} min away`}
                </span>
              </div>
              <div className="text-xs font-bold text-white leading-snug">
                {arrivalToast.title}
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                {arrivalToast.body}
              </p>

              <div className="flex items-center gap-2 mt-2.5">
                {arrivalToast.vehicleRef && (
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectRoute(arrivalToast.routeId);
                      handleSelectVehicle(arrivalToast.vehicleRef || null);
                      setActiveView('LIVE_MAP');
                      setArrivalToast(null);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    Track Bus #{arrivalToast.vehicleNumber}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setArrivalToast(null)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium transition-colors cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setArrivalToast(null)}
              aria-label="Dismiss notification"
              className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <CommuterAlertsModal
        isOpen={isCommuterAlertsOpen}
        onClose={() => setIsCommuterAlertsOpen(false)}
        availableRoutes={routes}
        activities={activities}
        defaultRouteId={selectedRouteId}
        userLocation={gps.userLocation}
        onTriggerTestToast={(toast) => setArrivalToast(toast)}
      />

      <UserProfileModal
        isOpen={isUserProfileOpen}
        onClose={() => setIsUserProfileOpen(false)}
        routes={routes}
        depots={depots}
        onFocusHomeDepot={(depotId) => {
          setActiveView('LIVE_MAP');
          handleSelectDepot(depotId);
        }}
      />

      <SiriBlueprintModal
        isOpen={isProMode && isBlueprintOpen}
        onClose={() => setIsBlueprintOpen(false)}
        siriPayload={siriPayload || null}
        journeyTrace={journeyTrace || null}
        envConfig={envConfig || null}
      />
    </div>
  );
}
