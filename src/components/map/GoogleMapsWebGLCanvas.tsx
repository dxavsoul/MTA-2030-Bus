import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  APIProvider,
  Map,
  AdvancedMarker,
  InfoWindow,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  Layers,
  MapPin,
  Navigation,
  Eye,
  Bus,
  CheckCircle2,
  Maximize2,
  RotateCcw,
  Users,
} from 'lucide-react';
import {
  MtaDepot,
  ObaStop,
  SiriMonitoredJourneyTraceResponse,
  SiriVehicleActivity,
} from '../../types/transit';
import { AdWordsCampaign } from '../../types/admin';
import { parseVehicleOccupancy } from '../../services/siriPayloadParser';
import {
  NYC_3D_BUILDINGS,
  NYC_CENTER,
  ROUTE_CATALOG,
  MTA_DEPOTS,
  getRouteDirectionBreakdown,
} from '../../data/nycMtaCache';
import { createGoogleMapsTransparentBuildingOverlay } from '../../lib/webglBuildingOverlay';
import { UserGpsLocation } from '../../services/gpsLocationService';
import { detectArticulatedCoach } from '../../lib/mtaBus3DFactory';
import { getMta3DBusSpriteDataUrl } from '../../lib/mtaBus3DSpriteRenderer';

interface GoogleMapsWebGLCanvasProps {
  apiKey: string;
  mapId: string;
  activities: SiriVehicleActivity[];
  selectedDepot: MtaDepot | null;
  selectedRouteId: string;
  selectedVehicleRef: string | null;
  journeyTrace: SiriMonitoredJourneyTraceResponse | null;
  routeStops?: ObaStop[];
  buildingOpacity: number;
  showBuildings: boolean;
  showRouteShapes: boolean;
  showStops?: boolean;
  hoveredRouteId?: string | null;
  sponsoredCampaigns?: AdWordsCampaign[];
  userLocation?: UserGpsLocation | null;
  gpsCenterTrigger?: number;
  cameraResetTrigger?: number;
  routeShapeFilter?: string;
  onSelectVehicle: (vehicleRef: string | null) => void;
  onSelectDepot?: (depotId: string) => void;
  onSelectRoute?: (routeId: string) => void;
  onHoverRoute?: (routeId: string | null) => void;
  onSwitchTo3DMap?: () => void;
}

/**
 * Controller component that manages polyline drawing, route highlighting,
 * bounds auto-framing, and the optional 3D glass building overlay.
 */
