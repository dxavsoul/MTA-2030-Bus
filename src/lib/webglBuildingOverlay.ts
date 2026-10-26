import * as THREE from 'three';
import { Building3DFootprint, LatLngPoint } from '../types/transit';

export const GLASS_BUILDING_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vLocalPos;
  varying float vNormalizedHeight;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vLocalPos = position;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    vNormalizedHeight = clamp((position.y + 0.5), 0.0, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const GLASS_BUILDING_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uRimColor;
  uniform float uOpacity;
  uniform float uHeightMeters;

  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vLocalPos;
  varying float vNormalizedHeight;

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);

    float fresnel = pow(1.0 - abs(dot(normal, viewDir)), 2.2);

    float floorCount = max(5.0, uHeightMeters / 4.2);
    float floorBand = smoothstep(0.78, 0.95, fract(vNormalizedHeight * floorCount));

    // Futuristic granulated micro-dot matrix across building facades
    float horizCoord = (abs(normal.x) > 0.5 ? vLocalPos.z : vLocalPos.x) * 3.2;
    float vertCoord = vLocalPos.y * 2.6;
    vec2 cellUv = fract(vec2(horizCoord, vertCoord)) - 0.5;
    float granuleDot = smoothstep(0.28, 0.08, length(cellUv));
    float roofMask = step(0.85, abs(normal.y));
    float facadeGranules = granuleDot * (1.0 - roofMask) * (0.45 + 0.55 * floorBand);

    vec3 lightDir = normalize(vec3(0.45, 0.85, 0.35));
    float diff = max(dot(normal, lightDir), 0.0) * 0.35 + 0.65;

    float streetClearanceAlpha = mix(uOpacity * 0.72, uOpacity * 1.08, vNormalizedHeight);

    vec3 glassColor = mix(
      uBaseColor * diff,
      uRimColor,
      clamp(fresnel * 0.68 + floorBand * 0.16 + facadeGranules * 0.42, 0.0, 1.0)
    );
    float finalAlpha = clamp(
      streetClearanceAlpha + fresnel * 0.22 + facadeGranules * 0.20,
      0.12,
      0.90
    );

    gl_FragColor = vec4(glassColor, finalAlpha);
  }
