import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Compass,
  Layers,
  MapPin,
  Navigation,
  Eye,
  Check,
  Building2,
  Sparkles,
  RotateCcw,
  Maximize2,
  ChevronRight,
  Shield,
  Users,
} from 'lucide-react';
import {
  LatLngPoint,
  MtaDepot,
  ObaStop,
  SiriMonitoredJourneyTraceResponse,
  SiriVehicleActivity,
  VehicleOccupancyInfo,
  VehicleOccupancyLevel,
} from '../../types/transit';
import { AdWordsCampaign } from '../../types/admin';
import {
  parseVehicleOccupancy,
  calculateFleetOccupancySummary,
  OCCUPANCY_COLOR_MAP,
  OccupancyFleetSummary,
} from '../../services/siriPayloadParser';
import {
  createFuturisticGranulatedPointMaterial,
  createGlassBuildingShaderMaterial,
  latLngToSceneMeters,
} from '../../lib/webglBuildingOverlay';
import {
  NYC_3D_BUILDINGS,
  NYC_CENTER,
  ROUTE_CATALOG,
  MTA_DEPOTS,
} from '../../data/nycMtaCache';
import {
  NYC_BOROUGH_LANDMASSES,
  NYC_BRIDGES_3D,
  NYC_MAJOR_ARTERIALS,
  NYC_NEIGHBORHOOD_MARKERS,
  BOROUGH_CAMERA_PRESETS,
  BoroughCameraPreset,
  NycNeighborhoodMarker,
  isPointOnLand,
  isBuildingFootprintOnLand,
} from '../../data/nycLandmassCache';
import { UserGpsLocation } from '../../services/gpsLocationService';
import {
  createMta3DBusModel,
  compassDegToThreeYaw,
  lerpAngleRad,
  detectArticulatedCoach,
  sceneDeltaToCompassDeg,
  Mta3DBusHandle,
} from '../../lib/mtaBus3DFactory';
import { draw2DExtrudedMtaBus } from '../../lib/mtaBus3DSpriteRenderer';

export type CameraPresetMode = 'STREET_3D' | 'ISOMETRIC_3D' | 'TACTICAL_TOP' | 'FOLLOW_BUS';

interface NYC3DCityscapeCanvasProps {
  activities: SiriVehicleActivity[];
  selectedDepot: MtaDepot | null;
  selectedRouteId: string;
  selectedVehicleRef: string | null;
  journeyTrace: SiriMonitoredJourneyTraceResponse | null;
  routeStops: ObaStop[];
  buildingOpacity: number;
  showBuildings: boolean;
  showRouteShapes: boolean;
  showStops: boolean;
  cameraPreset: CameraPresetMode;
  hoveredRouteId?: string | null;
  sponsoredCampaigns?: AdWordsCampaign[];
  userLocation?: UserGpsLocation | null;
  gpsCenterTrigger?: number;
  routeShapeFilter?: string;
  onSelectVehicle: (vehicleRef: string | null) => void;
  onSelectRoute: (routeId: string) => void;
  onSelectDepot?: (depotId: string) => void;
  onHoverRoute?: (routeId: string | null) => void;
  cameraResetTrigger: number;
}

interface ProjectedBusOverlay {
  vehicleRef: string;
  shortNumber: string;
  lineName: string;
  screenX: number;
  screenY: number;
  colorHex: string;
  bearing: number;
  adherenceStatus: string;
  speedMph: number;
  nextStopName: string;
  presentableDistance: string;
  isSelected: boolean;
  isArticulated: boolean;
  visible: boolean;
  occupancy: VehicleOccupancyInfo;
}

interface ProjectedLandmarkOverlay {
  id: string;
  name: string;
  screenX: number;
  screenY: number;
  heightMeters: number;
  visible: boolean;
  depotId?: string;
  borough?: string;
  assignedRouteIds?: string[];
  electricBays?: number;
}

interface ProjectedNeighborhoodOverlay {
  id: string;
  name: string;
  borough: string;
  subtitle: string;
  screenX: number;
  screenY: number;
  visible: boolean;
  priority: 1 | 2;
  location: LatLngPoint;
}

interface ProjectedRouteStopOverlay {
  id: string;
  name: string;
  code: string;
  role: 'ORIGIN' | 'TERMINUS' | 'TRANSFER' | 'STOP';
  screenX: number;
  screenY: number;
  visible: boolean;
  lat: number;
  lon: number;
  routeColorHex: string;
}

const SCENE_SCALE = 0.1;