const MapRouteAndOverlayController: React.FC<{
  buildingOpacity: number;
  showBuildings: boolean;
  selectedDepot: MtaDepot | null;
  selectedRouteId: string;
  selectedVehicleRef: string | null;
  activities: SiriVehicleActivity[];
  journeyTrace: SiriMonitoredJourneyTraceResponse | null;
  showRouteShapes: boolean;
  hoveredRouteId?: string | null;
  userLocation?: UserGpsLocation | null;
  gpsCenterTrigger?: number;
  cameraResetTrigger?: number;
  routeFocusRequest?: { mode: 'ORIGIN' | 'FULL' | 'TERMINUS'; seq: number } | null;
  routeShapeFilter?: string;
  directionFilter?: 'ALL' | '0' | '1';
  onSelectRoute?: (routeId: string) => void;
  onHoverRoute?: (routeId: string | null) => void;
  onViewportChange?: (viewport: { heading: number; zoom: number }) => void;
}> = ({
  buildingOpacity,
  showBuildings,
  selectedDepot,
  selectedRouteId,
  selectedVehicleRef,
  activities,
  journeyTrace,
  showRouteShapes,
  hoveredRouteId,
  userLocation,
  gpsCenterTrigger,
  cameraResetTrigger,
  routeFocusRequest,
  routeShapeFilter,
  directionFilter = 'ALL',
  onSelectRoute,
  onHoverRoute,
  onViewportChange,
}) => {
  const map = useMap();
  const overlayRef = useRef<ReturnType<typeof createGoogleMapsTransparentBuildingOverlay> | null>(
    null
  );
  const routePolylinesRef = useRef<google.maps.Polyline[]>([]);
  const journeyPolylinesRef = useRef<google.maps.Polyline[]>([]);

  // Keep latest callbacks in refs so polyline rendering doesn't re-trigger on parent re-renders
  const onSelectRouteRef = useRef(onSelectRoute);
  const onHoverRouteRef = useRef(onHoverRoute);
  const onViewportChangeRef = useRef(onViewportChange);
  useEffect(() => {
    onSelectRouteRef.current = onSelectRoute;
    onHoverRouteRef.current = onHoverRoute;
    onViewportChangeRef.current = onViewportChange;
  }, [onSelectRoute, onHoverRoute, onViewportChange]);

  // Track map rotation heading and zoom level so 3D MTA buses stay aligned with street orientation
  useEffect(() => {
    if (!map) return;
    const syncViewport = () => {
      onViewportChangeRef.current?.({
        heading: map.getHeading() || 0,
        zoom: map.getZoom() || 12,
      });
    };
    syncViewport();
    const headingListener = map.addListener('heading_changed', syncViewport);
    const zoomListener = map.addListener('zoom_changed', syncViewport);
    return () => {
      headingListener.remove();
      zoomListener.remove();
    };
  }, [map]);

  // Track last-fitted route/depot/vehicle/reset triggers so user zoom/pan into one section is preserved
  const lastFittedRouteIdRef = useRef<string | null>(null);
  const lastFittedDepotIdRef = useRef<string | null>(null);
  const lastResetTriggerRef = useRef<number>(cameraResetTrigger || 0);
  const lastPannedVehicleRef = useRef<string | null>(null);
  const lastGpsKeyRef = useRef<string>('');

  // 1. Optional 3D Building Overlay (isolated with pointer-events: none)
  useEffect(() => {
    if (!map) return;

    if (showBuildings && buildingOpacity > 0.05) {
      if (!overlayRef.current) {
        overlayRef.current = createGoogleMapsTransparentBuildingOverlay({
          map,
          anchor: NYC_CENTER,
          buildings: NYC_3D_BUILDINGS,
          initialOpacity: buildingOpacity,
        });
      } else {
        overlayRef.current.setBuildingOpacity(buildingOpacity);
      }
    } else if (overlayRef.current) {
      overlayRef.current.dispose();
      overlayRef.current = null;
    }

    return () => {
      if (overlayRef.current) {
        overlayRef.current.dispose();
        overlayRef.current = null;
      }
    };
  }, [map, showBuildings, buildingOpacity]);

  // 2A. Camera Bounds Auto-Framing: ONLY runs when selectedRouteId, selectedDepot.id, or cameraResetTrigger actually changes
  useEffect(() => {
    if (!map || typeof google === 'undefined') return;

    const currentDepotId = selectedDepot?.id || null;
    const resetChanged = (cameraResetTrigger || 0) !== lastResetTriggerRef.current;
    const routeChanged = selectedRouteId !== lastFittedRouteIdRef.current;
    const depotChanged = currentDepotId !== lastFittedDepotIdRef.current;

    lastResetTriggerRef.current = cameraResetTrigger || 0;
    lastFittedRouteIdRef.current = selectedRouteId;
    lastFittedDepotIdRef.current = currentDepotId;

    if (!routeChanged && !depotChanged && !resetChanged) {
      return;
    }

    const selectedDef = ROUTE_CATALOG.find(
      (r) => r.route.id === selectedRouteId || r.route.shortName === selectedRouteId
    );

    if (selectedDef && selectedDef.shapePoints.length > 0 && (routeChanged || resetChanged)) {
      const bounds = new google.maps.LatLngBounds();
      selectedDef.shapePoints.forEach((pt) => bounds.extend(pt));
      map.fitBounds(bounds, { top: 70, bottom: 90, left: 70, right: 70 });
    } else if (
      selectedDepot &&
      selectedRouteId === 'ALL' &&
      (depotChanged || routeChanged || resetChanged)
    ) {
      const bounds = new google.maps.LatLngBounds();
      bounds.extend(selectedDepot.location);
      const depotRoutes = ROUTE_CATALOG.filter((r) => r.route.depotId === selectedDepot.id);
      depotRoutes.forEach((def) => {
        def.shapePoints.forEach((pt) => bounds.extend(pt));
      });
      map.fitBounds(bounds, { top: 70, bottom: 90, left: 70, right: 70 });
    } else if (!selectedDepot && selectedRouteId === 'ALL' && resetChanged) {
      map.panTo(NYC_CENTER);
      map.setZoom(12);
    }
  }, [map, selectedRouteId, selectedDepot?.id, cameraResetTrigger]);

  // 2B. Explicit User Quick-Focus Request (Origin, Full Route, Terminus buttons)
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !routeFocusRequest) return;

    const selectedDef = ROUTE_CATALOG.find(
      (r) => r.route.id === selectedRouteId || r.route.shortName === selectedRouteId
    );
    if (!selectedDef || selectedDef.shapePoints.length === 0) return;

    if (routeFocusRequest.mode === 'ORIGIN') {
      map.panTo(selectedDef.shapePoints[0]);
      map.setZoom(16);
    } else if (routeFocusRequest.mode === 'TERMINUS') {
      map.panTo(selectedDef.shapePoints[selectedDef.shapePoints.length - 1]);
      map.setZoom(16);
    } else if (routeFocusRequest.mode === 'FULL') {
      const bounds = new google.maps.LatLngBounds();
      selectedDef.shapePoints.forEach((pt) => bounds.extend(pt));
      map.fitBounds(bounds, { top: 70, bottom: 90, left: 70, right: 70 });
    }
  }, [map, routeFocusRequest, selectedRouteId]);

  // 2C. High-contrast, multi-layer Precision Bus Route Polylines (never resets camera zoom/pan)
  useEffect(() => {
    if (!map || typeof google === 'undefined') return;

    // Clean up previous polylines
    routePolylinesRef.current.forEach((p) => p.setMap(null));
    routePolylinesRef.current = [];

    if (!showRouteShapes) return;

    const activeDepotId = selectedDepot?.id || null;

    // Render all routes or filtered routes
    const filterQ = (routeShapeFilter || '').trim().toLowerCase();
    for (const def of ROUTE_CATALOG) {
      if (filterQ) {
        const matches =
          def.route.shortName.toLowerCase().includes(filterQ) ||
          def.route.id.toLowerCase().includes(filterQ) ||
          (def.route.longName && def.route.longName.toLowerCase().includes(filterQ));
        if (!matches) continue;
      }
      const isSelected =
        selectedRouteId === def.route.id || selectedRouteId === def.route.shortName;
      const isHovered =
        hoveredRouteId === def.route.id || hoveredRouteId === def.route.shortName;
      const isDepotRoute = !activeDepotId || def.route.depotId === activeDepotId;

      // When a specific route is hovered or selected, elevate its contrast over overlapping lines
      let strokeOpacity = 0.8;
      let strokeWeight = 4;
      let zIndex = 20;

      if (hoveredRouteId) {
        if (isHovered) {
          strokeOpacity = 1.0;
          strokeWeight = 6.5;
          zIndex = 85;
        } else {
          strokeOpacity = 0.18;
          strokeWeight = 2;
          zIndex = 5;
        }
      } else if (selectedRouteId !== 'ALL') {
        if (isSelected) {
          strokeOpacity = 1.0;
          strokeWeight = 5.5;
          zIndex = 65;
        } else {
          strokeOpacity = 0.22;
          strokeWeight = 2.5;
          zIndex = 10;
        }
      } else if (activeDepotId) {
        if (isDepotRoute) {
          strokeOpacity = 0.92;
          strokeWeight = 4.5;
          zIndex = 35;
        } else {
          strokeOpacity = 0.18;
          strokeWeight = 2;
          zIndex = 5;
        }
      }

      // 1. Ambient Glow Underlay for selected or hovered route (futuristic glass transit glow)
      if (isSelected || isHovered) {
        const glow = new google.maps.Polyline({
          path: def.shapePoints,
          geodesic: false, // Ensures planar alignment to city street grid
          strokeColor: `#${def.route.color}`,
          strokeOpacity: isHovered ? 0.38 : 0.26,
          strokeWeight: strokeWeight + 12,
          zIndex: zIndex - 2,
          clickable: false,
          map,
        });
        routePolylinesRef.current.push(glow);
      }

      // 2. High-contrast Dark/Light Casing Outline
      const casing = new google.maps.Polyline({
        path: def.shapePoints,
        geodesic: false,
        strokeColor: isHovered ? '#FFFFFF' : '#070A14',
        strokeOpacity: isHovered ? 0.95 : isSelected ? 0.95 : Math.max(0.2, strokeOpacity * 0.75),
        strokeWeight: strokeWeight + (isHovered ? 4.5 : isSelected ? 3.5 : 2),
        zIndex: zIndex - 1,
        clickable: false, // Prevents casing from swallowing hover/click events
        map,
      });
      routePolylinesRef.current.push(casing);

      // 3. Core High-Precision Colored Route Line
      const arrowSymbolPath =
        isSelected && directionFilter === '1'
          ? google.maps.SymbolPath.BACKWARD_CLOSED_ARROW
          : google.maps.SymbolPath.FORWARD_CLOSED_ARROW;

      const poly = new google.maps.Polyline({
        path: def.shapePoints,
        geodesic: false,
        strokeColor: `#${def.route.color}`,
        strokeOpacity,
        strokeWeight,
        zIndex,
        icons:
          isSelected || isHovered
            ? [
                {
                  icon: {
                    path: arrowSymbolPath,
                    scale: isSelected ? 3.2 : 2.5,
                    fillColor:
                      isSelected && directionFilter === '1'
                        ? '#38BDF8'
                        : `#${def.route.color}`,
                    fillOpacity: 1,
                    strokeColor: '#FFFFFF',
                    strokeWeight: 1.5,
                  },
                  offset: '25px',
                  repeat: '75px',
                },
              ]
            : undefined,
        map,
      });

      // Hovering any polyline highlights that route and changes mouse cursor
      poly.addListener('mouseover', () => {
        map.setOptions({ draggableCursor: 'pointer' });
        onHoverRouteRef.current?.(def.route.id);
      });
      poly.addListener('mouseout', () => {
        map.setOptions({ draggableCursor: undefined });
        onHoverRouteRef.current?.(null);
      });

      // Clicking any polyline selects that route
      poly.addListener('click', () => {
        onSelectRouteRef.current?.(def.route.id);
      });

      routePolylinesRef.current.push(poly);
    }

    return () => {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
    };
  }, [
    map,
    selectedDepot?.id,
    selectedRouteId,
    hoveredRouteId,
    showRouteShapes,
    routeShapeFilter,
    directionFilter,
  ]);

  // 3. High-Precision Historical & Projected Journey Polylines for selected vehicle
  useEffect(() => {
    if (!map || typeof google === 'undefined') return;

    journeyPolylinesRef.current.forEach((p) => p.setMap(null));
    journeyPolylinesRef.current = [];

    if (journeyTrace) {
      if (journeyTrace.HistoricalPath && journeyTrace.HistoricalPath.length > 0) {
        // Casing for historical traveled path
        const histCasing = new google.maps.Polyline({
          path: journeyTrace.HistoricalPath.map((p) => ({ lat: p.lat, lng: p.lng })),
          geodesic: false,
          strokeColor: '#052E16',
          strokeOpacity: 0.9,
          strokeWeight: 8,
          clickable: false,
          zIndex: 59,
          map,
        });
        journeyPolylinesRef.current.push(histCasing);

        const histPoly = new google.maps.Polyline({
          path: journeyTrace.HistoricalPath.map((p) => ({ lat: p.lat, lng: p.lng })),
          geodesic: false,
          strokeColor: '#10B981',
          strokeOpacity: 0.95,
          strokeWeight: 5,
          zIndex: 60,
          map,
        });
        journeyPolylinesRef.current.push(histPoly);
      }

      if (journeyTrace.ProjectedPath && journeyTrace.ProjectedPath.length > 0) {
        // High-precision dashed projected path to upcoming stops
        const projPoly = new google.maps.Polyline({
          path: journeyTrace.ProjectedPath.map((p) => ({ lat: p.lat, lng: p.lng })),
          geodesic: false,
          strokeColor: '#F59E0B',
          strokeOpacity: 0.85,
          strokeWeight: 4,
          icons: [
            {
              icon: {
                path: 'M 0,-1 0,1',
                strokeOpacity: 1,
                strokeWeight: 3,
                scale: 3,
                strokeColor: '#FBBF24',
              },
              offset: '0',
              repeat: '16px',
            },
          ],
          zIndex: 58,
          map,
        });
        journeyPolylinesRef.current.push(projPoly);
      }
    }

    return () => {
      journeyPolylinesRef.current.forEach((p) => p.setMap(null));
      journeyPolylinesRef.current = [];
    };
  }, [map, journeyTrace]);

  // 4. Pan to selected vehicle ONLY when selectedVehicleRef actually changes to a new vehicle
  useEffect(() => {
    if (!map) return;
    if (!selectedVehicleRef) {
      lastPannedVehicleRef.current = null;
      return;
    }
    if (selectedVehicleRef === lastPannedVehicleRef.current) return;

    const bus = activities.find(
      (a) => a.MonitoredVehicleJourney.VehicleRef === selectedVehicleRef
    );
    if (bus) {
      lastPannedVehicleRef.current = selectedVehicleRef;
      map.panTo({
        lat: bus.MonitoredVehicleJourney.VehicleLocation.Latitude,
        lng: bus.MonitoredVehicleJourney.VehicleLocation.Longitude,
      });
      map.setZoom(16);
    }
  }, [map, selectedVehicleRef, activities]);

  // 5. Pan to user GPS location ONLY when location or gpsCenterTrigger changes
  useEffect(() => {
    if (!map || !userLocation) return;
    const gpsKey = `${userLocation.lat.toFixed(6)},${userLocation.lng.toFixed(6)},${gpsCenterTrigger || 0}`;
    if (gpsKey === lastGpsKeyRef.current) return;
    lastGpsKeyRef.current = gpsKey;

    map.panTo({
      lat: userLocation.lat,
      lng: userLocation.lng,
    });
    map.setZoom(15);
  }, [map, userLocation, gpsCenterTrigger]);

  return null;
};