`;

export const GRANULATED_POINT_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  varying vec3 vColor;
  varying float vPulse;

  uniform float uTime;
  uniform float uPixelRatio;

  void main() {
    vColor = color;
    vPulse = 0.62 + 0.38 * sin(uTime * 2.2 + aPhase + position.y * 0.45);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(55.0, -mvPosition.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (330.0 / dist), 1.6, 10.5);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const GRANULATED_POINT_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vPulse;
  uniform float uOpacity;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Bright hot center granule + soft holographic outer halo
    float core = smoothstep(0.22, 0.0, d);
    float halo = smoothstep(0.5, 0.08, d);
    vec3 finalColor = mix(vColor, vec3(1.0, 1.0, 1.0), core * 0.65);
    float alpha = halo * vPulse * uOpacity;

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

export function createFuturisticGranulatedPointMaterial(
  pixelRatio = 1.5,
  opacity = 0.92
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uOpacity: { value: opacity },
    },
    vertexShader: GRANULATED_POINT_VERTEX_SHADER,
    fragmentShader: GRANULATED_POINT_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
  });
}

export function createGlassBuildingShaderMaterial(
  opacity = 0.45,
  isLandmark = false,
  heightMeters = 120
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: {
        value: new THREE.Color(isLandmark ? '#38BDF8' : '#334155'),
      },
      uRimColor: {
        value: new THREE.Color(isLandmark ? '#BAE6FD' : '#7DD3FC'),
      },
      uOpacity: { value: opacity },
      uHeightMeters: { value: heightMeters },
    },
    vertexShader: GLASS_BUILDING_VERTEX_SHADER,
    fragmentShader: GLASS_BUILDING_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function latLngToSceneMeters(
  point: LatLngPoint,
  anchor: LatLngPoint,
  scaleFactor = 1.0
): { x: number; z: number } {
  const metersPerDegLat = 111132.92;
  const metersPerDegLng = 111412.84 * Math.cos((anchor.lat * Math.PI) / 180);

  const eastMeters = (point.lng - anchor.lng) * metersPerDegLng * scaleFactor;
  const northMeters = (point.lat - anchor.lat) * metersPerDegLat * scaleFactor;

  return {
    x: eastMeters,
    z: -northMeters,
  };
}

export function createGoogleMapsTransparentBuildingOverlay(options: {
  map: google.maps.Map;
  anchor: LatLngPoint;
  buildings: Building3DFootprint[];
  initialOpacity: number;
}): {
  overlay: google.maps.WebGLOverlayView | null;
  setBuildingOpacity: (opacity: number) => void;
  dispose: () => void;
} {
  let overlay: google.maps.WebGLOverlayView | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let currentOpacity = options.initialOpacity;
  let isDisposed = false;
  let isAttached = false;
  let renderingTypeListener: google.maps.MapsEventListener | null = null;
  const shaderMaterials: THREE.ShaderMaterial[] = [];

  const attachVectorOverlayIfSupported = () => {
    if (isDisposed || isAttached) return;
    const renderingType =
      typeof options.map.getRenderingType === 'function'
        ? options.map.getRenderingType()
        : undefined;
    if (renderingType !== 'VECTOR') {
      return;
    }

    overlay = new google.maps.WebGLOverlayView();

    overlay.onAdd = () => {
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera();

      const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
      scene.add(ambientLight);

      const dirLight = new THREE.DirectionalLight(0xbae6fd, 0.9);
      dirLight.position.set(300, 900, 400);
      scene.add(dirLight);

      const buildingsGroup = new THREE.Group();
      for (const b of options.buildings) {
        const pos = latLngToSceneMeters({ lat: b.lat, lng: b.lng }, options.anchor, 1.0);
        const geom = new THREE.BoxGeometry(b.widthMeters, b.heightMeters, b.depthMeters);
        geom.translate(0, b.heightMeters / 2, 0);

        const mat = createGlassBuildingShaderMaterial(
          currentOpacity,
          Boolean(b.isLandmark),
          b.heightMeters
        );
        shaderMaterials.push(mat);

        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.set(pos.x, 0, pos.z);
        mesh.rotation.y = (b.rotationDeg * Math.PI) / 180;
        buildingsGroup.add(mesh);

        const edges = new THREE.EdgesGeometry(geom);
        const lineMat = new THREE.LineBasicMaterial({
          color: b.isLandmark ? 0x38bdf8 : 0x64748b,
          transparent: true,
          opacity: Math.min(0.65, currentOpacity + 0.12),
        });
        const wireframe = new THREE.LineSegments(edges, lineMat);
        wireframe.position.copy(mesh.position);
        wireframe.rotation.copy(mesh.rotation);
        buildingsGroup.add(wireframe);
      }

      buildingsGroup.rotation.x = Math.PI / 2;
      scene.add(buildingsGroup);
    };

    overlay.onContextRestored = ({ gl }: { gl: WebGLRenderingContext }) => {
      if (gl.canvas && 'style' in gl.canvas) {
        (gl.canvas as HTMLCanvasElement).style.pointerEvents = 'none';
      }
      renderer = new THREE.WebGLRenderer({
        canvas: gl.canvas,
        context: gl,
        ...gl.getContextAttributes(),
      });
      renderer.autoClear = false;
    };

    overlay.onDraw = ({
      transformer,
    }: {
      gl: WebGLRenderingContext;
      transformer: google.maps.CoordinateTransformer;
    }) => {
      if (!scene || !camera || !renderer || !overlay) return;

      const matrix = transformer.fromLatLngAltitude({
        lat: options.anchor.lat,
        lng: options.anchor.lng,
        altitude: 0,
      });
      camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix);

      overlay.requestRedraw();
      renderer.render(scene, camera);
      renderer.resetState();
    };

    overlay.onRemove = () => {
      shaderMaterials.forEach((m) => m.dispose());
      shaderMaterials.length = 0;
      scene = null;
      camera = null;
      renderer = null;
    };

    overlay.setMap(options.map);
    isAttached = true;
  };

  attachVectorOverlayIfSupported();
  if (!isAttached && typeof options.map.addListener === 'function') {
    renderingTypeListener = options.map.addListener('renderingtype_changed', () => {
      attachVectorOverlayIfSupported();
    });
  }

  return {
    overlay,
    setBuildingOpacity: (nextOpacity: number) => {
      currentOpacity = nextOpacity;
      for (const mat of shaderMaterials) {
        mat.uniforms.uOpacity.value = nextOpacity;
      }
      if (overlay && isAttached) {
        overlay.requestRedraw();
      }
    },
    dispose: () => {
      isDisposed = true;
      if (renderingTypeListener) {
        renderingTypeListener.remove();
        renderingTypeListener = null;
      }
      if (overlay && isAttached) {
        overlay.setMap(null);
      }
      overlay = null;
      isAttached = false;
    },
  };
}

export const BLUEPRINT_PROJECT_STRUCTURE = `metroglass-nyc/
├── .env.example                       # Secure API key templates (MTA_API_KEY, NEXT_PUBLIC_GOOGLE_MAPS_KEY)
├── server.ts                          # Express server & proxy for SIRI v2.0 & OneBusAway REST APIs
├── src/
│   ├── types/
│   │   └── transit.ts                 # TypeScript contracts for SIRI VehicleMonitoring & OneBusAway
│   ├── services/
│   │   ├── siriApi.ts                 # SIRI VehicleMonitoring & MonitoredVehicleJourney fetch utilities
│   │   └── oneBusAwayApi.ts           # OneBusAway stops-for-route, schedule-for-route & polyline decoder
│   ├── lib/
│   │   └── webglBuildingOverlay.ts    # Google Maps WebGLOverlayView + GLSL 45% Glass Building Shader
│   ├── data/
│   │   └── nycMtaCache.ts             # All Queens & Brooklyn Depots + Corridor Geometry
│   └── components/
│       ├── map/
│       │   ├── NYC3DCityscapeCanvas.tsx      # 60fps Three.js WebGL 3D NYC Cache & Raycast Engine
│       │   └── GoogleMapsWebGLCanvas.tsx     # @vis.gl/react-google-maps + WebGLOverlayView Wrapper
│       ├── panels/
│       │   ├── DepotCommandPanel.tsx         # Queens & Brooklyn Depot Command Hub + Roster
│       │   ├── BusJourneyInspector.tsx       # Isolated bus MonitoredVehicleJourney & adherence timeline
│       │   └── SiriBlueprintModal.tsx        # Live SIRI JSON payload inspector & WebGL shader viewer
│       └── App.tsx                    # Real-time SWR 10s polling orchestrator & 3D HUD controls`;