export const NYC3DCityscapeCanvas: React.FC<NYC3DCityscapeCanvasProps> = ({
  activities,
  selectedDepot,
  selectedRouteId,
  selectedVehicleRef,
  journeyTrace,
  buildingOpacity,
  showBuildings,
  showRouteShapes,
  showStops,
  cameraPreset,
  hoveredRouteId,
  sponsoredCampaigns = [],
  userLocation,
  gpsCenterTrigger,
  routeShapeFilter,
  onSelectVehicle,
  onSelectRoute,
  onSelectDepot,
  onHoverRoute,
  cameraResetTrigger,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const webglCanvasRef = useRef<HTMLCanvasElement>(null);
  const fallback2DCanvasRef = useRef<HTMLCanvasElement>(null);

  const [useSoftware3DEngine, setUseSoftware3DEngine] = useState(false);
  const [hoveredVehicleRef, setHoveredVehicleRef] = useState<string | null>(null);
  const [projectedBuses, setProjectedBuses] = useState<ProjectedBusOverlay[]>([]);
  const [projectedLandmarks, setProjectedLandmarks] = useState<ProjectedLandmarkOverlay[]>([]);
  const [projectedNeighborhoods, setProjectedNeighborhoods] = useState<ProjectedNeighborhoodOverlay[]>([]);
  const [projectedRouteStops, setProjectedRouteStops] = useState<ProjectedRouteStopOverlay[]>([]);
  const [projectedGps, setProjectedGps] = useState<{
    screenX: number;
    screenY: number;
    visible: boolean;
    name?: string;
  } | null>(null);

  // Toggles for 3D map features
  const [showLandmasses, setShowLandmasses] = useState(true);
  const [showBridgesAndHighways, setShowBridgesAndHighways] = useState(true);
  const [showNeighborhoodBadges, setShowNeighborhoodBadges] = useState(true);
  const [showPointCloud, setShowPointCloud] = useState(true);
  const [activeBoroughPreset, setActiveBoroughPreset] = useState<string | null>(null);

  // Real-time Vehicle Load / Occupancy filter and summary
  const [occupancyFilter, setOccupancyFilter] = useState<VehicleOccupancyLevel | 'ALL'>('ALL');
  const fleetOccupancySummary = useMemo(
    () => calculateFleetOccupancySummary(activities),
    [activities]
  );

  const activeRouteDef = useMemo(() => {
    return (
      ROUTE_CATALOG.find(
        (r) => r.route.id === selectedRouteId || r.route.shortName === selectedRouteId
      ) || null
    );
  }, [selectedRouteId]);

  const hoveredRouteDef = useMemo(() => {
    if (!hoveredRouteId) return null;
    return (
      ROUTE_CATALOG.find(
        (r) => r.route.id === hoveredRouteId || r.route.shortName === hoveredRouteId
      ) || null
    );
  }, [hoveredRouteId]);

  const mouseDownPosRef = useRef({ x: 0, y: 0 });
  const raycastRouteRef = useRef<((clientX: number, clientY: number) => string | null) | null>(null);
  const raycastBusRef = useRef<((clientX: number, clientY: number) => string | null) | null>(null);

  const cameraStateRef = useRef({
    targetX: 0,
    targetZ: 0,
    desiredTargetX: 0,
    desiredTargetZ: 0,
    yaw: -0.42,
    desiredYaw: -0.42,
    pitch: 0.68,
    desiredPitch: 0.68,
    distance: 520,
    desiredDistance: 520,
    isDragging: false,
    dragButton: 0,
    lastMouseX: 0,
    lastMouseY: 0,
  });

  const propsRef = useRef({
    activities,
    selectedDepot,
    selectedRouteId,
    selectedVehicleRef,
    journeyTrace,
    buildingOpacity,
    showBuildings,
    showRouteShapes,
    showStops,
    cameraPreset,
    hoveredRouteId,
    showLandmasses,
    showBridgesAndHighways,
    showPointCloud,
    occupancyFilter,
    userLocation,
    routeShapeFilter,
  });

  useEffect(() => {
    propsRef.current = {
      activities,
      selectedDepot,
      selectedRouteId,
      selectedVehicleRef,
      journeyTrace,
      buildingOpacity,
      showBuildings,
      showRouteShapes,
      showStops,
      cameraPreset,
      hoveredRouteId,
      showLandmasses,
      showBridgesAndHighways,
      showPointCloud,
      occupancyFilter,
      userLocation,
      routeShapeFilter,
    };
  }, [
    activities,
    selectedDepot,
    selectedRouteId,
    selectedVehicleRef,
    journeyTrace,
    buildingOpacity,
    showBuildings,
    showRouteShapes,
    showStops,
    cameraPreset,
    hoveredRouteId,
    showLandmasses,
    showBridgesAndHighways,
    showPointCloud,
    occupancyFilter,
    userLocation,
    routeShapeFilter,
  ]);

  const prevCameraFocusStateRef = useRef<{
    routeId: string | null;
    depotId: string | null;
    vehicleRef: string | null;
    preset: CameraPresetMode | null;
    resetTrigger: number;
  }>({
    routeId: null,
    depotId: null,
    vehicleRef: null,
    preset: null,
    resetTrigger: cameraResetTrigger,
  });

  // Handle preset switching and props changes without resetting user's panned/zoomed view on unrelated updates
  useEffect(() => {
    const cam = cameraStateRef.current;
    const prev = prevCameraFocusStateRef.current;
    const currentDepotId = selectedDepot?.id || null;

    const routeChanged = selectedRouteId !== prev.routeId;
    const depotChanged = currentDepotId !== prev.depotId;
    const vehicleChanged = selectedVehicleRef !== prev.vehicleRef;
    const presetChanged = cameraPreset !== prev.preset;
    const resetChanged = cameraResetTrigger !== prev.resetTrigger;

    prevCameraFocusStateRef.current = {
      routeId: selectedRouteId,
      depotId: currentDepotId,
      vehicleRef: selectedVehicleRef,
      preset: cameraPreset,
      resetTrigger: cameraResetTrigger,
    };

    if (presetChanged || resetChanged) {
      if (cameraPreset === 'STREET_3D') {
        cam.desiredPitch = 0.54;
        if (resetChanged) cam.desiredDistance = Math.min(cam.desiredDistance, 390);
      } else if (cameraPreset === 'ISOMETRIC_3D') {
        cam.desiredPitch = 0.76;
      } else if (cameraPreset === 'TACTICAL_TOP') {
        cam.desiredPitch = 1.48;
      } else if (cameraPreset === 'FOLLOW_BUS') {
        cam.desiredPitch = 0.50;
        cam.desiredDistance = 210;
      }
    }

    if (selectedVehicleRef && (vehicleChanged || resetChanged || cameraPreset === 'FOLLOW_BUS')) {
      const bus = activities.find(
        (a) => a.MonitoredVehicleJourney.VehicleRef === selectedVehicleRef
      );
      if (bus) {
        const loc = bus.MonitoredVehicleJourney.VehicleLocation;
        const pos = latLngToSceneMeters(
          { lat: loc.Latitude, lng: loc.Longitude },
          NYC_CENTER,
          SCENE_SCALE
        );
        cam.desiredTargetX = pos.x;
        cam.desiredTargetZ = pos.z;
        if (cameraPreset !== 'TACTICAL_TOP') {
          cam.desiredDistance = 230;
        }
        return;
      }
    }

    if (selectedRouteId && selectedRouteId !== 'ALL' && (routeChanged || resetChanged)) {
      const rDef = ROUTE_CATALOG.find(
        (r) => r.route.id === selectedRouteId || r.route.shortName === selectedRouteId
      );
      if (rDef && rDef.shapePoints.length > 0) {
        let minX = Infinity;
        let maxX = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        for (const pt of rDef.shapePoints) {
          const p = latLngToSceneMeters(pt, NYC_CENTER, SCENE_SCALE);
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.z < minZ) minZ = p.z;
          if (p.z > maxZ) maxZ = p.z;
        }
        cam.desiredTargetX = (minX + maxX) * 0.5;
        cam.desiredTargetZ = (minZ + maxZ) * 0.5;
        const span = Math.max(maxX - minX, maxZ - minZ);
        cam.desiredDistance = Math.min(Math.max(span * 1.15, 290), 650);
        return;
      }
    }

    if (
      selectedDepot &&
      selectedRouteId === 'ALL' &&
      (depotChanged || (routeChanged && selectedRouteId === 'ALL') || resetChanged)
    ) {
      const pos = latLngToSceneMeters(selectedDepot.location, NYC_CENTER, SCENE_SCALE);
      cam.desiredTargetX = pos.x;
      cam.desiredTargetZ = pos.z;
      cam.desiredDistance = 340;
      if (cameraPreset === 'STREET_3D') {
        cam.desiredPitch = 0.52;
      }
      return;
    }

    // Default overview centering if reset was clicked or returning to ALL with no depot
    if (
      !selectedDepot &&
      selectedRouteId === 'ALL' &&
      (resetChanged || (routeChanged && !activeBoroughPreset) || (depotChanged && !activeBoroughPreset))
    ) {
      cam.desiredTargetX = 0;
      cam.desiredTargetZ = 0;
      cam.desiredDistance = 540;
    }
  }, [selectedDepot?.id, selectedRouteId, selectedVehicleRef, cameraPreset, cameraResetTrigger]);

  // Auto-focus camera on GPS user location
  useEffect(() => {
    if (!userLocation) return;
    const cam = cameraStateRef.current;
    const pos = latLngToSceneMeters(
      { lat: userLocation.lat, lng: userLocation.lng },
      NYC_CENTER,
      SCENE_SCALE
    );
    cam.desiredTargetX = pos.x;
    cam.desiredTargetZ = pos.z;
    cam.desiredDistance = 380;
    cam.desiredPitch = 50 * (Math.PI / 180);
  }, [userLocation, gpsCenterTrigger]);

  const flyToBoroughPreset = (preset: BoroughCameraPreset) => {
    setActiveBoroughPreset(preset.id);
    if (preset.id === 'preset-grand-ave') {
      onSelectDepot?.('GA');
    }
    const cam = cameraStateRef.current;
    const pos = latLngToSceneMeters(
      { lat: preset.targetLat, lng: preset.targetLng },
      NYC_CENTER,
      SCENE_SCALE
    );
    cam.desiredTargetX = pos.x;
    cam.desiredTargetZ = pos.z;
    cam.desiredDistance = preset.distance;
    cam.desiredPitch = preset.pitch;
    cam.desiredYaw = preset.yaw;
  };

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    mouseDownPosRef.current = { x: e.clientX, y: e.clientY };
    cameraStateRef.current.isDragging = true;
    cameraStateRef.current.dragButton = e.button;
    cameraStateRef.current.lastMouseX = e.clientX;
    cameraStateRef.current.lastMouseY = e.clientY;
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const cam = cameraStateRef.current;
    if (!cam.isDragging) {
      if (raycastRouteRef.current) {
        const hitRouteId = raycastRouteRef.current(e.clientX, e.clientY);
        if (hitRouteId) {
          if (containerRef.current) containerRef.current.style.cursor = 'pointer';
          onHoverRoute?.(hitRouteId);
          return;
        } else if (propsRef.current.hoveredRouteId) {
          if (containerRef.current) containerRef.current.style.cursor = 'default';
          onHoverRoute?.(null);
        }
      }
      return;
    }

    const dx = e.clientX - cam.lastMouseX;
    const dy = e.clientY - cam.lastMouseY;
    cam.lastMouseX = e.clientX;
    cam.lastMouseY = e.clientY;

    if (cam.dragButton === 2 || e.shiftKey) {
      cam.yaw -= dx * 0.0065;
      cam.desiredYaw = cam.yaw;
      cam.desiredPitch = Math.max(0.28, Math.min(1.52, cam.desiredPitch + dy * 0.0055));
      cam.pitch = cam.desiredPitch;
    } else {
      const panFactor = cam.distance * 0.0018;
      const cosY = Math.cos(cam.yaw);
      const sinY = Math.sin(cam.yaw);
      cam.desiredTargetX -= (dx * cosY + dy * sinY) * panFactor;
      cam.desiredTargetZ -= (-dx * sinY + dy * cosY) * panFactor;
      cam.targetX = cam.desiredTargetX;
      cam.targetZ = cam.desiredTargetZ;
    }
  }, [onHoverRoute]);

  const handleMouseUp = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const dx = Math.abs(e.clientX - mouseDownPosRef.current.x);
    const dy = Math.abs(e.clientY - mouseDownPosRef.current.y);
    cameraStateRef.current.isDragging = false;

    if (dx < 6 && dy < 6 && e.button === 0) {
      if (raycastBusRef.current) {
        const hitBusRef = raycastBusRef.current(e.clientX, e.clientY);
        if (hitBusRef) {
          onSelectVehicle(propsRef.current.selectedVehicleRef === hitBusRef ? null : hitBusRef);
          return;
        }
      }
      if (raycastRouteRef.current) {
        const hitRouteId = raycastRouteRef.current(e.clientX, e.clientY);
        if (hitRouteId) {
          onSelectRoute?.(propsRef.current.selectedRouteId === hitRouteId ? 'ALL' : hitRouteId);
        }
      }
    }
  }, [onSelectRoute, onSelectVehicle]);

  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    const cam = cameraStateRef.current;
    const zoomDelta = e.deltaY * 0.45;
    cam.desiredDistance = Math.max(90, Math.min(1900, cam.desiredDistance + zoomDelta));
  }, []);

  const touchStateRef = useRef<{
    isPinching: boolean;
    initialDistance: number;
    lastTouchX: number;
    lastTouchY: number;
    touchStartTime: number;
    touchStartX: number;
    touchStartY: number;
  }>({
    isPinching: false,
    initialDistance: 0,
    lastTouchX: 0,
    lastTouchY: 0,
    touchStartTime: 0,
    touchStartX: 0,
    touchStartY: 0,
  });

  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 1) {
      const t = e.touches[0];
      touchStateRef.current = {
        isPinching: false,
        initialDistance: 0,
        lastTouchX: t.clientX,
        lastTouchY: t.clientY,
        touchStartTime: performance.now(),
        touchStartX: t.clientX,
        touchStartY: t.clientY,
      };
      cameraStateRef.current.isDragging = true;
      cameraStateRef.current.dragButton = 0;
      cameraStateRef.current.lastMouseX = t.clientX;
      cameraStateRef.current.lastMouseY = t.clientY;
    } else if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      touchStateRef.current.isPinching = true;
      touchStateRef.current.initialDistance = dist;
      cameraStateRef.current.isDragging = false;
    }
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 1 && !touchStateRef.current.isPinching) {
      const t = e.touches[0];
      const cam = cameraStateRef.current;
      const dx = t.clientX - touchStateRef.current.lastTouchX;
      const dy = t.clientY - touchStateRef.current.lastTouchY;
      touchStateRef.current.lastTouchX = t.clientX;
      touchStateRef.current.lastTouchY = t.clientY;

      const panFactor = cam.distance * 0.0018;
      const cosY = Math.cos(cam.yaw);
      const sinY = Math.sin(cam.yaw);
      cam.desiredTargetX -= (dx * cosY + dy * sinY) * panFactor;
      cam.desiredTargetZ -= (-dx * sinY + dy * cosY) * panFactor;
      cam.targetX = cam.desiredTargetX;
      cam.targetZ = cam.desiredTargetZ;
    } else if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const delta = touchStateRef.current.initialDistance - dist;
      touchStateRef.current.initialDistance = dist;

      const cam = cameraStateRef.current;
      cam.desiredDistance = Math.max(90, Math.min(1900, cam.desiredDistance + delta * 1.5));
    }
  }, []);

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      cameraStateRef.current.isDragging = false;
      touchStateRef.current.isPinching = false;

      // Check for tap (click) on route
      const elapsed = performance.now() - touchStateRef.current.touchStartTime;
      if (elapsed < 350 && e.changedTouches.length === 1) {
        const t = e.changedTouches[0];
        const dx = Math.abs(t.clientX - touchStateRef.current.touchStartX);
        const dy = Math.abs(t.clientY - touchStateRef.current.touchStartY);
        if (dx < 10 && dy < 10 && raycastRouteRef.current) {
          const hitRouteId = raycastRouteRef.current(t.clientX, t.clientY);
          if (hitRouteId) {
            onSelectRoute?.(propsRef.current.selectedRouteId === hitRouteId ? 'ALL' : hitRouteId);
          }
        }
      }
    },
    [onSelectRoute]
  );

  useEffect(() => {
    const container = containerRef.current;
    const canvas = webglCanvasRef.current;
    if (!container || !canvas) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
      });
    } catch (_err1) {
      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: false,
        });
      } catch (_err2) {
        setUseSoftware3DEngine(true);
        return;
      }
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x070b12, 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070b12, 0.00042);

    // Studio PBR reflections so MTA bus metallic trim & tinted panoramic glass gleam naturally
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / Math.max(1, container.clientHeight),
      2,
      5000
    );

    const ambientLight = new THREE.AmbientLight(0x94a3b8, 0.95);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.35);
    keyLight.position.set(400, 950, 350);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rimLight.position.set(-500, 500, -400);
    scene.add(rimLight);

    // Deep water plane for East River, Hudson River, Long Island Sound & Atlantic Ocean
    const waterGeom = new THREE.PlaneGeometry(8000, 8000);
    waterGeom.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshBasicMaterial({ color: 0x050811 });
    const waterMesh = new THREE.Mesh(waterGeom, waterMat);
    waterMesh.position.y = -0.7;
    scene.add(waterMesh);

    // Secondary subtle water current grid
    const waterGrid = new THREE.GridHelper(5000, 100, 0x0f1d36, 0x070d1a);
    waterGrid.position.y = -0.65;
    scene.add(waterGrid);

    // 1. 3D LANDMASS PLATES: All 5 NYC Counties (Queens, Brooklyn, Manhattan, The Bronx, Staten Island) & Islands
    const landmassGroup = new THREE.Group();
    scene.add(landmassGroup);

    for (const lm of NYC_BOROUGH_LANDMASSES) {
      const shape = new THREE.Shape();
      const rawPts = lm.polygon.map((pt) => latLngToSceneMeters(pt, NYC_CENTER, SCENE_SCALE));
      const pts = rawPts.filter((p, idx) => {
        if (idx === 0) return true;
        const prev = rawPts[idx - 1];
        return Math.hypot(p.x - prev.x, p.z - prev.z) > 0.08;
      });
      if (pts.length < 3) continue;
      pts.forEach((p, idx) => {
        if (idx === 0) shape.moveTo(p.x, -p.z);
        else shape.lineTo(p.x, -p.z);
      });
      shape.closePath();

      // Support inner water holes (Central Park Reservoir, Flushing Meadow Lake, Jerome Park Reservoir)
      if (lm.innerWaterHoles && lm.innerWaterHoles.length > 0) {
        for (const holePts of lm.innerWaterHoles) {
          const holePath = new THREE.Path();
          const holeMeters = holePts.map((pt) => latLngToSceneMeters(pt, NYC_CENTER, SCENE_SCALE));
          if (holeMeters.length < 3) continue;
          holeMeters.forEach((hp, hIdx) => {
            if (hIdx === 0) holePath.moveTo(hp.x, -hp.z);
            else holePath.lineTo(hp.x, -hp.z);
          });
          holePath.closePath();
          shape.holes.push(holePath);

          // Glowing Shoreline for inner water body
          const holeEdgePts = holeMeters.map((hp) => new THREE.Vector3(hp.x, 0.65 + (lm.surfaceElevation || 0.15), hp.z));
          holeEdgePts.push(holeEdgePts[0].clone());
          const holeEdgeGeom = new THREE.BufferGeometry().setFromPoints(holeEdgePts);
          const holeEdgeMat = new THREE.LineBasicMaterial({
            color: new THREE.Color(lm.edgeColorHex),
            transparent: true,
            opacity: 0.65,
          });
          landmassGroup.add(new THREE.Line(holeEdgeGeom, holeEdgeMat));
        }
      }

      // Extrude terrain plate without bevels to prevent miter spikes on detailed coastal inlets
      const extrudeGeom = new THREE.ExtrudeGeometry(shape, {
        depth: 1.4,
        bevelEnabled: false,
      });
      extrudeGeom.rotateX(-Math.PI / 2);
      extrudeGeom.translate(0, -0.65 + (lm.surfaceElevation || 0.15), 0);

      const landMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(lm.colorHex),
        roughness: 0.85,
        metalness: 0.15,
      });
      const landMesh = new THREE.Mesh(extrudeGeom, landMat);
      landmassGroup.add(landMesh);

      // Glowing Shoreline Edge Loop
      const edgePts = pts.map((p) => new THREE.Vector3(p.x, 0.65 + (lm.surfaceElevation || 0.15), p.z));
      edgePts.push(edgePts[0].clone());
      const edgeGeom = new THREE.BufferGeometry().setFromPoints(edgePts);
      const edgeMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(lm.edgeColorHex),
        transparent: true,
        opacity: 0.85,
      });
      landmassGroup.add(new THREE.Line(edgeGeom, edgeMat));
    }

    // 2. 3D BRIDGES CONNECTING QUEENS, BROOKLYN, & MANHATTAN
    const bridgesGroup = new THREE.Group();
    scene.add(bridgesGroup);

    for (const br of NYC_BRIDGES_3D) {
      const pts3D = br.path.map((pt) => {
        const p = latLngToSceneMeters(pt, NYC_CENTER, SCENE_SCALE);
        return new THREE.Vector3(p.x, br.deckElevation, p.z);
      });

      if (pts3D.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(pts3D);
        const deckGeom = new THREE.TubeGeometry(curve, pts3D.length * 6, 0.9, 8, false);
        const deckMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(br.colorHex),
          roughness: 0.3,
          metalness: 0.6,
          emissive: new THREE.Color(br.colorHex),
          emissiveIntensity: 0.45,
        });
        bridgesGroup.add(new THREE.Mesh(deckGeom, deckMat));

        // Central pylon/towers
        const midIdx = Math.floor(pts3D.length / 2);
        const towerPos = pts3D[midIdx];
        const towerGeom = new THREE.CylinderGeometry(0.6, 0.9, br.towerHeight, 8);
        towerGeom.translate(0, br.towerHeight / 2, 0);
        const towerMat = new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          roughness: 0.35,
          metalness: 0.5,
        });
        const towerMesh = new THREE.Mesh(towerGeom, towerMat);
        towerMesh.position.set(towerPos.x, 0, towerPos.z);
        bridgesGroup.add(towerMesh);

        // Stay cables from pylon to ends
        const cablePts = [
          pts3D[0],
          new THREE.Vector3(towerPos.x, br.towerHeight * 0.95, towerPos.z),
          pts3D[pts3D.length - 1],
        ];
        const cableGeom = new THREE.BufferGeometry().setFromPoints(cablePts);
        const cableMat = new THREE.LineBasicMaterial({
          color: new THREE.Color(br.colorHex),
          transparent: true,
          opacity: 0.8,
        });
        bridgesGroup.add(new THREE.Line(cableGeom, cableMat));
      }
    }

    // 3. 3D GLOWING MAJOR ARTERIAL HIGHWAYS (BQE, LIE, Grand Ave, Queens Blvd, Atlantic Ave)
    const arterialsGroup = new THREE.Group();
    scene.add(arterialsGroup);

    for (const art of NYC_MAJOR_ARTERIALS) {
      const pts3D = art.path.map((pt) => {
        const p = latLngToSceneMeters(pt, NYC_CENTER, SCENE_SCALE);
        return new THREE.Vector3(p.x, 0.45, p.z);
      });

      if (pts3D.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(pts3D, false, 'catmullrom', 0.2);
        const tubeGeom = new THREE.TubeGeometry(curve, pts3D.length * 6, 0.6, 6, false);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(art.colorHex),
          transparent: true,
          opacity: 0.65,
        });
        arterialsGroup.add(new THREE.Mesh(tubeGeom, tubeMat));
      }
    }

    // 4. 3D URBAN BUILDINGS & LANDMARKS (Strictly verified on land + Futuristic Granulated LiDAR Point Cloud)
    const buildingsGroup = new THREE.Group();
    const buildingMaterials: THREE.ShaderMaterial[] = [];
    const buildingEdgeMaterials: THREE.LineBasicMaterial[] = [];

    const bldgPtPositions: number[] = [];
    const bldgPtColors: number[] = [];
    const bldgPtSizes: number[] = [];
    const bldgPtPhases: number[] = [];

    const pushGranule = (
      posArr: number[],
      colArr: number[],
      sizeArr: number[],
      phaseArr: number[],
      x: number,
      y: number,
      z: number,
      r: number,
      g: number,
      bCol: number,
      size: number,
      phase: number
    ) => {
      posArr.push(x, y, z);
      colArr.push(r, g, bCol);
      sizeArr.push(size);
      phaseArr.push(phase);
    };

    for (const b of NYC_3D_BUILDINGS) {
      // Double-guard: never render any building in water
      const onLand = b.isLandmark
        ? isBuildingFootprintOnLand(b.lat, b.lng, b.widthMeters, b.depthMeters, 10)
        : isBuildingFootprintOnLand(b.lat, b.lng, b.widthMeters, b.depthMeters, 95, b.borough);
      if (!onLand) continue;

      const pos = latLngToSceneMeters({ lat: b.lat, lng: b.lng }, NYC_CENTER, SCENE_SCALE);
      const w = b.widthMeters * SCENE_SCALE;
      const d = b.depthMeters * SCENE_SCALE;
      const h = b.heightMeters * SCENE_SCALE;

      const isDepot = b.id.startsWith('bldg-depot-');
      const bldgMat = createGlassBuildingShaderMaterial(
        propsRef.current.buildingOpacity,
        Boolean(b.isLandmark),
        b.heightMeters
      );
      buildingMaterials.push(bldgMat);

      const edgeColor = isDepot ? 0xf59e0b : b.isLandmark ? 0x38bdf8 : 0x38bdf8;
      const edgeMat = new THREE.LineBasicMaterial({
        color: edgeColor,
        transparent: true,
        opacity: Math.min(0.85, propsRef.current.buildingOpacity + 0.15),
      });
      buildingEdgeMaterials.push(edgeMat);

      const rotRad = (b.rotationDeg * Math.PI) / 180;
      const cosR = Math.cos(rotRad);
      const sinR = Math.sin(rotRad);

      const toWorldXZ = (lx: number, lz: number) => ({
        wx: pos.x + lx * cosR + lz * sinR,
        wz: pos.z - lx * sinR + lz * cosR,
      });

      // Populate granulated 3D LiDAR points for each building volume
      const addTierGranules = (tierW: number, tierD: number, yStart: number, tierH: number) => {
        const ySteps = Math.max(3, Math.min(18, Math.round(tierH / 1.45)));
        const xSteps = Math.max(2, Math.min(6, Math.round(tierW / 1.9)));
        const zSteps = Math.max(2, Math.min(6, Math.round(tierD / 1.9)));

        for (let yi = 0; yi <= ySteps; yi++) {
          const yFrac = yi / ySteps;
          const wy = yStart + yFrac * tierH + 0.25;
          const heightNorm = Math.min(1, wy / Math.max(4, h));

          // Futuristic color ramp: Amber-Gold for Depots, Electric Cyan-White for Landmarks, Cyan-Indigo for Urban Towers
          let cr = 0.14 + heightNorm * 0.28;
          let cg = 0.62 + heightNorm * 0.32;
          let cb = 0.92 + heightNorm * 0.08;
          if (isDepot) {
            cr = 0.98;
            cg = 0.65 + heightNorm * 0.28;
            cb = 0.15 + heightNorm * 0.35;
          } else if (b.isLandmark) {
            cr = 0.28 + heightNorm * 0.55;
            cg = 0.80 + heightNorm * 0.20;
            cb = 1.0;
          }

          const isCrown = yi === ySteps;
          const ptSize = isCrown ? (b.isLandmark ? 3.2 : 2.5) : b.isLandmark ? 2.3 : 1.75;

          // Front & Back Facade Granules
          for (let xi = 0; xi <= xSteps; xi++) {
            const lx = (-0.5 + xi / xSteps) * tierW;
            for (const sz of [-0.5, 0.5]) {
              const lz = sz * tierD;
              const { wx, wz } = toWorldXZ(lx, lz);
              const phase = (wx * 0.13 + wz * 0.17 + wy * 0.29) % 6.28;
              pushGranule(
                bldgPtPositions,
                bldgPtColors,
                bldgPtSizes,
                bldgPtPhases,
                wx,
                wy,
                wz,
                cr,
                cg,
                cb,
                ptSize,
                phase
              );
            }
          }

          // Left & Right Facade Granules (excluding already-placed corners)
          for (let zi = 1; zi < zSteps; zi++) {
            const lz = (-0.5 + zi / zSteps) * tierD;
            for (const sx of [-0.5, 0.5]) {
              const lx = sx * tierW;
              const { wx, wz } = toWorldXZ(lx, lz);
              const phase = (wx * 0.13 + wz * 0.17 + wy * 0.29) % 6.28;
              pushGranule(
                bldgPtPositions,
                bldgPtColors,
                bldgPtSizes,
                bldgPtPhases,
                wx,
                wy,
                wz,
                cr,
                cg,
                cb,
                ptSize,
                phase
              );
            }
          }

          // Rooftop Crown Interior Matrix
          if (isCrown) {
            for (let xi = 1; xi < xSteps; xi++) {
              for (let zi = 1; zi < zSteps; zi++) {
                const lx = (-0.5 + xi / xSteps) * tierW;
                const lz = (-0.5 + zi / zSteps) * tierD;
                const { wx, wz } = toWorldXZ(lx, lz);
                const phase = (wx * 0.19 + wz * 0.23) % 6.28;
                pushGranule(
                  bldgPtPositions,
                  bldgPtColors,
                  bldgPtSizes,
                  bldgPtPhases,
                  wx,
                  wy + 0.12,
                  wz,
                  Math.min(1, cr + 0.2),
                  Math.min(1, cg + 0.15),
                  cb,
                  ptSize * 1.1,
                  phase
                );
              }
            }
          }
        }
      };

      if (b.steppedTiers && b.steppedTiers.length > 0) {
        const towerGroup = new THREE.Group();
        let currentY = 0;
        for (const tier of b.steppedTiers) {
          const tierH = h * tier.heightRatio;
          const tierW = w * tier.scaleX;
          const tierD = d * tier.scaleZ;
          const tierGeom = new THREE.BoxGeometry(tierW, tierH, tierD);
          tierGeom.translate(0, currentY + tierH / 2, 0);
          const tierMesh = new THREE.Mesh(tierGeom, bldgMat);
          towerGroup.add(tierMesh);

          const edges = new THREE.EdgesGeometry(tierGeom);
          towerGroup.add(new THREE.LineSegments(edges, edgeMat));

          addTierGranules(tierW, tierD, currentY, tierH);
          currentY += tierH;
        }
        towerGroup.position.set(pos.x, 0, pos.z);
        towerGroup.rotation.y = rotRad;
        buildingsGroup.add(towerGroup);
      } else {
        const boxGeom = new THREE.BoxGeometry(w, h, d);
        boxGeom.translate(0, h / 2, 0);
        const mesh = new THREE.Mesh(boxGeom, bldgMat);
        mesh.position.set(pos.x, 0, pos.z);
        mesh.rotation.y = rotRad;
        buildingsGroup.add(mesh);

        const edges = new THREE.EdgesGeometry(boxGeom);
        const wire = new THREE.LineSegments(edges, edgeMat);
        wire.position.copy(mesh.position);
        wire.rotation.copy(mesh.rotation);
        buildingsGroup.add(wire);

        addTierGranules(w, d, 0, h);
      }
    }

    // Create unified GPU-accelerated 3D Building LiDAR Point Cloud Mesh
    const pixelRatio = Math.min(window.devicePixelRatio || 1.5, 2);
    const buildingPointCloudMat = createFuturisticGranulatedPointMaterial(pixelRatio, 0.92);
    const buildingPointsGeom = new THREE.BufferGeometry();
    buildingPointsGeom.setAttribute('position', new THREE.Float32BufferAttribute(bldgPtPositions, 3));
    buildingPointsGeom.setAttribute('color', new THREE.Float32BufferAttribute(bldgPtColors, 3));
    buildingPointsGeom.setAttribute('aSize', new THREE.Float32BufferAttribute(bldgPtSizes, 1));
    buildingPointsGeom.setAttribute('aPhase', new THREE.Float32BufferAttribute(bldgPtPhases, 1));
    const buildingPointsMesh = new THREE.Points(buildingPointsGeom, buildingPointCloudMat);
    buildingsGroup.add(buildingPointsMesh);
    scene.add(buildingsGroup);

    // 4B. FUTURISTIC GRANULATED TERRAIN, SHORELINE & BRIDGE POINT-CLOUD MATRIX
    const pointCloudGroup = new THREE.Group();
    const envPtPositions: number[] = [];
    const envPtColors: number[] = [];
    const envPtSizes: number[] = [];
    const envPtPhases: number[] = [];

    // (i) Luminous Granulated Shoreline Rim Points along all 5 Boroughs & Harbor Islands
    for (const lm of NYC_BOROUGH_LANDMASSES) {
      const edgeCol = new THREE.Color(lm.edgeColorHex);
      const polyMeters = lm.polygon.map((pt) => latLngToSceneMeters(pt, NYC_CENTER, SCENE_SCALE));
      const ySurf = 0.72 + (lm.surfaceElevation || 0.15);

      for (let i = 0; i < polyMeters.length; i++) {
        const p1 = polyMeters[i];
        const p2 = polyMeters[(i + 1) % polyMeters.length];
        const segLen = Math.hypot(p2.x - p1.x, p2.z - p1.z);
        const steps = Math.max(1, Math.ceil(segLen / 1.8));
        for (let s = 0; s < steps; s++) {
          const t = s / steps;
          const gx = p1.x + (p2.x - p1.x) * t;
          const gz = p1.z + (p2.z - p1.z) * t;
          const phase = (gx * 0.08 + gz * 0.11) % 6.28;
          pushGranule(
            envPtPositions,
            envPtColors,
            envPtSizes,
            envPtPhases,
            gx,
            ySurf,
            gz,
            Math.min(1, edgeCol.r + 0.15),
            Math.min(1, edgeCol.g + 0.15),
            Math.min(1, edgeCol.b + 0.15),
            2.35,
            phase
          );
        }
      }
    }

    // (ii) Inland Topographic Digital-Twin Granule Grid (Strictly on Land)
    const boroughColorLookup: Record<string, THREE.Color> = {
      Queens: new THREE.Color('#38bdf8'),
      Brooklyn: new THREE.Color('#0ea5e9'),
      Manhattan: new THREE.Color('#818cf8'),
      Bronx: new THREE.Color('#a855f7'),
      'Staten Island': new THREE.Color('#10b981'),
    };

    let rowIdx = 0;
    for (let lat = 40.545; lat <= 40.895; lat += 0.0028) {
      rowIdx++;
      const lngOffset = (rowIdx % 2) * 0.0018;
      for (let lng = -74.215 + lngOffset; lng <= -73.720; lng += 0.0036) {
        if (!isPointOnLand(lat, lng)) continue;

        const p = latLngToSceneMeters({ lat, lng }, NYC_CENTER, SCENE_SCALE);
        // Determine borough tint by proximity/region
        let tint = boroughColorLookup.Queens;
        if (lng < -74.05) tint = boroughColorLookup['Staten Island'];
        else if (lat > 40.795 && lng > -73.935) tint = boroughColorLookup.Bronx;
        else if (lat > 40.701 && lng < -73.932 && (lat > 40.742 || lng < -73.970)) {
          tint = boroughColorLookup.Manhattan;
        } else if (lat < 40.736 && lng < -73.855) {
          tint = boroughColorLookup.Brooklyn;
        }

        const wave = Math.sin(p.x * 0.045) * Math.cos(p.z * 0.045);
        const phase = (p.x * 0.06 + p.z * 0.09) % 6.28;
        pushGranule(
          envPtPositions,
          envPtColors,
          envPtSizes,
          envPtPhases,
          p.x,
          0.78 + wave * 0.08,
          p.z,
          tint.r * 0.85,
          tint.g * 0.85,
          tint.b * 0.95,
          1.75,
          phase
        );
      }
    }

    // (iii) Granulated 3D Bridge Structural & Suspension Cable Nodes
    for (const br of NYC_BRIDGES_3D) {
      const brCol = new THREE.Color(br.colorHex);
      const pts3D = br.path.map((pt) => {
        const p = latLngToSceneMeters(pt, NYC_CENTER, SCENE_SCALE);
        return new THREE.Vector3(p.x, br.deckElevation, p.z);
      });
      if (pts3D.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(pts3D);
        const samples = 28;
        for (let i = 0; i <= samples; i++) {
          const t = i / samples;
          const pt = curve.getPointAt(t);
          // Arching suspension cable granule curve
          const archFactor = 4 * t * (1 - t);
          const cableY = br.deckElevation + (br.towerHeight * 0.92 - br.deckElevation) * (1 - archFactor * 0.82);
          pushGranule(
            envPtPositions,
            envPtColors,
            envPtSizes,
            envPtPhases,
            pt.x,
            cableY,
            pt.z,
            Math.min(1, brCol.r + 0.25),
            Math.min(1, brCol.g + 0.25),
            Math.min(1, brCol.b + 0.25),
            2.4,
            i * 0.35
          );
        }
      }
    }

    // (iv) Floating Atmospheric Telemetry Granules above Transit Hubs & Depots
    for (const depot of MTA_DEPOTS) {
      const dp = latLngToSceneMeters(depot.location, NYC_CENTER, SCENE_SCALE);
      for (let i = 0; i < 18; i++) {
        const angle = (i / 18) * Math.PI * 2;
        const radius = 3.5 + (i % 4) * 2.8;
        const gy = 4.5 + (i % 6) * 2.6;
        pushGranule(
          envPtPositions,
          envPtColors,
          envPtSizes,
          envPtPhases,
          dp.x + Math.cos(angle) * radius,
          gy,
          dp.z + Math.sin(angle) * radius,
          0.98,
          0.75,
          0.22,
          2.6,
          i * 0.5
        );
      }
    }

    const envPointCloudMat = createFuturisticGranulatedPointMaterial(pixelRatio, 0.88);
    const envPointsGeom = new THREE.BufferGeometry();
    envPointsGeom.setAttribute('position', new THREE.Float32BufferAttribute(envPtPositions, 3));
    envPointsGeom.setAttribute('color', new THREE.Float32BufferAttribute(envPtColors, 3));
    envPointsGeom.setAttribute('aSize', new THREE.Float32BufferAttribute(envPtSizes, 1));
    envPointsGeom.setAttribute('aPhase', new THREE.Float32BufferAttribute(envPtPhases, 1));
    const envPointsMesh = new THREE.Points(envPointsGeom, envPointCloudMat);
    pointCloudGroup.add(envPointsMesh);
    scene.add(pointCloudGroup);

    // 5. Transit Groups (Routes, Pulses, Terminus Beacons, Stops, Traces, Buses)
    const routesGroup = new THREE.Group();
    const routePulsesGroup = new THREE.Group();
    const terminusBeaconsGroup = new THREE.Group();
    const stopsGroup = new THREE.Group();
    const traceGroup = new THREE.Group();
    const busesGroup = new THREE.Group();
    scene.add(routesGroup);
    scene.add(routePulsesGroup);
    scene.add(terminusBeaconsGroup);
    scene.add(stopsGroup);
    scene.add(traceGroup);
    scene.add(busesGroup);

    interface ActiveRoutePulse {
      curve: THREE.CatmullRomCurve3;
      mesh: THREE.Mesh;
      speed: number;
      offset: number;
    }
    const activeRoutePulses: ActiveRoutePulse[] = [];

    // Interactive 3D Raycasting for Route Lines
    const raycaster = new THREE.Raycaster();
    raycaster.params.Line = { threshold: 4 };

    raycastRouteRef.current = (clientX: number, clientY: number) => {
      if (!container) return null;
      const rect = container.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(routesGroup.children, false);
      for (const hit of intersects) {
        if (hit.object.userData?.routeId) {
          return hit.object.userData.routeId as string;
        }
      }
      return null;
    };

    raycastBusRef.current = (clientX: number, clientY: number) => {
      if (!container) return null;
      const rect = container.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(busesGroup.children, true);
      for (const hit of intersects) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          if (obj.userData?.vehicleRef) {
            return obj.userData.vehicleRef as string;
          }
          obj = obj.parent;
        }
      }
      return null;
    };

    const busMeshesMap = new Map<
      string,
      {
        busHandle: Mta3DBusHandle;
        isArticulated: boolean;
        lineName: string;
        currentX: number;
        currentZ: number;
        targetX: number;
        targetZ: number;
        currentYaw: number;
        targetYaw: number;
      }
    >();

    let lastRenderedRouteKey = '';
    const updateRoutesAndStopsGeometry = () => {
      const {
        selectedDepot: dep,
        selectedRouteId: rId,
        showRouteShapes: showShapes,
        showStops: showSt,
        journeyTrace: trace,
      } = propsRef.current;

      const filterQ = (propsRef.current.routeShapeFilter || '').trim().toLowerCase();
      const routeKey = `${dep?.id || 'ALL'}|${rId}|${propsRef.current.hoveredRouteId || ''}|${showShapes}|${showSt}|${trace?.VehicleRef || ''}|${trace?.RecordedAtTime || ''}|${filterQ}`;
      if (routeKey === lastRenderedRouteKey) return;
      lastRenderedRouteKey = routeKey;

      routesGroup.clear();
      routePulsesGroup.clear();
      terminusBeaconsGroup.clear();
      stopsGroup.clear();
      traceGroup.clear();
      activeRoutePulses.length = 0;

      if (showShapes) {
        for (const def of ROUTE_CATALOG) {
          if (filterQ) {
            const matches =
              def.route.shortName.toLowerCase().includes(filterQ) ||
              def.route.id.toLowerCase().includes(filterQ) ||
              (def.route.longName && def.route.longName.toLowerCase().includes(filterQ));
            if (!matches) continue;
          }
          if (dep && def.route.depotId !== dep.id && rId === 'ALL') continue;
          const isSelectedRoute = rId === def.route.id || rId === def.route.shortName;
          const isHoveredRoute =
            propsRef.current.hoveredRouteId === def.route.id ||
            propsRef.current.hoveredRouteId === def.route.shortName;
          const isDepotRoute = dep && def.route.depotId === dep.id;
          if (rId !== 'ALL' && !isSelectedRoute) continue;

          // Elevated vertical clearance preventing terrain clipping
          let tubeRadius = isSelectedRoute ? 1.75 : isHoveredRoute ? 2.1 : isDepotRoute ? 1.15 : 0.72;
          let elevation = isHoveredRoute ? 3.8 : isSelectedRoute ? 3.2 : isDepotRoute ? 2.2 : 1.45;
          let coreOpacity = isSelectedRoute ? 1.0 : isHoveredRoute ? 1.0 : isDepotRoute ? 0.95 : 0.75;
          let emissiveIntensity = isHoveredRoute ? 1.5 : isSelectedRoute ? 1.3 : isDepotRoute ? 0.85 : 0.55;

          if (propsRef.current.hoveredRouteId && !isHoveredRoute) {
            tubeRadius = 0.55;
            coreOpacity = 0.25;
            elevation = 1.2;
            emissiveIntensity = 0.2;
          }

          const rawPts3D = def.shapePoints.map((pt) => {
            const p = latLngToSceneMeters(pt, NYC_CENTER, SCENE_SCALE);
            let yElev = elevation;
            // Smoothly arch 3D route tubes over 3D bridges (Greenpoint Ave, Kosciuszko, Pulaski, Williamsburg, Queensboro, etc.)
            for (const br of NYC_BRIDGES_3D) {
              for (const bPt of br.path) {
                const dLat = pt.lat - bPt.lat;
                const dLng = pt.lng - bPt.lng;
                const distSq = dLat * dLat + dLng * dLng;
                if (distSq < 0.000018) {
                  const factor = Math.max(0, 1 - Math.sqrt(distSq) / 0.0042);
                  yElev = Math.max(yElev, elevation + (br.deckElevation - elevation + 0.65) * factor);
                }
              }
            }
            return new THREE.Vector3(p.x, yElev, p.z);
          });

          // Deduplicate consecutive 3D points to prevent zero-length tangents in CatmullRomCurve3
          const pts3D: THREE.Vector3[] = [];
          for (const pt of rawPts3D) {
            if (pts3D.length === 0 || pt.distanceToSquared(pts3D[pts3D.length - 1]) > 0.04) {
              pts3D.push(pt);
            }
          }
          if (rawPts3D.length >= 2 && pts3D.length === 1) {
            pts3D.push(rawPts3D[rawPts3D.length - 1]);
          }

          if (pts3D.length >= 2) {
            try {
              const curve = new THREE.CatmullRomCurve3(pts3D, false, 'centripetal', 0.5);
              curve.arcLengthDivisions = 60;
              const tubeSegments = Math.min(Math.max(pts3D.length * 2, 48), 220);

              // 1. Concentric Holographic Outer Halo (Neon Shield)
              const haloRadius = tubeRadius * (isSelectedRoute || isHoveredRoute ? 2.2 : 1.75);
              const haloGeom = new THREE.TubeGeometry(curve, tubeSegments, haloRadius, 8, false);
              const haloMat = new THREE.MeshBasicMaterial({
                color: new THREE.Color(`#${def.route.color}`),
                transparent: true,
                opacity: isHoveredRoute ? 0.45 : isSelectedRoute ? 0.35 : isDepotRoute ? 0.2 : 0.08,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              });
              routesGroup.add(new THREE.Mesh(haloGeom, haloMat));

              // 2. High-Precision Glowing Core Tube
              const coreGeom = new THREE.TubeGeometry(curve, tubeSegments, tubeRadius, 10, false);
              const coreMat = new THREE.MeshStandardMaterial({
                color: new THREE.Color(`#${def.route.color}`),
                emissive: new THREE.Color(`#${def.route.color}`),
                emissiveIntensity,
                roughness: 0.15,
                metalness: 0.1,
                transparent: true,
                opacity: coreOpacity,
              });
              const coreMesh = new THREE.Mesh(coreGeom, coreMat);
              coreMesh.userData = { routeId: def.route.id, shortName: def.route.shortName };
              routesGroup.add(coreMesh);

              // 3. Traveling Energy Pulses (Animated Flow Particles) along selected & depot routes
              if (isSelectedRoute || isHoveredRoute || (isDepotRoute && rId === 'ALL')) {
                const pulseCount = isSelectedRoute || isHoveredRoute ? 6 : 3;
                const pulseGeom = new THREE.SphereGeometry(tubeRadius * 1.5, 12, 12);
                const pulseMat = new THREE.MeshStandardMaterial({
                  color: 0xffffff,
                  emissive: new THREE.Color(`#${def.route.color}`),
                  emissiveIntensity: 2.5,
                  roughness: 0.1,
                });

                for (let pIdx = 0; pIdx < pulseCount; pIdx++) {
                  const pulseMesh = new THREE.Mesh(pulseGeom, pulseMat);
                  routePulsesGroup.add(pulseMesh);
                  activeRoutePulses.push({
                    curve,
                    mesh: pulseMesh,
                    speed: 0.12,
                    offset: pIdx / pulseCount,
                  });
                }
              }
            } catch (_curveErr) {
              // Fallback to clean 3D line if TubeGeometry fails on extreme geometry
              const fallbackGeom = new THREE.BufferGeometry().setFromPoints(pts3D);
              const fallbackMat = new THREE.LineBasicMaterial({
                color: new THREE.Color(`#${def.route.color}`),
              });
              const fallbackLine = new THREE.Line(fallbackGeom, fallbackMat);
              fallbackLine.userData = { routeId: def.route.id, shortName: def.route.shortName };
              routesGroup.add(fallbackLine);
            }

            // 4. Vertical Holographic Terminus Beacons (Origin & Terminus)
            if (isSelectedRoute || isHoveredRoute) {
              const originPt = pts3D[0];
              const termPt = pts3D[pts3D.length - 1];

              // Origin Beacon (Emerald)
              const originBeaconGeom = new THREE.CylinderGeometry(1.2, 1.2, 22, 16);
              const originBeaconMat = new THREE.MeshBasicMaterial({
                color: 0x10b981,
                transparent: true,
                opacity: 0.65,
                blending: THREE.AdditiveBlending,
              });
              const originBeacon = new THREE.Mesh(originBeaconGeom, originBeaconMat);
              originBeacon.position.set(originPt.x, 11, originPt.z);
              terminusBeaconsGroup.add(originBeacon);

              const originRingGeom = new THREE.RingGeometry(2.5, 4.8, 24);
              originRingGeom.rotateX(-Math.PI / 2);
              const originRingMat = new THREE.MeshBasicMaterial({
                color: 0x10b981,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.85,
              });
              const originRing = new THREE.Mesh(originRingGeom, originRingMat);
              originRing.position.set(originPt.x, 0.35, originPt.z);
              terminusBeaconsGroup.add(originRing);

              // Terminus Beacon (Rose)
              const termBeaconGeom = new THREE.CylinderGeometry(1.2, 1.2, 22, 16);
              const termBeaconMat = new THREE.MeshBasicMaterial({
                color: 0xf43f5e,
                transparent: true,
                opacity: 0.65,
                blending: THREE.AdditiveBlending,
              });
              const termBeacon = new THREE.Mesh(termBeaconGeom, termBeaconMat);
              termBeacon.position.set(termPt.x, 11, termPt.z);
              terminusBeaconsGroup.add(termBeacon);

              const termRingGeom = new THREE.RingGeometry(2.5, 4.8, 24);
              termRingGeom.rotateX(-Math.PI / 2);
              const termRingMat = new THREE.MeshBasicMaterial({
                color: 0xf43f5e,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.85,
              });
              const termRing = new THREE.Mesh(termRingGeom, termRingMat);
              termRing.position.set(termPt.x, 0.35, termPt.z);
              terminusBeaconsGroup.add(termRing);
            }
          }
        }
      }

      if (showSt) {
        let routesForStops = ROUTE_CATALOG;
        if (filterQ) {
          routesForStops = routesForStops.filter(
            (r) =>
              r.route.shortName.toLowerCase().includes(filterQ) ||
              r.route.id.toLowerCase().includes(filterQ) ||
              (r.route.longName && r.route.longName.toLowerCase().includes(filterQ))
          );
        }
        if (dep) {
          routesForStops = routesForStops.filter((r) => r.route.depotId === dep.id);
        }

        const stopsToDraw =
          rId !== 'ALL'
            ? routesForStops.find((r) => r.route.id === rId || r.route.shortName === rId)?.stops || []
            : routesForStops.flatMap((r) => r.stops);

        const stopPillGeom = new THREE.CylinderGeometry(0.9, 0.9, 1.8, 12);
        const stopMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.8,
          roughness: 0.2,
          metalness: 0.1,
          transparent: true,
          opacity: 0.9,
        });

        const stopRingGeom = new THREE.RingGeometry(1.2, 2.2, 16);
        stopRingGeom.rotateX(-Math.PI / 2);
        const stopRingMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.6,
        });

        for (const st of stopsToDraw) {
          const p = latLngToSceneMeters({ lat: st.lat, lng: st.lon }, NYC_CENTER, SCENE_SCALE);
          const m = new THREE.Mesh(stopPillGeom, stopMat);
          m.position.set(p.x, 1.0, p.z);
          stopsGroup.add(m);

          const r = new THREE.Mesh(stopRingGeom, stopRingMat);
          r.position.set(p.x, 0.18, p.z);
          stopsGroup.add(r);
        }
      }

      if (trace) {
        if (trace.HistoricalPath.length >= 2) {
          const histPts = trace.HistoricalPath.map((pt) => {
            const p = latLngToSceneMeters({ lat: pt.lat, lng: pt.lng }, NYC_CENTER, SCENE_SCALE);
            return new THREE.Vector3(p.x, 2.65, p.z);
          });
          const histCurve = new THREE.CatmullRomCurve3(histPts, false, 'catmullrom', 0.08);
          // Outer Emerald Halo
          const histHaloGeom = new THREE.TubeGeometry(histCurve, histPts.length * 4, 2.2, 8, false);
          const histHaloMat = new THREE.MeshBasicMaterial({
            color: 0x10b981,
            transparent: true,
            opacity: 0.35,
            blending: THREE.AdditiveBlending,
          });
          traceGroup.add(new THREE.Mesh(histHaloGeom, histHaloMat));

          // Core Glowing Tube
          const histTube = new THREE.TubeGeometry(histCurve, histPts.length * 4, 1.35, 8, false);
          const histMat = new THREE.MeshStandardMaterial({
            color: 0x10b981,
            emissive: 0x10b981,
            emissiveIntensity: 1.1,
            roughness: 0.1,
          });
          traceGroup.add(new THREE.Mesh(histTube, histMat));
        }

        if (trace.ProjectedPath.length >= 2) {
          const projPts = trace.ProjectedPath.map((pt) => {
            const p = latLngToSceneMeters({ lat: pt.lat, lng: pt.lng }, NYC_CENTER, SCENE_SCALE);
            return new THREE.Vector3(p.x, 2.65, p.z);
          });
          const projCurve = new THREE.CatmullRomCurve3(projPts, false, 'catmullrom', 0.08);
          // Outer Amber Halo
          const projHaloGeom = new THREE.TubeGeometry(projCurve, projPts.length * 4, 2.0, 8, false);
          const projHaloMat = new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            transparent: true,
            opacity: 0.3,
            blending: THREE.AdditiveBlending,
          });
          traceGroup.add(new THREE.Mesh(projHaloGeom, projHaloMat));

          // Core Glowing Tube
          const projTube = new THREE.TubeGeometry(projCurve, projPts.length * 4, 1.2, 8, false);
          const projMat = new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.95,
            roughness: 0.1,
            transparent: true,
            opacity: 0.9,
          });
          traceGroup.add(new THREE.Mesh(projTube, projMat));
        }
      }
    };

    const handleResize = () => {
      if (!container || !renderer) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    resizeObserver.observe(container);

    let animFrameId = 0;
    let frameCounter = 0;

    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      frameCounter++;

      // Animate flowing transit energy pulses along active 3D curves
      if (activeRoutePulses.length > 0) {
        const timeSec = performance.now() * 0.001;
        for (const pulse of activeRoutePulses) {
          const progress = (timeSec * pulse.speed + pulse.offset) % 1.0;
          const pt = pulse.curve.getPointAt(progress);
          pulse.mesh.position.copy(pt);
        }
      }

      const currentProps = propsRef.current;
      const cam = cameraStateRef.current;

      cam.targetX += (cam.desiredTargetX - cam.targetX) * 0.09;
      cam.targetZ += (cam.desiredTargetZ - cam.targetZ) * 0.09;
      cam.pitch += (cam.desiredPitch - cam.pitch) * 0.09;
      cam.distance += (cam.desiredDistance - cam.distance) * 0.09;

      // Smooth yaw interpolation
      let yawDiff = cam.desiredYaw - cam.yaw;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      cam.yaw += yawDiff * 0.09;

      const camX = cam.targetX + cam.distance * Math.cos(cam.pitch) * Math.sin(cam.yaw);
      const camY = Math.max(12, cam.distance * Math.sin(cam.pitch));
      const camZ = cam.targetZ + cam.distance * Math.cos(cam.pitch) * Math.cos(cam.yaw);

      camera.position.set(camX, camY, camZ);
      camera.lookAt(cam.targetX, 0, cam.targetZ);
      camera.updateMatrixWorld();

      // Visibility toggles & futuristic point-cloud animation uniforms
      const nowSec = performance.now() * 0.001;
      landmassGroup.visible = currentProps.showLandmasses;
      bridgesGroup.visible = currentProps.showBridgesAndHighways;
      arterialsGroup.visible = currentProps.showBridgesAndHighways;
      pointCloudGroup.visible = currentProps.showPointCloud;
      envPointCloudMat.uniforms.uTime.value = nowSec;

      buildingsGroup.visible = currentProps.showBuildings;
      buildingPointsMesh.visible = currentProps.showBuildings && currentProps.showPointCloud;
      if (currentProps.showBuildings) {
        buildingPointCloudMat.uniforms.uTime.value = nowSec;
        buildingPointCloudMat.uniforms.uOpacity.value = Math.min(
          0.96,
          currentProps.buildingOpacity + 0.35
        );
        for (const mat of buildingMaterials) {
          mat.uniforms.uOpacity.value = currentProps.buildingOpacity;
        }
        for (const lMat of buildingEdgeMaterials) {
          lMat.opacity = Math.min(0.75, currentProps.buildingOpacity * 0.9);
        }
      }

      updateRoutesAndStopsGeometry();

      const activeRefs = new Set<string>();
      for (const act of currentProps.activities) {
        const mvj = act.MonitoredVehicleJourney;
        const vRef = mvj.VehicleRef;
        activeRefs.add(vRef);

        const pos = latLngToSceneMeters(
          { lat: mvj.VehicleLocation.Latitude, lng: mvj.VehicleLocation.Longitude },
          NYC_CENTER,
          SCENE_SCALE
        );
        const isSelected = currentProps.selectedVehicleRef === vRef;
        const routeHex = mvj.Extensions?.OperationalMeta?.RouteColorHex || '#0EA5E9';
        const isArticulated = detectArticulatedCoach(mvj);
        const pubLineName = Array.isArray(mvj.PublishedLineName)
          ? String(mvj.PublishedLineName[0] || '')
          : String(mvj.PublishedLineName || '');
        const hasBearing = typeof mvj.Bearing === 'number' && Number.isFinite(mvj.Bearing);
        const initialCompassDeg = hasBearing ? mvj.Bearing : 0;

        const occ = parseVehicleOccupancy(mvj);

        let entry = busMeshesMap.get(vRef);
        if (!entry || entry.isArticulated !== isArticulated || entry.lineName !== pubLineName) {
          const prevX = entry ? entry.currentX : pos.x;
          const prevZ = entry ? entry.currentZ : pos.z;
          const prevYaw = entry ? entry.currentYaw : compassDegToThreeYaw(initialCompassDeg);

          if (entry) {
            busesGroup.remove(entry.busHandle.group);
            entry.busHandle.dispose();
          }

          const busHandle = createMta3DBusModel({
            lineName: pubLineName,
            isArticulated,
            routeColorHex: routeHex,
            occupancyColorHex: occ.colorHex,
            includeGroundRing: true,
            includeHeadlightBeams: true,
            includeOccupancyBeacon: true,
            scale: 1.08,
          });

          busHandle.group.userData.vehicleRef = vRef;
          busHandle.group.traverse((child) => {
            child.userData.vehicleRef = vRef;
          });

          busHandle.group.position.set(prevX, 0, prevZ);
          busHandle.group.rotation.y = prevYaw;
          busesGroup.add(busHandle.group);

          entry = {
            busHandle,
            isArticulated,
            lineName: pubLineName,
            currentX: prevX,
            currentZ: prevZ,
            targetX: pos.x,
            targetZ: pos.z,
            currentYaw: prevYaw,
            targetYaw: compassDegToThreeYaw(initialCompassDeg),
          };
          busMeshesMap.set(vRef, entry);
        }

        entry.targetX = pos.x;
        entry.targetZ = pos.z;
        const stepDx = entry.targetX - entry.currentX;
        const stepDz = entry.targetZ - entry.currentZ;
        entry.currentX += stepDx * 0.08;
        entry.currentZ += stepDz * 0.08;

        const targetCompassDeg = hasBearing
          ? mvj.Bearing
          : Math.hypot(stepDx, stepDz) > 0.25
          ? sceneDeltaToCompassDeg(stepDx, stepDz)
          : 0;
        entry.targetYaw = compassDegToThreeYaw(targetCompassDeg);
        entry.currentYaw = lerpAngleRad(entry.currentYaw, entry.targetYaw, 0.14);

        entry.busHandle.group.position.set(entry.currentX, 0, entry.currentZ);
        entry.busHandle.group.rotation.y = entry.currentYaw;

        const matchesFilter =
          currentProps.occupancyFilter === 'ALL' || occ.level === currentProps.occupancyFilter;

        entry.busHandle.setVisualState({
          isSelected,
          matchesFilter,
          routeColorHex: routeHex,
          occupancyColorHex: occ.colorHex,
          baseScale: 1.08,
        });
      }

      for (const [vRef, entry] of busMeshesMap.entries()) {
        if (!activeRefs.has(vRef)) {
          busesGroup.remove(entry.busHandle.group);
          entry.busHandle.dispose();
          busMeshesMap.delete(vRef);
        }
      }

      renderer?.render(scene, camera);

      // 2D HUD projection (every 3 frames)
      if (frameCounter % 3 === 0 && container) {
        const width = container.clientWidth;
        const height = container.clientHeight;

        // Project compact floating route labels directly above each 3D MTA bus
        const nextProjectedBuses: ProjectedBusOverlay[] = [];
        for (const act of currentProps.activities) {
          const mvj = act.MonitoredVehicleJourney;
          const vRef = mvj.VehicleRef;
          const entry = busMeshesMap.get(vRef);
          const worldX = entry ? entry.currentX : 0;
          const worldZ = entry ? entry.currentZ : 0;
          const isSelected = currentProps.selectedVehicleRef === vRef;
          const isArticulated = entry ? entry.isArticulated : detectArticulatedCoach(mvj);
          const labelAnchorY = isSelected ? 6.0 : isArticulated ? 5.1 : 4.7;

          const vec = new THREE.Vector3(worldX, labelAnchorY, worldZ);
          vec.project(camera);

          const isBehind = vec.z > 1.0;
          const sx = (vec.x * 0.5 + 0.5) * width;
          const sy = (-(vec.y * 0.5) + 0.5) * height;
          const inBounds = !isBehind && sx >= -40 && sx <= width + 40 && sy >= -40 && sy <= height + 40;

          const occ = parseVehicleOccupancy(mvj);
          const matchesFilter =
            currentProps.occupancyFilter === 'ALL' || occ.level === currentProps.occupancyFilter;

          nextProjectedBuses.push({
            vehicleRef: vRef,
            shortNumber: vRef.replace('MTA NYCT_', ''),
            lineName: Array.isArray(mvj.PublishedLineName)
              ? String(mvj.PublishedLineName[0] || '')
              : String(mvj.PublishedLineName || ''),
            screenX: sx,
            screenY: sy,
            colorHex: mvj.Extensions?.OperationalMeta?.RouteColorHex || '#0EA5E9',
            bearing: mvj.Bearing,
            adherenceStatus: mvj.Extensions?.OperationalMeta?.ScheduleAdherenceStatus || 'ON_TIME',
            speedMph: mvj.Extensions?.OperationalMeta?.SpeedMph || 12.5,
            nextStopName: mvj.MonitoredCall?.StopPointName || 'Approaching Stop',
            presentableDistance:
              mvj.MonitoredCall?.Extensions?.Distances?.PresentableDistance || 'en route',
            isSelected,
            isArticulated,
            visible: inBounds && matchesFilter,
            occupancy: occ,
          });
        }
        setProjectedBuses(nextProjectedBuses);

        // Project landmarks & Depots
        const landmarks = NYC_3D_BUILDINGS.filter((b) => b.isLandmark);
        const nextLandmarks: ProjectedLandmarkOverlay[] = [];
        for (const lm of landmarks) {
          const pos = latLngToSceneMeters({ lat: lm.lat, lng: lm.lng }, NYC_CENTER, SCENE_SCALE);
          const vec = new THREE.Vector3(pos.x, lm.heightMeters * SCENE_SCALE + 2.5, pos.z);
          vec.project(camera);
          const sx = (vec.x * 0.5 + 0.5) * width;
          const sy = (-(vec.y * 0.5) + 0.5) * height;
          const inBounds = vec.z <= 1.0 && sx >= 20 && sx <= width - 20 && sy >= 20 && sy <= height - 20;
          const isDepot = lm.id.startsWith('bldg-depot-');
          const depotId = isDepot ? lm.id.replace('bldg-depot-', '').toUpperCase() : undefined;
          const depotObj = depotId ? MTA_DEPOTS.find((d) => d.id === depotId) : undefined;

          nextLandmarks.push({
            id: lm.id,
            name: lm.name || lm.id,
            screenX: sx,
            screenY: sy,
            heightMeters: lm.heightMeters,
            visible: inBounds,
            depotId,
            borough: depotObj?.borough,
            assignedRouteIds: depotObj?.assignedRouteIds,
            electricBays: depotObj?.electricChargingBays,
          });
        }
        setProjectedLandmarks(nextLandmarks);

        // Project Neighborhoods & Borough Centers
        const nextHoods: ProjectedNeighborhoodOverlay[] = [];
        for (const hood of NYC_NEIGHBORHOOD_MARKERS) {
          const pos = latLngToSceneMeters(hood.location, NYC_CENTER, SCENE_SCALE);
          const vec = new THREE.Vector3(pos.x, 2.5, pos.z);
          vec.project(camera);
          const sx = (vec.x * 0.5 + 0.5) * width;
          const sy = (-(vec.y * 0.5) + 0.5) * height;
          const inBounds = vec.z <= 1.0 && sx >= 30 && sx <= width - 30 && sy >= 30 && sy <= height - 30;

          nextHoods.push({
            id: hood.id,
            name: hood.name,
            borough: hood.borough,
            subtitle: hood.subtitle,
            screenX: sx,
            screenY: sy,
            visible: inBounds,
            priority: hood.priority,
            location: hood.location,
          });
        }
        setProjectedNeighborhoods(nextHoods);

        // Project 3D Route Origin, Terminus & Key Subway/Bridge Transfer Stops when a route is selected
        if (currentProps.selectedRouteId && currentProps.selectedRouteId !== 'ALL') {
          const selRoute = ROUTE_CATALOG.find(
            (r) =>
              r.route.id === currentProps.selectedRouteId ||
              r.route.shortName === currentProps.selectedRouteId
          );
          if (selRoute && selRoute.stops.length > 0) {
            const nextRouteStops: ProjectedRouteStopOverlay[] = [];
            const totalStops = selRoute.stops.length;
            selRoute.stops.forEach((st, idx) => {
              const isOrigin = idx === 0;
              const isTerminus = idx === totalStops - 1;
              const isTransfer =
                !isOrigin &&
                !isTerminus &&
                (st.name.includes('SUBWAY') ||
                  st.name.includes('BRIDGE') ||
                  st.name.includes('TRAIN') ||
                  st.name.includes('PLAZA') ||
                  idx % 3 === 0);

              if (!isOrigin && !isTerminus && !isTransfer) return;

              const pos = latLngToSceneMeters({ lat: st.lat, lng: st.lon }, NYC_CENTER, SCENE_SCALE);
              const yHeight = isOrigin || isTerminus ? 12.5 : 3.2;
              const vec = new THREE.Vector3(pos.x, yHeight, pos.z);
              vec.project(camera);
              const sx = (vec.x * 0.5 + 0.5) * width;
              const sy = (-(vec.y * 0.5) + 0.5) * height;
              const inBounds =
                vec.z <= 1.0 && sx >= 24 && sx <= width - 24 && sy >= 24 && sy <= height - 24;

              nextRouteStops.push({
                id: st.id,
                name: st.name,
                code: st.code,
                role: isOrigin
                  ? 'ORIGIN'
                  : isTerminus
                  ? 'TERMINUS'
                  : st.name.includes('SUBWAY') || st.name.includes('BRIDGE') || st.name.includes('TRAIN')
                  ? 'TRANSFER'
                  : 'STOP',
                screenX: sx,
                screenY: sy,
                visible: inBounds,
                lat: st.lat,
                lon: st.lon,
                routeColorHex: `#${selRoute.route.color}`,
              });
            });
            setProjectedRouteStops(nextRouteStops);
          } else {
            setProjectedRouteStops([]);
          }
        } else {
          setProjectedRouteStops([]);
        }

        // Project GPS User Location Beacon
        if (currentProps.userLocation) {
          const pos = latLngToSceneMeters(
            { lat: currentProps.userLocation.lat, lng: currentProps.userLocation.lng },
            NYC_CENTER,
            SCENE_SCALE
          );
          const vec = new THREE.Vector3(pos.x, 2.8, pos.z);
          vec.project(camera);
          const sx = (vec.x * 0.5 + 0.5) * width;
          const sy = (-(vec.y * 0.5) + 0.5) * height;
          const inBounds =
            vec.z <= 1.0 && sx >= 10 && sx <= width - 10 && sy >= 10 && sy <= height - 10;
          setProjectedGps({
            screenX: sx,
            screenY: sy,
            visible: inBounds,
            name: currentProps.userLocation.name,
          });
        } else {
          setProjectedGps(null);
        }
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('resize', handleResize);
      resizeObserver.disconnect();
      raycastRouteRef.current = null;
      raycastBusRef.current = null;
      for (const entry of busMeshesMap.values()) {
        busesGroup.remove(entry.busHandle.group);
        entry.busHandle.dispose();
      }
      busMeshesMap.clear();
      envTexture.dispose();
      renderer?.dispose();
    };
  }, []);

  // 2D Software Fallback Engine (with Queens & Brooklyn landmass contours)
  useEffect(() => {
    if (!useSoftware3DEngine) return;
    const container = containerRef.current;
    const canvas = fallback2DCanvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;

    const projectPoint3D = (
      wx: number,
      wy: number,
      wz: number,
      width: number,
      height: number
    ): { sx: number; sy: number; depth: number; visible: boolean } => {
      const cam = cameraStateRef.current;
      const camX = cam.targetX + cam.distance * Math.cos(cam.pitch) * Math.sin(cam.yaw);
      const camY = Math.max(15, cam.distance * Math.sin(cam.pitch));
      const camZ = cam.targetZ + cam.distance * Math.cos(cam.pitch) * Math.cos(cam.yaw);

      const fx = cam.targetX - camX;
      const fy = -camY;
      const fz = cam.targetZ - camZ;
      const flen = Math.hypot(fx, fy, fz) || 1;
      const fwdX = fx / flen;
      const fwdY = fy / flen;
      const fwdZ = fz / flen;

      let rx = -fwdZ;
      let ry = 0;
      let rz = fwdX;
      const rlen = Math.hypot(rx, rz) || 1;
      rx /= rlen;
      rz /= rlen;

      const ux = ry * fz - rz * fy;
      const uy = rz * fx - rx * fz;
      const uz = rx * fy - ry * fx;

      const px = wx - camX;
      const py = wy - camY;
      const pz = wz - camZ;

      const depth = px * fwdX + py * fwdY + pz * fwdZ;
      if (depth <= 5) return { sx: 0, sy: 0, depth, visible: false };

      const xCam = px * rx + py * ry + pz * rz;
      const yCam = px * ux + py * uy + pz * uz;

      const fovRad = (45 * Math.PI) / 180;
      const halfH = Math.tan(fovRad / 2);
      const aspect = width / Math.max(1, height);
      const halfW = halfH * aspect;

      const ndcX = xCam / (depth * halfW);
      const ndcY = yCam / (depth * halfH);

      const sx = (ndcX * 0.5 + 0.5) * width;
      const sy = (-ndcY * 0.5 + 0.5) * height;

      return {
        sx,
        sy,
        depth,
        visible: sx >= -50 && sx <= width + 50 && sy >= -50 && sy <= height + 50,
      };
    };

    let swFrame = 0;
    const renderLoop = () => {
      animId = requestAnimationFrame(renderLoop);
      swFrame++;
      const currentProps = propsRef.current;
      const width = (canvas.width = container.clientWidth);
      const height = (canvas.height = container.clientHeight);

      // Smoothly interpolate camera state in software 3D mode too
      const cam = cameraStateRef.current;
      cam.targetX += (cam.desiredTargetX - cam.targetX) * 0.09;
      cam.targetZ += (cam.desiredTargetZ - cam.targetZ) * 0.09;
      cam.pitch += (cam.desiredPitch - cam.pitch) * 0.09;
      cam.distance += (cam.desiredDistance - cam.distance) * 0.09;
      let yawDiff = cam.desiredYaw - cam.yaw;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      cam.yaw += yawDiff * 0.09;

      ctx.fillStyle = '#070B12';
      ctx.fillRect(0, 0, width, height);

      // Draw Landmasses (All 5 NYC Counties) in 3D perspective
      if (currentProps.showLandmasses) {
        for (const lm of NYC_BOROUGH_LANDMASSES) {
          ctx.strokeStyle = lm.edgeColorHex;
          ctx.fillStyle = lm.colorHex;
          ctx.lineWidth = 2;
          ctx.beginPath();
          let started = false;
          for (const pt of lm.polygon) {
            const m = latLngToSceneMeters(pt, NYC_CENTER, SCENE_SCALE);
            const proj = projectPoint3D(m.x, 0, m.z, width, height);
            if (proj.visible) {
              if (!started) {
                ctx.moveTo(proj.sx, proj.sy);
                started = true;
              } else {
                ctx.lineTo(proj.sx, proj.sy);
              }
            }
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // 2D inner water holes
          if (lm.innerWaterHoles && lm.innerWaterHoles.length > 0) {
            for (const holePts of lm.innerWaterHoles) {
              ctx.fillStyle = '#070B12';
              ctx.strokeStyle = lm.edgeColorHex;
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              let hStarted = false;
              for (const hpt of holePts) {
                const hm = latLngToSceneMeters(hpt, NYC_CENTER, SCENE_SCALE);
                const hproj = projectPoint3D(hm.x, 0, hm.z, width, height);
                if (hproj.visible) {
                  if (!hStarted) {
                    ctx.moveTo(hproj.sx, hproj.sy);
                    hStarted = true;
                  } else {
                    ctx.lineTo(hproj.sx, hproj.sy);
                  }
                }
              }
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            }
          }
        }
      }

      // Draw Futuristic Granulated Point Cloud & 3D Buildings in Software Fallback Mode
      if (currentProps.showPointCloud) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
        for (let lat = 40.56; lat <= 40.88; lat += 0.0055) {
          for (let lng = -74.18; lng <= -73.74; lng += 0.0068) {
            if (!isPointOnLand(lat, lng)) continue;
            const m = latLngToSceneMeters({ lat, lng }, NYC_CENTER, SCENE_SCALE);
            const proj = projectPoint3D(m.x, 0.75, m.z, width, height);
            if (proj.visible) {
              ctx.fillRect(proj.sx - 1, proj.sy - 1, 2, 2);
            }
          }
        }
      }

      if (currentProps.showBuildings) {
        for (const b of NYC_3D_BUILDINGS) {
          const onLand = b.isLandmark
            ? isBuildingFootprintOnLand(b.lat, b.lng, b.widthMeters, b.depthMeters, 10)
            : isBuildingFootprintOnLand(b.lat, b.lng, b.widthMeters, b.depthMeters, 95, b.borough);
          if (!onLand) continue;

          const m = latLngToSceneMeters({ lat: b.lat, lng: b.lng }, NYC_CENTER, SCENE_SCALE);
          const h = b.heightMeters * SCENE_SCALE;
          const baseProj = projectPoint3D(m.x, 0, m.z, width, height);
          const topProj = projectPoint3D(m.x, h, m.z, width, height);
          if (baseProj.visible && topProj.visible) {
            const isDepot = b.id.startsWith('bldg-depot-');
            ctx.strokeStyle = isDepot
              ? 'rgba(245, 158, 11, 0.65)'
              : b.isLandmark
              ? 'rgba(56, 189, 248, 0.7)'
              : 'rgba(56, 189, 248, 0.35)';
            ctx.lineWidth = b.isLandmark ? 2 : 1.2;
            ctx.beginPath();
            ctx.moveTo(baseProj.sx, baseProj.sy);
            ctx.lineTo(topProj.sx, topProj.sy);
            ctx.stroke();

            if (currentProps.showPointCloud) {
              ctx.fillStyle = isDepot ? '#FBBF24' : b.isLandmark ? '#E0F2FE' : '#38BDF8';
              ctx.fillRect(topProj.sx - 1.5, topProj.sy - 1.5, 3, 3);
            }
          }
        }
      }

      // Draw Bridges in 3D perspective
      if (currentProps.showBridgesAndHighways) {
        for (const br of NYC_BRIDGES_3D) {
          ctx.strokeStyle = br.colorHex;
          ctx.lineWidth = 3;
          ctx.beginPath();
          let started = false;
          for (const pt of br.path) {
            const m = latLngToSceneMeters(pt, NYC_CENTER, SCENE_SCALE);
            const proj = projectPoint3D(m.x, br.deckElevation, m.z, width, height);
            if (proj.visible) {
              if (!started) {
                ctx.moveTo(proj.sx, proj.sy);
                started = true;
              } else {
                ctx.lineTo(proj.sx, proj.sy);
              }
            }
          }
          ctx.stroke();
        }
      }

      // Draw routes with glow casing and precision path
      if (currentProps.showRouteShapes) {
        const filterQ = (currentProps.routeShapeFilter || '').trim().toLowerCase();
        for (const def of ROUTE_CATALOG) {
          if (filterQ) {
            const matches =
              def.route.shortName.toLowerCase().includes(filterQ) ||
              def.route.id.toLowerCase().includes(filterQ) ||
              (def.route.longName && def.route.longName.toLowerCase().includes(filterQ));
            if (!matches) continue;
          }
          if (
            currentProps.selectedDepot &&
            def.route.depotId !== currentProps.selectedDepot.id &&
            currentProps.selectedRouteId === 'ALL'
          ) {
            continue;
          }
          const isSelected =
            currentProps.selectedRouteId === def.route.id ||
            currentProps.selectedRouteId === def.route.shortName;
          const isHovered =
            currentProps.hoveredRouteId === def.route.id ||
            currentProps.hoveredRouteId === def.route.shortName;
          if (currentProps.selectedRouteId !== 'ALL' && !isSelected) continue;

          // High-contrast Casing
          ctx.strokeStyle = isHovered ? '#FFFFFF' : '#050914';
          ctx.lineWidth = isHovered ? 8 : isSelected ? 6 : 3.5;
          ctx.shadowColor = `#${def.route.color}`;
          ctx.shadowBlur = isHovered ? 14 : isSelected ? 10 : 0;
          ctx.beginPath();
          let started = false;
          for (const pt of def.shapePoints) {
            const m = latLngToSceneMeters(pt, NYC_CENTER, SCENE_SCALE);
            const proj = projectPoint3D(m.x, 0.5, m.z, width, height);
            if (proj.visible) {
              if (!started) {
                ctx.moveTo(proj.sx, proj.sy);
                started = true;
              } else {
                ctx.lineTo(proj.sx, proj.sy);
              }
            }
          }
          ctx.stroke();

          // Core Route Line
          ctx.shadowBlur = 0;
          ctx.strokeStyle = `#${def.route.color}`;
          ctx.lineWidth = isHovered ? 5 : isSelected ? 3.5 : 2;
          ctx.stroke();
        }
      }

      // Draw extruded 3D MTA bus bodies in software-3D fallback engine
      for (const act of currentProps.activities) {
        const mvj = act.MonitoredVehicleJourney;
        const vRef = mvj.VehicleRef;
        const occ = parseVehicleOccupancy(mvj);
        const matchesFilter =
          currentProps.occupancyFilter === 'ALL' || occ.level === currentProps.occupancyFilter;
        if (!matchesFilter) continue;

        const pos = latLngToSceneMeters(
          { lat: mvj.VehicleLocation.Latitude, lng: mvj.VehicleLocation.Longitude },
          NYC_CENTER,
          SCENE_SCALE
        );
        const baseProj = projectPoint3D(pos.x, 0.4, pos.z, width, height);
        if (!baseProj.visible) continue;

        const bearingRad = ((mvj.Bearing ?? 0) * Math.PI) / 180;
        const fwdProj = projectPoint3D(
          pos.x + Math.sin(bearingRad) * 4.5,
          0.4,
          pos.z - Math.cos(bearingRad) * 4.5,
          width,
          height
        );
        const screenCompassDeg =
          ((Math.atan2(fwdProj.sx - baseProj.sx, -(fwdProj.sy - baseProj.sy)) * 180) / Math.PI +
            360) %
          360;
        const isSelected = currentProps.selectedVehicleRef === vRef;
        const isArticulated = detectArticulatedCoach(mvj);
        const depthScale = Math.max(0.55, Math.min(1.45, 290 / Math.max(90, baseProj.depth)));

        draw2DExtrudedMtaBus(ctx, baseProj.sx, baseProj.sy, screenCompassDeg, {
          isArticulated,
          isSelected,
          scale: depthScale * (isSelected ? 1.25 : 1.0),
        });
      }

      // Update projected HUD overlays every 3 frames in fallback engine too
      if (swFrame % 3 === 0) {
        const nextBuses: ProjectedBusOverlay[] = [];
        for (const act of currentProps.activities) {
          const mvj = act.MonitoredVehicleJourney;
          const vRef = mvj.VehicleRef;
          const pos = latLngToSceneMeters(
            { lat: mvj.VehicleLocation.Latitude, lng: mvj.VehicleLocation.Longitude },
            NYC_CENTER,
            SCENE_SCALE
          );
          const isSelected = currentProps.selectedVehicleRef === vRef;
          const isArticulated = detectArticulatedCoach(mvj);
          const proj = projectPoint3D(pos.x, isSelected ? 6.0 : 4.8, pos.z, width, height);
          const occ = parseVehicleOccupancy(mvj);
          const matchesFilter =
            currentProps.occupancyFilter === 'ALL' || occ.level === currentProps.occupancyFilter;
          nextBuses.push({
            vehicleRef: vRef,
            shortNumber: vRef.replace('MTA NYCT_', ''),
            lineName: Array.isArray(mvj.PublishedLineName)
              ? String(mvj.PublishedLineName[0] || '')
              : String(mvj.PublishedLineName || ''),
            screenX: proj.sx,
            screenY: proj.sy,
            colorHex: mvj.Extensions?.OperationalMeta?.RouteColorHex || '#0EA5E9',
            bearing: mvj.Bearing,
            adherenceStatus: mvj.Extensions?.OperationalMeta?.ScheduleAdherenceStatus || 'ON_TIME',
            speedMph: mvj.Extensions?.OperationalMeta?.SpeedMph || 12.5,
            nextStopName: mvj.MonitoredCall?.StopPointName || 'Approaching Stop',
            presentableDistance:
              mvj.MonitoredCall?.Extensions?.Distances?.PresentableDistance || 'en route',
            isSelected,
            isArticulated,
            visible: proj.visible && matchesFilter,
            occupancy: occ,
          });
        }
        setProjectedBuses(nextBuses);

        const landmarks = NYC_3D_BUILDINGS.filter((b) => b.isLandmark);
        const nextLandmarks: ProjectedLandmarkOverlay[] = [];
        for (const lm of landmarks) {
          const pos = latLngToSceneMeters({ lat: lm.lat, lng: lm.lng }, NYC_CENTER, SCENE_SCALE);
          const proj = projectPoint3D(pos.x, lm.heightMeters * SCENE_SCALE + 2.5, pos.z, width, height);
          const isDepot = lm.id.startsWith('bldg-depot-');
          const depotId = isDepot ? lm.id.replace('bldg-depot-', '').toUpperCase() : undefined;
          const depotObj = depotId ? MTA_DEPOTS.find((d) => d.id === depotId) : undefined;
          nextLandmarks.push({
            id: lm.id,
            name: lm.name || lm.id,
            screenX: proj.sx,
            screenY: proj.sy,
            heightMeters: lm.heightMeters,
            visible: proj.visible,
            depotId,
            borough: depotObj?.borough,
            assignedRouteIds: depotObj?.assignedRouteIds,
            electricBays: depotObj?.electricChargingBays,
          });
        }
        setProjectedLandmarks(nextLandmarks);

        const nextHoods: ProjectedNeighborhoodOverlay[] = [];
        for (const hood of NYC_NEIGHBORHOOD_MARKERS) {
          const pos = latLngToSceneMeters(hood.location, NYC_CENTER, SCENE_SCALE);
          const proj = projectPoint3D(pos.x, 2.5, pos.z, width, height);
          nextHoods.push({
            id: hood.id,
            name: hood.name,
            borough: hood.borough,
            subtitle: hood.subtitle,
            screenX: proj.sx,
            screenY: proj.sy,
            visible: proj.visible,
            priority: hood.priority,
            location: hood.location,
          });
        }
        setProjectedNeighborhoods(nextHoods);
      }
    };

    renderLoop();
    return () => cancelAnimationFrame(animId);
  }, [useSoftware3DEngine]);

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onContextMenu={(e) => e.preventDefault()}
      className="relative w-full h-full overflow-hidden bg-[#070B12] select-none cursor-grab active:cursor-grabbing touch-none"
    >
      <canvas
        ref={webglCanvasRef}
        className={`w-full h-full block ${useSoftware3DEngine ? 'hidden' : 'block'}`}
      />

      {useSoftware3DEngine && (
        <canvas ref={fallback2DCanvasRef} className="w-full h-full block" />
      )}

      {/* TOP HUD: Borough Focus Navigation Bar & 3D Layer Controls (Positioned on second row to avoid overlapping top-row GPS/Layers and SIRI Poll controls) */}
      <div className="hidden sm:flex absolute top-14 sm:top-15 left-3 sm:left-4 right-3 sm:right-4 z-30 items-center justify-start gap-1 sm:gap-1.5 p-1.5 bg-slate-950/90 backdrop-blur-md rounded-xl border border-slate-700/80 shadow-2xl pointer-events-auto w-fit max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-2rem)] mx-auto overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-sky-400 border-r border-slate-800 shrink-0">
          <Compass className="w-3.5 h-3.5 text-sky-400" />
          <span>Borough Focus</span>
        </div>

        {/* Borough Quick-Jump Presets */}
        {BOROUGH_CAMERA_PRESETS.map((preset) => {
          const isActive = activeBoroughPreset === preset.id;
          const isGrandAve = preset.id === 'preset-grand-ave';
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => flyToBoroughPreset(preset)}
              title={preset.description}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer shrink-0 ${
                isActive
                  ? isGrandAve
                    ? 'bg-amber-400 text-slate-950 font-bold shadow-md shadow-amber-400/25 ring-1 ring-white'
                    : 'bg-sky-400 text-slate-950 font-bold shadow-md shadow-sky-400/25 ring-1 ring-white'
                  : isGrandAve
                  ? 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 border border-amber-500/40'
                  : 'bg-slate-900/90 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-700/60'
              }`}
            >
              {isGrandAve && <Sparkles className="w-3 h-3 text-amber-300" />}
              <span>{preset.label}</span>
            </button>
          );
        })}

        {/* Layer Toggles Divider */}
        <div className="h-4 w-[1px] bg-slate-800 mx-1 shrink-0" />

        <button
          type="button"
          onClick={() => setShowPointCloud(!showPointCloud)}
          title="Toggle Futuristic Granulated LiDAR Point-Cloud Matrix"
          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer shrink-0 ${
            showPointCloud
              ? 'bg-cyan-950 text-cyan-300 border border-cyan-500/70 shadow-xs'
              : 'bg-slate-900/60 text-slate-400 border border-slate-800 hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-3 h-3 text-cyan-400" />
          <span>LiDAR Granules</span>
        </button>

        <button
          type="button"
          onClick={() => setShowLandmasses(!showLandmasses)}
          title="Toggle Brooklyn & Queens Landmass Terrains"
          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium transition-colors cursor-pointer shrink-0 ${
            showLandmasses
              ? 'bg-sky-950 text-sky-300 border border-sky-600/60'
              : 'bg-slate-900/60 text-slate-400 border border-slate-800 hover:text-slate-200'
          }`}
        >
          <Layers className="w-3 h-3" />
          <span>Borough Plates</span>
        </button>

        <button
          type="button"
          onClick={() => setShowBridgesAndHighways(!showBridgesAndHighways)}
          title="Toggle 3D Bridges & Arterials (Pulaski, Kosciuszko, Williamsburg, BQE, LIE)"
          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium transition-colors cursor-pointer shrink-0 ${
            showBridgesAndHighways
              ? 'bg-emerald-950 text-emerald-300 border border-emerald-600/60'
              : 'bg-slate-900/60 text-slate-400 border border-slate-800 hover:text-slate-200'
          }`}
        >
          <Navigation className="w-3 h-3" />
          <span>3D Bridges</span>
        </button>

        <button
          type="button"
          onClick={() => setShowNeighborhoodBadges(!showNeighborhoodBadges)}
          title="Toggle Queens & Brooklyn Neighborhood Markers"
          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium transition-colors cursor-pointer shrink-0 ${
            showNeighborhoodBadges
              ? 'bg-purple-950 text-purple-300 border border-purple-600/60'
              : 'bg-slate-900/60 text-slate-400 border border-slate-800 hover:text-slate-200'
          }`}
        >
          <MapPin className="w-3 h-3" />
          <span>Districts</span>
        </button>

        {/* Real-Time Vehicle Load / Occupancy Status Indicator Filters */}
        <div className="h-4 w-[1px] bg-slate-800 mx-1 shrink-0" />

        <div className="flex items-center gap-1">
          <span className="text-[10px] text-slate-400 font-semibold px-1 flex items-center gap-1">
            <Users className="w-3 h-3 text-sky-400" />
            <span>Load:</span>
          </span>

          <button
            type="button"
            onClick={() => setOccupancyFilter('ALL')}
            title="Display all buses regardless of vehicle load"
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold transition-all cursor-pointer ${
              occupancyFilter === 'ALL'
                ? 'bg-sky-400 text-slate-950 font-bold shadow-xs'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            ALL ({fleetOccupancySummary.totalBuses})
          </button>

          <button
            type="button"
            onClick={() => setOccupancyFilter(occupancyFilter === 'LOW' ? 'ALL' : 'LOW')}
            title="Seats Available (< 35% load) - Click to isolate"
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold transition-all cursor-pointer ${
              occupancyFilter === 'LOW'
                ? 'bg-emerald-400 text-slate-950 ring-1 ring-white'
                : 'bg-emerald-950/60 text-emerald-400 border border-emerald-600/30 hover:border-emerald-500'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>LOW ({fleetOccupancySummary.lowCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setOccupancyFilter(occupancyFilter === 'MODERATE' ? 'ALL' : 'MODERATE')}
            title="Few Seats Available (35 - 70% load) - Click to isolate"
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold transition-all cursor-pointer ${
              occupancyFilter === 'MODERATE'
                ? 'bg-amber-400 text-slate-950 ring-1 ring-white'
                : 'bg-amber-950/60 text-amber-400 border border-amber-600/30 hover:border-amber-500'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            <span>MOD ({fleetOccupancySummary.moderateCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setOccupancyFilter(occupancyFilter === 'HIGH' ? 'ALL' : 'HIGH')}
            title="Standing Room Only (70 - 90% load) - Click to isolate"
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold transition-all cursor-pointer ${
              occupancyFilter === 'HIGH'
                ? 'bg-orange-400 text-slate-950 ring-1 ring-white'
                : 'bg-orange-950/60 text-orange-400 border border-orange-600/30 hover:border-orange-500'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />
            <span>HIGH ({fleetOccupancySummary.highCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setOccupancyFilter(occupancyFilter === 'FULL' ? 'ALL' : 'FULL')}
            title="Bus Full / At Capacity (> 90% load) - Click to isolate"
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold transition-all cursor-pointer ${
              occupancyFilter === 'FULL'
                ? 'bg-rose-400 text-slate-950 ring-1 ring-white'
                : 'bg-rose-950/60 text-rose-400 border border-rose-600/30 hover:border-rose-500'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
            <span>FULL ({fleetOccupancySummary.fullCount})</span>
          </button>
        </div>
      </div>

      {/* 3D Neighborhood & District Floating Badges (Queens & Brooklyn) */}
      {showNeighborhoodBadges && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-30">
          {projectedNeighborhoods.map((hood) => {
            if (!hood.visible) return null;
            const isQueens = hood.borough === 'Queens';
            const isBrooklyn = hood.borough === 'Brooklyn';
            const isMaspeth = hood.id === 'hood-maspeth';

            return (
              <div
                key={hood.id}
                style={{
                  transform: `translate3d(${Math.round(hood.screenX)}px, ${Math.round(hood.screenY)}px, 0)`,
                  zIndex: isMaspeth ? 45 : hood.priority === 1 ? 40 : 35,
                }}
                className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 z-35 pointer-events-auto hover:z-50"
              >
                <div
                  className={`flex flex-col items-center group pointer-events-auto cursor-pointer transition-transform hover:scale-110 ${
                    isMaspeth
                      ? 'scale-105'
                      : hood.priority === 1
                      ? 'scale-100'
                      : 'scale-90 opacity-80 hover:opacity-100'
                  }`}
                  onClick={() => {
                    const cam = cameraStateRef.current;
                    const pos = latLngToSceneMeters(hood.location, NYC_CENTER, SCENE_SCALE);
                    cam.desiredTargetX = pos.x;
                    cam.desiredTargetZ = pos.z;
                    cam.desiredDistance = isMaspeth ? 280 : 360;
                  }}
                  title={`Focus on ${hood.name} (${hood.borough})`}
                >
                  <div
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase border shadow-lg backdrop-blur-xs ${
                      isMaspeth
                        ? 'bg-amber-500/90 text-slate-950 border-amber-300 ring-2 ring-amber-400/50'
                        : isQueens
                        ? 'bg-sky-950/80 text-sky-300 border-sky-500/60 hover:border-sky-300'
                        : isBrooklyn
                        ? 'bg-indigo-950/80 text-indigo-300 border-indigo-500/60 hover:border-indigo-300'
                        : 'bg-slate-950/80 text-slate-300 border-slate-600'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-current" />
                    <span>{hood.name}</span>
                    <span className="text-[8px] font-mono opacity-70">({hood.borough.slice(0, 2)})</span>
                  </div>

                  <span className="text-[9px] text-slate-400/90 font-mono mt-0.5 px-1 rounded bg-black/40 backdrop-blur-xs">
                    {hood.subtitle}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3D Landmarks and Depot Facilities */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-25">
        {projectedLandmarks.map((lm) => {
            if (!lm.visible) return null;
            const isDepot = lm.id.startsWith('bldg-depot-');
            if (!isDepot && !showBuildings) return null;
            const depotId = isDepot ? lm.id.replace('bldg-depot-', '').toUpperCase() : null;
            const fullDepotId = isDepot ? lm.id.replace('bldg-', '') : null;
            const isSelectedDepot =
              selectedDepot && depotId && selectedDepot.id.toUpperCase() === depotId;
            const isGrandAve = depotId === 'GA';
            const activeAd = sponsoredCampaigns.find(
              (c) =>
                c.status === 'active' &&
                (c.targetDepotId === fullDepotId || (depotId && c.targetDepotId.toUpperCase().includes(depotId)))
            );

            return (
              <div
                key={lm.id}
                style={{
                  transform: `translate3d(${Math.round(lm.screenX)}px, ${Math.round(lm.screenY)}px, 0)`,
                  zIndex: isSelectedDepot ? 35 : isGrandAve ? 30 : activeAd ? 28 : isDepot ? 25 : 10,
                }}
                className={`absolute top-0 left-0 -translate-x-1/2 -translate-y-full pb-1 ${
                  isDepot ? 'pointer-events-auto' : ''
                }`}
              >
                {isDepot ? (
                  <div className="flex flex-col items-center">
                    {/* Sponsored Halo Tag if Campaign is Active */}
                    {activeAd && (
                      <div className="mb-1 px-2 py-0.5 rounded bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-extrabold text-[9px] shadow-lg flex items-center gap-1 border border-amber-200 animate-pulse">
                        <span>★</span>
                        <span className="truncate max-w-[110px]">{activeAd.sponsorName}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => depotId && onSelectDepot?.(isSelectedDepot ? 'ALL' : depotId)}
                      title={`Focus on ${lm.name}${activeAd ? ` · Sponsored by ${activeAd.sponsorName}` : ''}`}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-semibold transition-all border shadow-lg cursor-pointer ${
                        isSelectedDepot || isGrandAve
                          ? 'bg-amber-400 text-slate-950 border-white ring-2 ring-amber-400/60 scale-105 font-bold'
                          : activeAd
                          ? 'bg-slate-950/95 text-amber-300 border-amber-400 ring-2 ring-amber-400/40 shadow-amber-500/20 scale-105 backdrop-blur-xs'
                          : 'bg-slate-950/95 text-amber-300 border-amber-500/60 hover:border-amber-400 hover:scale-105 backdrop-blur-xs'
                      }`}
                    >
                      <span className="font-mono text-[9px] px-1 py-0.2 rounded bg-black/40 text-amber-200">
                        {depotId || 'DEPOT'}
                      </span>
                      <span>{lm.name}</span>
                      {lm.electricBays ? (
                        <span className="font-mono text-[9px] text-amber-400">⚡{lm.electricBays}</span>
                      ) : null}
                    </button>

                    {/* Direct clickable route chips on the 3D Map Pin */}
                    {lm.assignedRouteIds && lm.assignedRouteIds.length > 0 && (
                      <div className="flex flex-wrap max-w-56 items-center justify-center gap-1 mt-1 bg-slate-950/95 p-1 rounded-md border border-slate-700/80 shadow-md">
                        {lm.assignedRouteIds.map((rId) => {
                          const cleanName = rId.replace('MTA NYCT_', '');
                          const isRouteSelected = selectedRouteId === rId;
                          return (
                            <button
                              key={rId}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (depotId) onSelectDepot?.(depotId);
                                onSelectRoute?.(isRouteSelected ? 'ALL' : rId);
                              }}
                              title={`View Route ${cleanName} from ${lm.name}`}
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold transition-transform cursor-pointer ${
                                isRouteSelected
                                  ? 'bg-sky-400 text-slate-950 scale-105 shadow-xs'
                                  : 'bg-slate-850 text-slate-200 hover:bg-slate-700 hover:text-white'
                              }`}
                            >
                              {cleanName}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="px-2 py-0.5 bg-slate-950/85 border border-slate-700/70 rounded-md text-[10px] font-medium text-slate-200 whitespace-nowrap backdrop-blur-xs shadow-md">
                    <span>{lm.name}</span>
                    <span className="text-slate-500 mx-1">·</span>
                    <span className="font-mono text-sky-400 tabular-nums">{lm.heightMeters}m</span>
                  </div>
                )}
              </div>
            );
          })}
      </div>

      {/* Compact Floating Route Labels Anchored Above Each 3D MTA Bus */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
        {projectedBuses.map((bus) => {
          if (!bus.visible) return null;
          const isHovered = hoveredVehicleRef === bus.vehicleRef;
          const isHighlighted = bus.isSelected || isHovered;

          return (
            <div
              key={bus.vehicleRef}
              style={{
                transform: `translate3d(${Math.round(bus.screenX)}px, ${Math.round(bus.screenY)}px, 0)`,
                zIndex: bus.isSelected ? 40 : isHovered ? 32 : 20,
              }}
              className="absolute top-0 left-0 -translate-x-1/2 -translate-y-full pb-1 pointer-events-auto flex flex-col items-center"
            >
              {isHighlighted && (
                <div className="mb-1.5 w-64 p-2.5 rounded-md bg-slate-950/95 border border-slate-700 text-left shadow-xl backdrop-blur-md pointer-events-none">
                  <div className="flex items-center justify-between text-xs font-semibold text-white">
                    <span className="flex items-center gap-1.5">
                      <span>
                        {bus.lineName} · #{bus.shortNumber}
                      </span>
                      <span className="px-1 py-0.2 rounded bg-slate-800 border border-slate-700 font-mono text-[9px] text-amber-300">
                        {bus.isArticulated ? '60ft ARTIC' : '40ft STD'}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-sky-400 tabular-nums">
                      {bus.speedMph.toFixed(1)} mph
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-300 truncate">
                    Next: <span className="text-slate-100 font-medium">{bus.nextStopName}</span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                    <span>{bus.presentableDistance}</span>
                    <span>HDG {Math.round(bus.bearing)}°</span>
                  </div>

                  {/* Real-Time Vehicle Load / Occupancy Status Meter */}
                  <div className="mt-2 pt-2 border-t border-slate-800 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: bus.occupancy.colorHex }}
                        />
                        <span className="text-slate-200 font-semibold">Real-Time Load</span>
                      </div>
                      <span
                        className="font-mono text-[10px] font-bold"
                        style={{ color: bus.occupancy.colorHex }}
                      >
                        {bus.occupancy.occupancyPercent !== undefined
                          ? `${bus.occupancy.occupancyPercent}% · ${bus.occupancy.shortCode}`
                          : bus.occupancy.shortCode}
                      </span>
                    </div>

                    <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${bus.occupancy.occupancyPercent ?? 50}%`,
                          backgroundColor: bus.occupancy.colorHex,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span className="truncate pr-1">{bus.occupancy.label}</span>
                      {bus.occupancy.passengerCount !== undefined &&
                        bus.occupancy.passengerCapacity !== undefined && (
                          <span className="font-mono text-slate-300 shrink-0">
                            {bus.occupancy.passengerCount}/{bus.occupancy.passengerCapacity} pax
                          </span>
                        )}
                    </div>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectVehicle(bus.isSelected ? null : bus.vehicleRef);
                }}
                onMouseEnter={() => setHoveredVehicleRef(bus.vehicleRef)}
                onMouseLeave={() => setHoveredVehicleRef(null)}
                title={`MTA ${bus.isArticulated ? '60ft Articulated' : '40ft'} Bus #${bus.shortNumber} (${bus.lineName}) · Load: ${bus.occupancy.label}`}
                className={`group flex items-center gap-1 px-1.5 py-0.5 rounded border transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  bus.isSelected
                    ? 'bg-sky-500 text-slate-950 border-white shadow-lg shadow-sky-500/35 scale-110 font-bold'
                    : 'bg-slate-950/90 text-slate-100 border-slate-700/90 hover:border-sky-400 hover:scale-105 shadow-md backdrop-blur-xs'
                }`}
                style={{
                  borderLeftColor: bus.colorHex,
                  borderLeftWidth: '3px',
                }}
              >
                <span
                  className={`font-mono text-[10px] font-bold tracking-tight whitespace-nowrap ${
                    bus.isSelected ? 'text-slate-950' : 'text-white'
                  }`}
                >
                  {bus.lineName}
                </span>

                {bus.isArticulated && (
                  <span
                    className={`font-mono text-[8px] font-bold px-0.5 rounded leading-tight ${
                      bus.isSelected
                        ? 'bg-slate-950/20 text-slate-950'
                        : 'bg-amber-400/15 text-amber-300'
                    }`}
                  >
                    60&apos;
                  </span>
                )}

                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: bus.occupancy.colorHex }}
                  title={`Occupancy: ${bus.occupancy.label}`}
                />
              </button>

              <div
                aria-hidden="true"
                className={`w-px h-2 ${bus.isSelected ? 'bg-sky-400' : 'bg-slate-500/70'}`}
              />
            </div>
          );
        })}
      </div>

      {/* Real-time 3D GPS User Location Beacon Overlay */}
      {projectedGps && projectedGps.visible && (
        <div
          style={{
            transform: `translate3d(${Math.round(projectedGps.screenX)}px, ${Math.round(projectedGps.screenY)}px, 0)`,
            zIndex: 42,
          }}
          className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 pointer-events-auto"
        >
          <div className="relative flex flex-col items-center">
            <span className="absolute -inset-3 rounded-full bg-sky-400/30 animate-ping pointer-events-none" />
            <span className="absolute -inset-6 rounded-full bg-sky-500/15 animate-pulse pointer-events-none" />

            <div className="relative flex items-center justify-center w-7 h-7 rounded-full bg-sky-500 border-2 border-white shadow-2xl text-slate-950 font-bold">
              <div className="w-2.5 h-2.5 rounded-full bg-white" />
            </div>

            <div className="mt-1 px-2.5 py-0.5 rounded-full bg-slate-950/95 border border-sky-400 text-sky-300 text-[10px] font-mono font-bold shadow-xl whitespace-nowrap flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
              <span>{projectedGps.name || 'Your Location'}</span>
            </div>
          </div>
        </div>
      )}

      {/* 3D Selected Route Origin, Terminus & Transfer Stop Floating Callouts */}
      {activeRouteDef && showStops && projectedRouteStops.length > 0 && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-28">
          {projectedRouteStops.map((st) => {
            if (!st.visible) return null;
            const isOrigin = st.role === 'ORIGIN';
            const isTerminus = st.role === 'TERMINUS';
            const isTransfer = st.role === 'TRANSFER';

            return (
              <div
                key={st.id}
                style={{
                  transform: `translate3d(${Math.round(st.screenX)}px, ${Math.round(st.screenY)}px, 0)`,
                  zIndex: isOrigin || isTerminus ? 44 : isTransfer ? 36 : 32,
                }}
                className="absolute top-0 left-0 -translate-x-1/2 -translate-y-full pb-1.5 pointer-events-auto"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const cam = cameraStateRef.current;
                    const pos = latLngToSceneMeters({ lat: st.lat, lng: st.lon }, NYC_CENTER, SCENE_SCALE);
                    cam.desiredTargetX = pos.x;
                    cam.desiredTargetZ = pos.z;
                    cam.desiredDistance = 210;
                  }}
                  title={`Focus 3D camera on ${st.name} (Stop #${st.code})`}
                  className={`flex flex-col items-center group cursor-pointer transition-transform hover:scale-105 ${
                    isOrigin || isTerminus ? 'scale-100' : 'scale-95'
                  }`}
                >
                  {isOrigin || isTerminus ? (
                    <div
                      className={`px-2.5 py-1 rounded-lg border shadow-xl backdrop-blur-md flex flex-col items-center ${
                        isOrigin
                          ? 'bg-emerald-950/95 border-emerald-400 text-emerald-200 ring-1 ring-emerald-400/50'
                          : 'bg-rose-950/95 border-rose-400 text-rose-200 ring-1 ring-rose-400/50'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-[9px] font-mono font-extrabold tracking-wider uppercase">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isOrigin ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                        />
                        <span>
                          {activeRouteDef.route.shortName}{' '}
                          {isOrigin ? 'ORIGIN TERMINAL' : 'DESTINATION TERMINAL'}
                        </span>
                      </div>
                      <div className="text-[10px] font-bold text-white whitespace-nowrap mt-0.5">
                        {st.name}
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`px-2 py-0.5 rounded-md border shadow-md backdrop-blur-xs flex items-center gap-1.5 ${
                        isTransfer
                          ? 'bg-slate-950/90 border-sky-400/80 text-sky-200'
                          : 'bg-slate-950/80 border-slate-700/80 text-slate-300'
                      }`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: st.routeColorHex }}
                      />
                      <span className="text-[9px] font-semibold whitespace-nowrap">{st.name}</span>
                    </div>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating 3D Active Route Information Banner (Centered above Camera Presets to prevent overlap with RouteColorLegendPanel) */}
      {activeRouteDef && (
        <div className="hidden sm:block absolute bottom-20 lg:bottom-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto max-w-md w-[calc(100vw-2rem)] sm:w-auto">
          <div className="p-3.5 rounded-xl bg-slate-950/90 backdrop-blur-md border border-slate-800 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div
                  className="px-2 py-0.5 rounded text-xs font-mono font-bold text-white shadow-xs"
                  style={{ backgroundColor: `#${activeRouteDef.route.color}` }}
                >
                  {activeRouteDef.route.shortName}
                </div>
                <span className="text-xs font-semibold text-slate-200">
                  {activeRouteDef.route.serviceTier} 3D Corridor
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
              <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                {activeRouteDef.route.description}
              </div>
            )}

            {/* 3D Corridor Quick-Focus Buttons (Origin, Full 3D Corridor, Terminus) */}
            {activeRouteDef.shapePoints.length >= 2 && (
              <div className="mt-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const cam = cameraStateRef.current;
                    const firstPt = activeRouteDef.shapePoints[0];
                    const pos = latLngToSceneMeters(firstPt, NYC_CENTER, SCENE_SCALE);
                    cam.desiredTargetX = pos.x;
                    cam.desiredTargetZ = pos.z;
                    cam.desiredDistance = 215;
                  }}
                  className="flex-1 px-2 py-1 rounded bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-500/50 text-emerald-300 text-[10px] font-semibold transition-colors cursor-pointer truncate"
                  title="Fly 3D camera to Origin Terminal"
                >
                  ● Origin: {activeRouteDef.stops[0]?.name.split('(')[0]?.trim() || 'Start'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const cam = cameraStateRef.current;
                    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
                    for (const pt of activeRouteDef.shapePoints) {
                      const p = latLngToSceneMeters(pt, NYC_CENTER, SCENE_SCALE);
                      if (p.x < minX) minX = p.x;
                      if (p.x > maxX) maxX = p.x;
                      if (p.z < minZ) minZ = p.z;
                      if (p.z > maxZ) maxZ = p.z;
                    }
                    cam.desiredTargetX = (minX + maxX) * 0.5;
                    cam.desiredTargetZ = (minZ + maxZ) * 0.5;
                    const span = Math.max(maxX - minX, maxZ - minZ);
                    cam.desiredDistance = Math.min(Math.max(span * 1.15, 290), 650);
                  }}
                  className="px-2 py-1 rounded bg-sky-950/80 hover:bg-sky-900 border border-sky-500/50 text-sky-300 text-[10px] font-semibold transition-colors cursor-pointer shrink-0"
                  title="Frame Full 3D Route Corridor"
                >
                  Full 3D
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const cam = cameraStateRef.current;
                    const lastPt = activeRouteDef.shapePoints[activeRouteDef.shapePoints.length - 1];
                    const pos = latLngToSceneMeters(lastPt, NYC_CENTER, SCENE_SCALE);
                    cam.desiredTargetX = pos.x;
                    cam.desiredTargetZ = pos.z;
                    cam.desiredDistance = 215;
                  }}
                  className="flex-1 px-2 py-1 rounded bg-rose-950/70 hover:bg-rose-900/80 border border-rose-500/50 text-rose-300 text-[10px] font-semibold transition-colors cursor-pointer truncate"
                  title="Fly 3D camera to Destination Terminal"
                >
                  ● Terminus: {activeRouteDef.stops[activeRouteDef.stops.length - 1]?.name.split('/')[0]?.trim() || 'End'}
                </button>
              </div>
            )}

            <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span>Depot: <strong className="text-amber-300">{activeRouteDef.route.depotId}</strong></span>
              <span>Stops: <strong className="text-sky-300">{activeRouteDef.stops.length}</strong></span>
              <span>Precision: <strong className="text-emerald-400 font-semibold">{activeRouteDef.shapePoints.length} pts</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* Floating 3D Depot Network Route Switcher HUD (When a Depot such as Grand Avenue Depot is selected) */}
      {!activeRouteDef && !hoveredRouteDef && selectedDepot && (
        <div className="hidden sm:block absolute bottom-20 lg:bottom-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto max-w-lg w-[calc(100vw-2rem)] sm:w-auto">
          <div className="p-3 rounded-xl bg-slate-950/92 backdrop-blur-md border border-amber-500/50 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-mono text-[11px] font-extrabold">
                  {selectedDepot.code}
                </span>
                <span className="text-xs font-bold text-white">
                  {selectedDepot.name} · 3D Route Network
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
              {ROUTE_CATALOG.filter((r) => r.route.depotId === selectedDepot.id).map((def) => (
                <button
                  key={def.route.id}
                  type="button"
                  onClick={() => onSelectRoute(def.route.id)}
                  onMouseEnter={() => onHoverRoute?.(def.route.id)}
                  onMouseLeave={() => onHoverRoute?.(null)}
                  title={`${def.route.shortName}: ${def.route.longName}`}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 hover:border-sky-400 text-[11px] font-mono font-bold text-slate-100 transition-all cursor-pointer shadow-xs"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: `#${def.route.color}` }}
                  />
                  <span>{def.route.shortName}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Floating 3D Hovered Route Preview HUD (Centered above Camera Presets) */}
      {!activeRouteDef && hoveredRouteDef && (
        <div className="hidden sm:block absolute bottom-20 lg:bottom-20 left-1/2 -translate-x-1/2 z-30 pointer-events-none max-w-sm w-[calc(100vw-2rem)] sm:w-auto">
          <div className="p-3 rounded-xl bg-slate-950/95 backdrop-blur-md border border-sky-500/60 shadow-2xl">
            <div className="flex items-center gap-2">
              <div
                className="px-2 py-0.5 rounded text-xs font-mono font-bold text-white shadow-xs"
                style={{ backgroundColor: `#${hoveredRouteDef.route.color}` }}
              >
                {hoveredRouteDef.route.shortName}
              </div>
              <span className="text-xs font-semibold text-slate-100">
                {hoveredRouteDef.route.longName}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span>Depot: <strong className="text-amber-300">{hoveredRouteDef.route.depotId}</strong></span>
              <span className="text-emerald-400">{hoveredRouteDef.shapePoints.length} vertices</span>
              <span className="text-sky-400 font-semibold">Click 3D tube to select</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