export const GoogleMapsWebGLCanvas: React.FC<GoogleMapsWebGLCanvasProps> = ({
  apiKey,
  mapId,
  activities,
  selectedDepot,
  selectedRouteId,
  selectedVehicleRef,
  journeyTrace,
  routeStops = [],
  buildingOpacity,
  showBuildings,
  showRouteShapes,
  showStops = true,
  hoveredRouteId,
  sponsoredCampaigns = [],
  userLocation,
  gpsCenterTrigger,
  cameraResetTrigger,
  routeShapeFilter,
  onSelectVehicle,
  onSelectDepot,
  onSelectRoute,
  onHoverRoute,
  onSwitchTo3DMap,
}) => {
  const [mapColorScheme, setMapColorScheme] = useState<'DARK' | 'LIGHT'>('DARK');
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'satellite' | 'hybrid'>('roadmap');
  const [is3DView, setIs3DView] = useState<boolean>(false);
  const [hoveredStop, setHoveredStop] = useState<ObaStop | null>(null);
  const [selectedStop, setSelectedStop] = useState<ObaStop | null>(null);
  const [routeFocusRequest, setRouteFocusRequest] = useState<{
    mode: 'ORIGIN' | 'FULL' | 'TERMINUS';
    seq: number;
  } | null>(null);
  const [directionFilter, setDirectionFilter] = useState<'ALL' | '0' | '1'>('ALL');
  const [mapViewport, setMapViewport] = useState<{ heading: number; zoom: number }>({
    heading: 0,
    zoom: 12,
  });
  const [hoveredVehicleRef, setHoveredVehicleRef] = useState<string | null>(null);

  // Reset direction filter when selected route changes
  useEffect(() => {
    setDirectionFilter('ALL');
  }, [selectedRouteId]);

  // Active selected route object
  const activeRouteDef = useMemo(() => {
    return ROUTE_CATALOG.find(
      (r) => r.route.id === selectedRouteId || r.route.shortName === selectedRouteId
    );
  }, [selectedRouteId]);

  // Direction & bus count breakdown for the active selected route
  const activeRouteDirectionBreakdown = useMemo(() => {
    if (!activeRouteDef) return null;
    return getRouteDirectionBreakdown(activeRouteDef.route.id, activities);
  }, [activeRouteDef, activities]);

  // Hovered route object
  const hoveredRouteDef = useMemo(() => {
    if (!hoveredRouteId) return null;
    return (
      ROUTE_CATALOG.find(
        (r) => r.route.id === hoveredRouteId || r.route.shortName === hoveredRouteId
      ) || null
    );
  }, [hoveredRouteId]);

  // Direction & bus count breakdown for hovered route
  const hoveredRouteDirectionBreakdown = useMemo(() => {
    if (!hoveredRouteDef) return null;
    return getRouteDirectionBreakdown(hoveredRouteDef.route.id, activities);
  }, [hoveredRouteDef, activities]);

  // Filter activities by directionFilter when a specific direction is chosen
  const directionFilteredActivities = useMemo(() => {
    if (directionFilter === 'ALL') return activities;
    return activities.filter(
      (a) => String(a.MonitoredVehicleJourney.DirectionRef) === directionFilter
    );
  }, [activities, directionFilter]);

  // Stops to display: if a route is selected, show its stops; else show stops filtered by routeShapeFilter
  const stopsToDisplay = useMemo(() => {
    const filterQ = (routeShapeFilter || '').trim().toLowerCase();

    if (activeRouteDef && activeRouteDef.stops?.length) {
      if (!filterQ) return activeRouteDef.stops;
      const isRouteMatch =
        activeRouteDef.route.shortName.toLowerCase().includes(filterQ) ||
        activeRouteDef.route.id.toLowerCase().includes(filterQ);
      if (isRouteMatch) return activeRouteDef.stops;
      return activeRouteDef.stops.filter((stop) =>
        stop.routeIds?.some((rId) => rId.toLowerCase().includes(filterQ))
      );
    }

    if (filterQ) {
      const matchingRoutes = ROUTE_CATALOG.filter(
        (def) =>
          def.route.shortName.toLowerCase().includes(filterQ) ||
          def.route.id.toLowerCase().includes(filterQ) ||
          (def.route.longName && def.route.longName.toLowerCase().includes(filterQ))
      );
      return matchingRoutes.flatMap((r) => r.stops);
    }

    if (routeStops && routeStops.length > 0) {
      return routeStops;
    }
    return [];
  }, [activeRouteDef, routeStops, routeShapeFilter]);

  // Effective map ID: use DEMO_MAP_ID or provided mapId per CF9
  const effectiveMapId = mapId && mapId.startsWith('DEMO_') ? mapId : 'DEMO_MAP_ID';

  return (
    <div className="w-full h-full relative overflow-hidden bg-[#0B0F17]">
      <APIProvider apiKey={apiKey}>
        <Map
          defaultCenter={NYC_CENTER}
          defaultZoom={12}
          defaultTilt={is3DView ? 45 : 0}
          defaultHeading={0}
          mapId={effectiveMapId}
          colorScheme={mapColorScheme}
          mapTypeId={mapTypeId}
          gestureHandling="greedy"
          disableDefaultUI={false}
          zoomControl={true}
          mapTypeControl={false}
          streetViewControl={false}
          fullscreenControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          className="w-full h-full"
        >
          <MapRouteAndOverlayController
            buildingOpacity={buildingOpacity}
            showBuildings={showBuildings}
            selectedDepot={selectedDepot}
            selectedRouteId={selectedRouteId}
            selectedVehicleRef={selectedVehicleRef}
            activities={activities}
            journeyTrace={journeyTrace}
            showRouteShapes={showRouteShapes}
            hoveredRouteId={hoveredRouteId}
            userLocation={userLocation}
            gpsCenterTrigger={gpsCenterTrigger}
            cameraResetTrigger={cameraResetTrigger}
            routeFocusRequest={routeFocusRequest}
            routeShapeFilter={routeShapeFilter}
            directionFilter={directionFilter}
            onSelectRoute={onSelectRoute}
            onHoverRoute={onHoverRoute}
            onViewportChange={setMapViewport}
          />

          {/* Interactive Stops along Selected Route */}
          {showStops &&
            stopsToDisplay.map((stop, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === stopsToDisplay.length - 1;
              const isTerminal = isFirst || isLast;
              const isSelected = selectedStop?.id === stop.id;

              return (
                <AdvancedMarker
                  key={`stop-${stop.id}-${idx}`}
                  position={{ lat: stop.lat, lng: stop.lon }}
                  onClick={() => setSelectedStop(isSelected ? null : stop)}
                  zIndex={isTerminal ? 35 : 25}
                >
                  <div
                    className={`group relative flex items-center justify-center cursor-pointer transition-transform ${
                      isSelected ? 'scale-125' : 'hover:scale-110'
                    }`}
                    onMouseEnter={() => setHoveredStop(stop)}
                    onMouseLeave={() => setHoveredStop(null)}
                  >
                    {isTerminal ? (
                      <div className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-mono text-[9px] font-bold border-2 border-slate-900 shadow-md flex items-center gap-1">
                        <MapPin className="w-2.5 h-2.5" />
                        <span>{isFirst ? 'START' : 'TERM'}</span>
                      </div>
                    ) : (
                      <div className="w-3.5 h-3.5 rounded-full bg-white border-2 border-sky-500 shadow-sm flex items-center justify-center">
                        <div className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                      </div>
                    )}
                  </div>
                </AdvancedMarker>
              );
            })}

          {/* Selected Stop InfoWindow */}
          {selectedStop && (
            <InfoWindow
              position={{ lat: selectedStop.lat, lng: selectedStop.lon }}
              onCloseClick={() => setSelectedStop(null)}
            >
              <div className="p-2 min-w-[200px] text-slate-900">
                <div className="flex items-center gap-1 text-[10px] font-bold text-sky-600 uppercase tracking-wide">
                  <MapPin className="w-3 h-3" />
                  <span>Bus Stop #{selectedStop.code || selectedStop.id}</span>
                </div>
                <div className="font-bold text-xs mt-0.5 text-slate-950">
                  {selectedStop.name}
                </div>
                <div className="mt-1 text-[11px] text-slate-600 flex items-center gap-2">
                  <span>Direction: <strong>{selectedStop.direction}</strong></span>
                  {selectedStop.wheelchairBoarding === 'ACCESSIBLE' && (
                    <span className="text-emerald-600 text-[10px] font-semibold">♿ Accessible</span>
                  )}
                </div>
              </div>
            </InfoWindow>
          )}

          {/* Interactive MTA Depot Facility Pins */}
          {MTA_DEPOTS.map((depot) => {
            const isSelected = selectedDepot?.id === depot.id;
            const activeAd = sponsoredCampaigns.find(
              (c) => c.status === 'active' && c.targetDepotId === depot.id
            );
            return (
              <AdvancedMarker
                key={`depot-${depot.id}`}
                position={depot.location}
                onClick={() => onSelectDepot?.(isSelected ? 'ALL' : depot.id)}
                zIndex={isSelected ? 45 : activeAd ? 40 : 30}
              >
                <div
                  className={`flex flex-col items-center cursor-pointer transition-all ${
                    isSelected ? 'scale-110' : 'hover:scale-105'
                  }`}
                >
                  {/* Glowing Sponsor Badge if Active Campaign */}
                  {activeAd && (
                    <div className="mb-1 px-2 py-0.5 rounded bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-extrabold text-[9px] shadow-lg flex items-center gap-1 border border-amber-200">
                      <span>★</span>
                      <span className="truncate max-w-[110px]">{activeAd.sponsorName}</span>
                    </div>
                  )}

                  <div
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold border shadow-lg ${
                      isSelected
                        ? 'bg-amber-400 text-slate-950 border-white ring-2 ring-amber-400/50'
                        : activeAd
                        ? 'bg-slate-950/95 text-amber-300 border-amber-400 ring-2 ring-amber-400/40 shadow-amber-500/20'
                        : 'bg-slate-950/95 text-amber-300 border-amber-500/70 hover:border-amber-300'
                    }`}
                  >
                    <span className="font-mono text-[9px] px-1 py-0.2 rounded bg-black/40 text-amber-200">
                      {depot.code}
                    </span>
                    <span>{depot.name}</span>
                    <span className="font-mono text-[9px] text-amber-400">
                      ⚡{depot.electricChargingBays}
                    </span>
                  </div>

                  {/* Direct clickable route chips when depot is selected or Grand Ave Depot */}
                  {(isSelected || depot.id === 'GA') && depot.assignedRouteIds.length > 0 && (
                    <div
                      className="flex flex-wrap max-w-56 items-center justify-center gap-1 mt-1 bg-slate-950/95 p-1 rounded-md border border-slate-700/80 shadow-md"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {depot.assignedRouteIds.map((rId) => {
                        const cleanName = rId.replace('MTA NYCT_', '');
                        const isRouteSelected = selectedRouteId === rId;
                        return (
                          <button
                            key={rId}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectDepot?.(depot.id);
                              onSelectRoute?.(isRouteSelected ? 'ALL' : rId);
                            }}
                            title={`View Route ${cleanName} from ${depot.name}`}
                            className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold transition-transform cursor-pointer ${
                              isRouteSelected
                                ? 'bg-sky-400 text-slate-950 scale-105 shadow-xs'
                                : 'bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white'
                            }`}
                          >
                            {cleanName}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </AdvancedMarker>
            );
          })}

          {/* Real-Time Active 3D MTA Bus Vehicles */}
          {Array.from(
            new globalThis.Map(
              directionFilteredActivities.map((a) => [a.MonitoredVehicleJourney.VehicleRef, a])
            ).values()
          ).map((act) => {
            const mvj = act.MonitoredVehicleJourney;
            const vRef = String(mvj.VehicleRef || '');
            const shortNum = vRef.replace('MTA NYCT_', '');
            const isSelected = selectedVehicleRef === vRef;
            const isHovered = hoveredVehicleRef === vRef;
            const bearing = typeof mvj.Bearing === 'number' && Number.isFinite(mvj.Bearing) ? mvj.Bearing : 0;
            const dirRef = String(mvj.DirectionRef) === '0' ? '0' : '1';
            const destNameStr = Array.isArray(mvj.DestinationName)
              ? mvj.DestinationName[0] || ''
              : String(mvj.DestinationName || '');
            const pubLineNameStr = Array.isArray(mvj.PublishedLineName)
              ? mvj.PublishedLineName[0] || ''
              : String(mvj.PublishedLineName || '');
            const shortDest =
              destNameStr.split('/')[0]?.split('(')[0]?.trim() || 'In Service';

            const lineDef = ROUTE_CATALOG.find(
              (r) => r.route.id === mvj.LineRef || r.route.shortName === pubLineNameStr
            );
            const routeColor = lineDef?.route.color ? `#${lineDef.route.color}` : '#06B6D4';

            const occupancy = parseVehicleOccupancy(mvj);
            const isArticulated = detectArticulatedCoach(mvj);
            const relativeCompassDeg = ((bearing - mapViewport.heading) % 360 + 360) % 360;
            const busSpriteUrl = getMta3DBusSpriteDataUrl({
              relativeCompassDeg,
              isArticulated,
              isSelected,
            });

            const zoomScale = Math.max(0.76, Math.min(1.38, 0.76 + (mapViewport.zoom - 11) * 0.11));
            const basePx = isArticulated ? 62 : 52;
            const spritePx = Math.round(basePx * zoomScale * (isSelected ? 1.15 : 1));

            return (
              <AdvancedMarker
                key={`bus-${mvj.LineRef}-${vRef}`}
                position={{
                  lat: mvj.VehicleLocation.Latitude,
                  lng: mvj.VehicleLocation.Longitude,
                }}
                onClick={() => onSelectVehicle(isSelected ? null : vRef)}
                zIndex={isSelected ? 65 : isHovered ? 55 : 35}
              >
                <div
                  className="relative flex flex-col items-center cursor-pointer select-none translate-y-1/2 group"
                  onMouseEnter={() => setHoveredVehicleRef(vRef)}
                  onMouseLeave={() => setHoveredVehicleRef(null)}
                  title={`MTA ${isArticulated ? '60ft Articulated' : '40ft'} Bus #${shortNum} (${pubLineNameStr}) → ${destNameStr} · Load: ${occupancy.label}`}
                >
                  {/* Hover / Selected Detailed Telemetry Card */}
                  {(isSelected || isHovered) && (
                    <div
                      className="absolute bottom-full mb-7 w-56 p-2 rounded-md bg-slate-950/95 border border-slate-700/90 text-left shadow-xl backdrop-blur-md pointer-events-none z-50"
                      style={{ left: '50%', transform: 'translateX(-50%)' }}
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-white">
                        <span className="truncate">
                          {pubLineNameStr} · #{shortNum}
                        </span>
                        <span className="px-1 py-0.2 rounded bg-slate-800 border border-slate-700 font-mono text-[9px] text-amber-300 shrink-0">
                          {isArticulated ? '60ft ARTIC' : '40ft STD'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-300 truncate">
                        Dir {dirRef} · {shortDest}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-400">
                        <span className="flex items-center gap-1">
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: occupancy.colorHex }}
                          />
                          <span style={{ color: occupancy.colorHex }}>
                            {occupancy.occupancyPercent !== undefined
                              ? `${occupancy.occupancyPercent}% ${occupancy.shortCode}`
                              : occupancy.shortCode}
                          </span>
                        </span>
                        <span>HDG {Math.round(bearing)}°</span>
                      </div>
                    </div>
                  )}

                  {/* Compact Floating Route Label Directly Above the 3D MTA Bus */}
                  <div
                    className={`absolute bottom-full mb-0.5 flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold leading-none whitespace-nowrap shadow-md transition-transform ${
                      isSelected
                        ? 'bg-sky-500 text-slate-950 border-white scale-105 shadow-sky-500/40'
                        : 'bg-slate-950/92 text-white border-slate-700/90 group-hover:border-sky-400'
                    }`}
                    style={{
                      borderLeftColor: routeColor,
                      borderLeftWidth: '3px',
                    }}
                  >
                    <span>{pubLineNameStr}</span>
                    {isArticulated && (
                      <span
                        className={`text-[8px] font-extrabold px-0.5 rounded ${
                          isSelected
                            ? 'bg-slate-950/20 text-slate-950'
                            : 'bg-amber-400/15 text-amber-300'
                        }`}
                      >
                        60&apos;
                      </span>
                    )}
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: occupancy.colorHex }}
                    />
                  </div>

                  {/* 3D MTA Bus Driving in Real-Time Street Direction */}
                  <div
                    className={`relative flex items-center justify-center transition-transform duration-150 ${
                      isSelected ? 'scale-105' : 'group-hover:scale-110'
                    }`}
                    style={{ width: spritePx, height: spritePx }}
                  >
                    <img
                      src={busSpriteUrl}
                      alt={`3D MTA ${isArticulated ? '60ft articulated' : '40ft'} bus on route ${pubLineNameStr}`}
                      width={spritePx}
                      height={spritePx}
                      draggable={false}
                      className="w-full h-full object-contain pointer-events-none drop-shadow-[0_3px_5px_rgba(2,6,23,0.75)]"
                    />
                  </div>
                </div>
              </AdvancedMarker>
            );
          })}
          {/* High-Precision Origin (Start) and Terminus (End) Badges for Selected Route */}
          {activeRouteDef && activeRouteDef.shapePoints.length >= 2 && (
            <>
              <AdvancedMarker
                key={`origin-${activeRouteDef.route.id}`}
                position={activeRouteDef.shapePoints[0]}
                zIndex={75}
              >
                <div className="flex flex-col items-center px-2.5 py-1 rounded-lg bg-emerald-950/95 text-emerald-200 font-bold text-[10px] shadow-xl border border-emerald-400 ring-1 ring-emerald-400/60 cursor-default select-none">
                  <div className="flex items-center gap-1 text-[9px] font-mono font-extrabold uppercase tracking-wider">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>{activeRouteDef.route.shortName} ORIGIN TERMINAL</span>
                  </div>
                  <div className="text-[10px] font-bold text-white whitespace-nowrap mt-0.5">
                    {activeRouteDef.stops[0]?.name || 'Origin'}
                  </div>
                </div>
              </AdvancedMarker>

              <AdvancedMarker
                key={`term-${activeRouteDef.route.id}`}
                position={activeRouteDef.shapePoints[activeRouteDef.shapePoints.length - 1]}
                zIndex={75}
              >
                <div className="flex flex-col items-center px-2.5 py-1 rounded-lg bg-rose-950/95 text-rose-200 font-bold text-[10px] shadow-xl border border-rose-400 ring-1 ring-rose-400/60 cursor-default select-none">
                  <div className="flex items-center gap-1 text-[9px] font-mono font-extrabold uppercase tracking-wider">
                    <span className="w-2 h-2 rounded-full bg-rose-400" />
                    <span>{activeRouteDef.route.shortName} DESTINATION TERMINAL</span>
                  </div>
                  <div className="text-[10px] font-bold text-white whitespace-nowrap mt-0.5">
                    {activeRouteDef.stops[activeRouteDef.stops.length - 1]?.name || 'Terminus'}
                  </div>
                </div>
              </AdvancedMarker>
            </>
          )}
          {/* Real-time GPS User Location Marker with Pulsing Radar Rings */}
          {userLocation && (
            <AdvancedMarker
              key="user-gps-location-marker"
              position={{ lat: userLocation.lat, lng: userLocation.lng }}
              zIndex={95}
            >
              <div className="relative flex flex-col items-center select-none pointer-events-auto">
                <span className="absolute -inset-3 rounded-full bg-sky-400/30 animate-ping pointer-events-none" />
                <span className="absolute -inset-6 rounded-full bg-sky-500/15 animate-pulse pointer-events-none" />

                <div className="relative flex items-center justify-center w-7 h-7 rounded-full bg-sky-500 border-2 border-white shadow-2xl text-slate-950 font-bold">
                  <div className="w-2.5 h-2.5 rounded-full bg-white" />
                </div>

                <div className="mt-1 px-2.5 py-0.5 rounded-full bg-slate-950/95 border border-sky-400 text-sky-300 text-[10px] font-mono font-bold shadow-xl whitespace-nowrap flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
                  <span>{userLocation.name || 'Your Location'}</span>
                </div>
              </div>
            </AdvancedMarker>
          )}
        </Map>
      </APIProvider>

      {/* Floating Top Route Explorer Quickbar (Positioned on second row left to avoid colliding with top-row GPS/Layers and SIRI Poll controls) */}
      <div className="hidden sm:flex absolute top-14 sm:top-15 left-3 sm:left-4 z-30 items-center gap-2 pointer-events-auto max-w-[calc(100%-15rem)]">
        <div className="px-3 py-1.5 sm:px-3.5 sm:py-1.5 rounded-xl bg-slate-950/90 backdrop-blur-md border border-slate-700/80 shadow-2xl flex items-center gap-1.5 max-w-full overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mr-1 shrink-0">
            <Bus className="w-4 h-4 text-sky-400" />
            <span className="hidden md:inline">Select Route:</span>
          </div>

          <button
            type="button"
            onClick={() => onSelectRoute?.('ALL')}
            className={`px-2.5 py-1 text-xs rounded-lg font-bold font-mono transition-colors shrink-0 cursor-pointer ${
              selectedRouteId === 'ALL'
                ? 'bg-sky-500 text-slate-950 shadow-sm'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800'
            }`}
          >
            All NYC Routes
          </button>

          {/* Key showcase routes or active depot routes */}
          {(selectedDepot
            ? selectedDepot.assignedRouteIds
            : ['MTA NYCT_B24', 'MTA NYCT_Q29', 'MTA NYCT_Q59', 'MTA NYCT_B62', 'MTA NYCT_B38', 'MTA NYCT_Q44+', 'MTA NYCT_M15+', 'MTA NYCT_B44+']
          ).map((rId) => {
            const rDef = ROUTE_CATALOG.find((r) => r.route.id === rId);
            if (!rDef) return null;
            const isSelected = selectedRouteId === rId;
            return (
              <button
                key={rId}
                type="button"
                onClick={() => onSelectRoute?.(isSelected ? 'ALL' : rId)}
                className={`px-2.5 py-1 text-xs rounded-lg font-bold font-mono transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-sky-400 text-slate-950 shadow-md ring-2 ring-sky-300/50 scale-105'
                    : 'bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white border border-slate-800'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: `#${rDef.route.color}` }}
                />
                <span>{rDef.route.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Floating Top-Right Map Style & Theme Selector (Positioned below SIRI poll bar) */}
      <div className="hidden sm:flex absolute top-14 sm:top-15 right-2 sm:right-4 z-30 items-center gap-2 pointer-events-auto">
        <div className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl bg-slate-950/85 backdrop-blur-md border border-slate-800 shadow-xl flex items-center gap-2 text-xs">
          {/* Map Style Dropdown */}
          <select
            value={mapTypeId}
            onChange={(e) => setMapTypeId(e.target.value as any)}
            className="bg-slate-900 border border-slate-800 text-slate-200 text-xs rounded-lg px-2 py-1 outline-none focus:border-sky-500 cursor-pointer"
          >
            <option value="roadmap">Roadmap View</option>
            <option value="satellite">Satellite View</option>
            <option value="hybrid">Hybrid Imagery</option>
          </select>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={() => setMapColorScheme((t) => (t === 'DARK' ? 'LIGHT' : 'DARK'))}
            className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-sky-500 transition-colors cursor-pointer"
            title="Toggle Map Color Scheme"
          >
            {mapColorScheme === 'DARK' ? '🌙 Dark' : '☀️ Light'}
          </button>
        </div>
      </div>

      {/* Floating Active Route Information Banner (Centered above Camera Presets to prevent overlap with RouteColorLegendPanel) */}
      {activeRouteDef && (
        <div className="absolute bottom-20 lg:bottom-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto max-w-md w-[calc(100vw-2rem)] sm:w-[420px]">
          <div className="p-3.5 rounded-xl bg-slate-950/92 backdrop-blur-md border border-slate-800 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div
                  className="px-2 py-0.5 rounded text-xs font-mono font-bold text-white shadow-xs"
                  style={{ backgroundColor: `#${activeRouteDef.route.color}` }}
                >
                  {activeRouteDef.route.shortName}
                </div>
                <span className="text-xs font-semibold text-slate-200">
                  {activeRouteDef.route.serviceTier} Bus Service
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSelectRoute?.('ALL')}
                className="text-[11px] text-slate-400 hover:text-sky-400 font-medium cursor-pointer"
              >
                Reset Route
              </button>
            </div>

            <div className="text-xs text-slate-100 mt-1.5 leading-snug font-semibold">
              {activeRouteDef.route.longName}
            </div>
            {activeRouteDef.route.description && (
              <div className="text-[11px] text-slate-400 mt-0.5 leading-snug line-clamp-2">
                {activeRouteDef.route.description}
              </div>
            )}

            {/* Route Directions & Buses Count For Each Way */}
            {activeRouteDirectionBreakdown && (
              <div className="mt-2.5 p-2 rounded-lg bg-slate-900/90 border border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-slate-300 font-bold uppercase tracking-wider flex items-center gap-1">
                    <Navigation className="w-3 h-3 text-sky-400" />
                    <span>Route Direction &amp; Buses Each Way</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setDirectionFilter('ALL')}
                    className={`px-1.5 py-0.5 rounded font-semibold transition-colors cursor-pointer ${
                      directionFilter === 'ALL'
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    Both Ways ({activeRouteDirectionBreakdown.totalBuses} buses)
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {/* Way 1 (Direction 0: Origin -> Terminus) */}
                  <button
                    type="button"
                    onClick={() =>
                      setDirectionFilter((d) => (d === '0' ? 'ALL' : '0'))
                    }
                    className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                      directionFilter === '0'
                        ? 'bg-emerald-950/80 border-emerald-400 ring-1 ring-emerald-400/50'
                        : 'bg-slate-950/80 border-slate-800 hover:border-emerald-500/50'
                    }`}
                    title={`Click to filter buses going to ${activeRouteDirectionBreakdown.way0.destinationStopName}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono font-bold text-emerald-400">
                        ➔ WAY 1 (DIR 0)
                      </span>
                      <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-extrabold">
                        {activeRouteDirectionBreakdown.way0.count}{' '}
                        {activeRouteDirectionBreakdown.way0.count === 1 ? 'bus' : 'buses'}
                      </span>
                    </div>
                    <div className="text-[10px] font-semibold text-slate-100 truncate mt-0.5">
                      To: {activeRouteDirectionBreakdown.way0.shortDestination}
                    </div>
                    <div className="text-[9px] text-slate-400 font-mono truncate mt-0.5">
                      {activeRouteDirectionBreakdown.way0.coachNumbers.length > 0
                        ? `Coaches: #${activeRouteDirectionBreakdown.way0.coachNumbers.join(', #')}`
                        : 'No active coaches'}
                    </div>
                  </button>

                  {/* Way 2 (Direction 1: Terminus -> Origin) */}
                  <button
                    type="button"
                    onClick={() =>
                      setDirectionFilter((d) => (d === '1' ? 'ALL' : '1'))
                    }
                    className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                      directionFilter === '1'
                        ? 'bg-sky-950/80 border-sky-400 ring-1 ring-sky-400/50'
                        : 'bg-slate-950/80 border-slate-800 hover:border-sky-500/50'
                    }`}
                    title={`Click to filter buses going to ${activeRouteDirectionBreakdown.way1.destinationStopName}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono font-bold text-sky-400">
                        ⬅ WAY 2 (DIR 1)
                      </span>
                      <span className="px-1.5 py-0.2 rounded bg-sky-500/20 border border-sky-500/40 text-sky-300 font-mono text-[10px] font-extrabold">
                        {activeRouteDirectionBreakdown.way1.count}{' '}
                        {activeRouteDirectionBreakdown.way1.count === 1 ? 'bus' : 'buses'}
                      </span>
                    </div>
                    <div className="text-[10px] font-semibold text-slate-100 truncate mt-0.5">
                      To: {activeRouteDirectionBreakdown.way1.shortDestination}
                    </div>
                    <div className="text-[9px] text-slate-400 font-mono truncate mt-0.5">
                      {activeRouteDirectionBreakdown.way1.coachNumbers.length > 0
                        ? `Coaches: #${activeRouteDirectionBreakdown.way1.coachNumbers.join(', #')}`
                        : 'No active coaches'}
                    </div>
                  </button>
                </div>
              </div>
            )}

            {activeRouteDef.shapePoints.length >= 2 && (
              <div className="mt-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setRouteFocusRequest((prev) => ({ mode: 'ORIGIN', seq: (prev?.seq || 0) + 1 }))
                  }
                  className="flex-1 px-2 py-1 rounded bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-500/50 text-emerald-300 text-[10px] font-semibold transition-colors cursor-pointer truncate"
                  title="Zoom to Origin Terminal"
                >
                  ● Origin: {activeRouteDef.stops[0]?.name.split('(')[0]?.trim() || 'Start'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRouteFocusRequest((prev) => ({ mode: 'FULL', seq: (prev?.seq || 0) + 1 }))
                  }
                  className="px-2 py-1 rounded bg-sky-950/80 hover:bg-sky-900 border border-sky-500/50 text-sky-300 text-[10px] font-semibold transition-colors cursor-pointer shrink-0"
                  title="Frame Full Route"
                >
                  Full Route
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRouteFocusRequest((prev) => ({
                      mode: 'TERMINUS',
                      seq: (prev?.seq || 0) + 1,
                    }))
                  }
                  className="flex-1 px-2 py-1 rounded bg-rose-950/70 hover:bg-rose-900/80 border border-rose-500/50 text-rose-300 text-[10px] font-semibold transition-colors cursor-pointer truncate"
                  title="Zoom to Destination Terminal"
                >
                  ● Terminus:{' '}
                  {activeRouteDef.stops[activeRouteDef.stops.length - 1]?.name
                    .split('/')[0]
                    ?.trim() || 'End'}
                </button>
              </div>
            )}

            <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span>Depot: <strong className="text-amber-300">{activeRouteDef.route.depotId}</strong></span>
              <span>Stops: <strong className="text-sky-300">{activeRouteDef.stops.length}</strong></span>
              <span>Precision: <strong className="text-emerald-400 font-semibold">{activeRouteDef.shapePoints.length} street pts</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* Floating Depot Network Route Switcher HUD (When a Depot such as Grand Avenue Depot is selected) */}
      {!activeRouteDef && !hoveredRouteDef && selectedDepot && (
        <div className="hidden sm:block absolute bottom-20 lg:bottom-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto max-w-lg w-[calc(100vw-2rem)] sm:w-auto">
          <div className="p-3 rounded-xl bg-slate-950/92 backdrop-blur-md border border-amber-500/50 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-mono text-[11px] font-extrabold">
                  {selectedDepot.code}
                </span>
                <span className="text-xs font-bold text-white">
                  {selectedDepot.name} · Route Network
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSelectDepot?.('ALL')}
                className="text-[11px] text-slate-400 hover:text-amber-300 font-medium cursor-pointer"
              >
                All Depots
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {ROUTE_CATALOG.filter((r) => r.route.depotId === selectedDepot.id).map((def) => {
                const bd = getRouteDirectionBreakdown(def.route.id, activities);
                return (
                  <button
                    key={def.route.id}
                    type="button"
                    onClick={() => onSelectRoute?.(def.route.id)}
                    onMouseEnter={() => onHoverRoute?.(def.route.id)}
                    onMouseLeave={() => onHoverRoute?.(null)}
                    title={`${def.route.shortName}: ${bd.totalBuses} buses (${bd.way0.count} ➔ ${bd.way0.shortDestination} | ${bd.way1.count} ⬅ ${bd.way1.shortDestination})`}
                    className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 hover:border-sky-400 text-[11px] font-mono font-bold text-slate-100 transition-all cursor-pointer shadow-xs"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: `#${def.route.color}` }}
                    />
                    <span>{def.route.shortName}</span>
                    <span className="text-[9px] text-slate-400 font-normal">
                      ({bd.way0.count}➔/{bd.way1.count}⬅)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Floating Hovered Route Preview HUD when exploring route lines */}
      {!activeRouteDef && hoveredRouteDef && (
        <div className="absolute bottom-20 lg:bottom-20 left-1/2 -translate-x-1/2 z-30 pointer-events-none max-w-sm w-[calc(100vw-2rem)] sm:w-auto">
          <div className="p-3 rounded-xl bg-slate-950/95 backdrop-blur-md border border-sky-500/60 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="px-2 py-0.5 rounded text-xs font-mono font-bold text-white shadow-xs shrink-0"
                  style={{ backgroundColor: `#${hoveredRouteDef.route.color}` }}
                >
                  {hoveredRouteDef.route.shortName}
                </div>
                <span className="text-xs font-semibold text-slate-100 truncate">
                  {hoveredRouteDef.route.longName}
                </span>
              </div>
              {hoveredRouteDirectionBreakdown && (
                <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono text-[10px] font-bold shrink-0">
                  {hoveredRouteDirectionBreakdown.totalBuses} buses
                </span>
              )}
            </div>
            {hoveredRouteDirectionBreakdown && (
              <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                <div className="px-2 py-1 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 truncate">
                  ➔ {hoveredRouteDirectionBreakdown.way0.shortDestination}:{' '}
                  <strong>{hoveredRouteDirectionBreakdown.way0.count}</strong>
                </div>
                <div className="px-2 py-1 rounded bg-sky-950/60 border border-sky-500/40 text-sky-300 truncate">
                  ⬅ {hoveredRouteDirectionBreakdown.way1.shortDestination}:{' '}
                  <strong>{hoveredRouteDirectionBreakdown.way1.count}</strong>
                </div>
              </div>
            )}
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span>Depot: <strong className="text-amber-300">{hoveredRouteDef.route.depotId}</strong></span>
              <span className="text-emerald-400">{hoveredRouteDef.shapePoints.length} vertices</span>
              <span className="text-sky-400 font-semibold">Click line to focus</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