export const BLUEPRINT_WEBGL_OVERLAY_CODE = `// Google Maps WebGLOverlayView + Three.js 45% Transparent 3D Building Shader
import * as THREE from 'three';

export function initTransparentNYCBuildingsOverlay(
  map: google.maps.Map,
  anchor = { lat: 40.7320, lng: -73.9350 },
  buildingOpacity = 0.45 // 40-50% glass-like transparency
) {
  const webglOverlay = new google.maps.WebGLOverlayView();
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let renderer: THREE.WebGLRenderer;

  webglOverlay.onAdd = () => {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera();

    const glassShaderMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uBaseColor: { value: new THREE.Color('#334155') },
        uRimColor: { value: new THREE.Color('#7DD3FC') },
        uOpacity: { value: buildingOpacity },
      },
      vertexShader: \`
        varying vec3 vNormal;
        varying vec3 vViewPosition;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vViewPosition = -mvPosition.xyz;
          gl_Position = projectionMatrix * mvPosition;
        }
      \`,
      fragmentShader: \`
        uniform vec3 uBaseColor;
        uniform vec3 uRimColor;
        uniform float uOpacity;
        varying vec3 vNormal;
        varying vec3 vViewPosition;
        void main() {
          float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.2);
          vec3 color = mix(uBaseColor, uRimColor, fresnel * 0.65);
          gl_FragColor = vec4(color, clamp(uOpacity + fresnel * 0.15, 0.15, 0.85));
        }
      \`,
      transparent: true,
      depthWrite: false, // Street-level routes and buses behind buildings remain visible
      side: THREE.DoubleSide,
    });
  };

  webglOverlay.onContextRestored = ({ gl }: { gl: WebGLRenderingContext }) => {
    renderer = new THREE.WebGLRenderer({
      canvas: gl.canvas,
      context: gl,
      ...gl.getContextAttributes(),
    });
    renderer.autoClear = false;
  };

  webglOverlay.onDraw = ({ transformer }: { gl: WebGLRenderingContext; transformer: google.maps.CoordinateTransformer }) => {
    const matrix = transformer.fromLatLngAltitude({
      lat: anchor.lat,
      lng: anchor.lng,
      altitude: 0,
    });
    camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix);
    webglOverlay.requestRedraw();
    renderer.render(scene, camera);
    renderer.resetState();
  };

  webglOverlay.setMap(map);
  return webglOverlay;
}`;

export const BLUEPRINT_SIRI_API_CODE = `// Server-Side & Route Handler MTA SIRI v2.0 API Utilities
// Reads API key securely from process.env.MTA_API_KEY (never hardcoded)

const MTA_SIRI_VM_ENDPOINT = 'https://bustime.mta.info/api/siri/vehicle-monitoring.json';

export async function fetchMtaSiriVehicleMonitoringServer(params: {
  lineRef?: string;
  vehicleRef?: string;
}) {
  const apiKey = process.env.MTA_API_KEY || process.env.NEXT_PUBLIC_MTA_API_KEY;
  if (!apiKey) {
    throw new Error('Missing process.env.MTA_API_KEY in environment');
  }

  const searchParams = new URLSearchParams({
    key: apiKey,
    version: '2',
    VehicleMonitoringDetailLevel: 'calls',
  });
  if (params.lineRef) searchParams.set('LineRef', params.lineRef);
  if (params.vehicleRef) searchParams.set('VehicleRef', params.vehicleRef);

  const res = await fetch(\`\${MTA_SIRI_VM_ENDPOINT}?\${searchParams.toString()}\`, {
    headers: { Accept: 'application/json' },
    next: { revalidate: 10 },
  });

  if (!res.ok) {
    throw new Error(\`MTA SIRI error: \${res.status}\`);
  }
  return res.json();
}`;
