import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  compassDegToThreeYaw,
  createMta3DBusModel,
  Mta3DBusHandle,
} from './mtaBus3DFactory';

const SPRITE_SIZE = 144;
const ANGLE_STEP_DEG = 5;

interface StudioBusRenderer {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  bus40: Mta3DBusHandle;
  bus60: Mta3DBusHandle;
  shadowMesh40: THREE.Mesh;
  shadowMesh60: THREE.Mesh;
  selectRingMat: THREE.MeshBasicMaterial;
  selectRingMesh: THREE.Mesh;
  canvas: HTMLCanvasElement;
}

let studioInstance: StudioBusRenderer | null = null;
let webglUnavailable = false;
const spriteDataUrlCache = new Map<string, string>();

function createSoftShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 32, 6, 64, 32, 58);
    grad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
    grad.addColorStop(0.65, 'rgba(2, 6, 23, 0.35)');
    grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getOrCreateStudioRenderer(): StudioBusRenderer | null {
  if (webglUnavailable || typeof document === 'undefined') return null;
  if (studioInstance) return studioInstance;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_SIZE;
    canvas.height = SPRITE_SIZE;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(SPRITE_SIZE, SPRITE_SIZE, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();

    // Studio reflection environment for crisp tinted glass and metallic hubs
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Three-Point Studio Lighting (Key warm, Fill cool, Rim sky highlight)
    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x1e293b, 1.35);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.65);
    keyLight.position.set(10, 18, 12);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimLight.position.set(-12, 10, -10);
    scene.add(rimLight);

    // Orthographic 3/4 street-elevation camera:
    // Screen Up = -Z (North), Screen Right = +X (East), Screen Down = +Z (South)
    const frustum = 6.2;
    const camera = new THREE.OrthographicCamera(
      -frustum,
      frustum,
      frustum,
      -frustum,
      0.1,
      100
    );
    camera.position.set(0, 14.5, 9.6);
    camera.lookAt(0, 0.9, 0);

    const bus40 = createMta3DBusModel({
      lineName: 'MTA',
      isArticulated: false,
      includeGroundRing: false,
      includeHeadlightBeams: true,
      includeOccupancyBeacon: false,
      scale: 1.0,
    });
    bus40.group.visible = false;
    scene.add(bus40.group);

    const bus60 = createMta3DBusModel({
      lineName: 'SBS',
      isArticulated: true,
      includeGroundRing: false,
      includeHeadlightBeams: true,
      includeOccupancyBeacon: false,
      scale: 0.86, // Keeps 60ft articulated coach nicely framed inside the sprite bounds while visibly longer than 40ft
    });
    bus60.group.visible = false;
    scene.add(bus60.group);

    // Grounded contact drop-shadows beneath wheels
    const shadowTex = createSoftShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });

    const shadowGeom40 = new THREE.PlaneGeometry(7.6, 3.8);
    shadowGeom40.rotateX(-Math.PI / 2);
    const shadowMesh40 = new THREE.Mesh(shadowGeom40, shadowMat);
    shadowMesh40.position.y = 0.04;
    shadowMesh40.visible = false;
    scene.add(shadowMesh40);

    const shadowGeom60 = new THREE.PlaneGeometry(9.8, 3.5);
    shadowGeom60.rotateX(-Math.PI / 2);
    const shadowMesh60 = new THREE.Mesh(shadowGeom60, shadowMat);
    shadowMesh60.position.y = 0.04;
    shadowMesh60.visible = false;
    scene.add(shadowMesh60);

    // Selection glow ring under the bus when selected
    const selectRingGeom = new THREE.RingGeometry(4.1, 4.95, 32);
    selectRingGeom.rotateX(-Math.PI / 2);
    const selectRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const selectRingMesh = new THREE.Mesh(selectRingGeom, selectRingMat);
    selectRingMesh.position.y = 0.08;
    selectRingMesh.visible = false;
    scene.add(selectRingMesh);

    studioInstance = {
      renderer,
      scene,
      camera,
      bus40,
      bus60,
      shadowMesh40,
      shadowMesh60,
      selectRingMat,
      selectRingMesh,
      canvas,
    };

    return studioInstance;
  } catch {
    webglUnavailable = true;
    return null;
  }
}

/**
 * Canvas 2D extruded 3D MTA bus renderer used as a graceful fallback if WebGL is unavailable,
 * and also usable directly in 2D software canvas engines.
 */
export function draw2DExtrudedMtaBus(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  compassDeg: number,
  options: {
    isArticulated: boolean;
    isSelected?: boolean;
    scale?: number;
  }
) {
  const { isArticulated, isSelected = false, scale = 1 } = options;
  const rad = ((compassDeg - 90) * Math.PI) / 180; // 0°=N -> -PI/2 (up on canvas), 90°=E -> 0 (right)

  const bodyLen = (isArticulated ? 52 : 36) * scale;
  const bodyWid = 15 * scale;
  const roofLift = 6 * scale;

  ctx.save();
  ctx.translate(cx, cy);

  if (isSelected) {
    ctx.beginPath();
    ctx.arc(0, 0, bodyLen * 0.62, 0, Math.PI * 2);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.5 * scale;
    ctx.stroke();
  }

  // Ground shadow
  ctx.save();
  ctx.translate(2 * scale, 4 * scale);
  ctx.rotate(rad);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.52)';
  ctx.beginPath();
  ctx.roundRect(-bodyLen / 2, -bodyWid / 2, bodyLen, bodyWid, 4 * scale);
  ctx.fill();
  ctx.restore();

  // Forward headlight glow beam
  ctx.save();
  ctx.rotate(rad);
  const beamGrad = ctx.createLinearGradient(bodyLen / 2, 0, bodyLen / 2 + 18 * scale, 0);
  beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
  beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(bodyLen / 2, -bodyWid * 0.35);
  ctx.lineTo(bodyLen / 2 + 18 * scale, -bodyWid * 0.9);
  ctx.lineTo(bodyLen / 2 + 18 * scale, bodyWid * 0.9);
  ctx.lineTo(bodyLen / 2, bodyWid * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Lower MTA Blue Skirt (base chassis)
  ctx.save();
  ctx.rotate(rad);
  ctx.fillStyle = '#0039A6';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.2 * scale;
  ctx.beginPath();
  ctx.roundRect(-bodyLen / 2, -bodyWid / 2, bodyLen, bodyWid, 3.5 * scale);
  ctx.fill();
  ctx.stroke();

  // Gold accent trim
  ctx.strokeStyle = '#FCCC0A';
  ctx.lineWidth = 1.4 * scale;
  ctx.beginPath();
  ctx.moveTo(-bodyLen / 2 + 2 * scale, -bodyWid / 2 + 1.5 * scale);
  ctx.lineTo(bodyLen / 2 - 2 * scale, -bodyWid / 2 + 1.5 * scale);
  ctx.moveTo(-bodyLen / 2 + 2 * scale, bodyWid / 2 - 1.5 * scale);
  ctx.lineTo(bodyLen / 2 - 2 * scale, bodyWid / 2 - 1.5 * scale);
  ctx.stroke();
  ctx.restore();

  // Upper MTA White Roof (shifted upward in screen Y for 3D extrusion feel)
  ctx.save();
  ctx.translate(0, -roofLift);
  ctx.rotate(rad);
  ctx.fillStyle = '#F4F7FB';
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 0.9 * scale;
  ctx.beginPath();
  ctx.roundRect(-bodyLen / 2 + 0.5 * scale, -bodyWid / 2 + 1 * scale, bodyLen - 1 * scale, bodyWid - 2 * scale, 3 * scale);
  ctx.fill();
  ctx.stroke();

  // Rooftop HVAC unit
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(-bodyLen * 0.24, -bodyWid * 0.28, bodyLen * 0.42, bodyWid * 0.56);

  // Articulated accordion bellows band
  if (isArticulated) {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(-bodyLen * 0.12, -bodyWid / 2 + 0.5 * scale, 6.5 * scale, bodyWid - 1 * scale);
  }

  // Dark tinted front windshield + amber LED strip on +X front nose
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(bodyLen / 2 - 5.2 * scale, -bodyWid / 2 + 1.8 * scale, 4.2 * scale, bodyWid - 3.6 * scale);
  ctx.fillStyle = '#FBBF24';
  ctx.fillRect(bodyLen / 2 - 2.4 * scale, -bodyWid / 2 + 3.2 * scale, 1.8 * scale, bodyWid - 6.4 * scale);

  // Twin headlights (+X) & taillights (-X)
  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(bodyLen / 2 - 1 * scale, -bodyWid / 2 + 1.5 * scale, 1.5 * scale, 2.5 * scale);
  ctx.fillRect(bodyLen / 2 - 1 * scale, bodyWid / 2 - 4 * scale, 1.5 * scale, 2.5 * scale);

  ctx.fillStyle = '#EF4444';
  ctx.fillRect(-bodyLen / 2, -bodyWid / 2 + 1.5 * scale, 1.5 * scale, 2.5 * scale);
  ctx.fillRect(-bodyLen / 2, bodyWid / 2 - 4 * scale, 1.5 * scale, 2.5 * scale);

  ctx.restore();
  ctx.restore();
}

function renderFallbackSpriteDataUrl(
  compassDeg: number,
  isArticulated: boolean,
  isSelected: boolean
): string {
  const c = document.createElement('canvas');
  c.width = SPRITE_SIZE;
  c.height = SPRITE_SIZE;
  const ctx = c.getContext('2d');
  if (ctx) {
    draw2DExtrudedMtaBus(ctx, SPRITE_SIZE / 2, SPRITE_SIZE / 2 + 4, compassDeg, {
      isArticulated,
      isSelected,
      scale: 1.55,
    });
  }
  return c.toDataURL('image/png');
}

/**
 * Returns a cached high-DPI 3D-rendered PNG sprite data URL of an authentic NYC MTA bus
 * (40ft Standard or 60ft Articulated) oriented accurately along `relativeCompassDeg`
 * (where 0° = driving up/North on the map, 90° = driving right/East, etc.).
 */
export function getMta3DBusSpriteDataUrl(params: {
  relativeCompassDeg: number;
  isArticulated: boolean;
  isSelected: boolean;
}): string {
  const normalized = ((params.relativeCompassDeg % 360) + 360) % 360;
  const bucketDeg = (Math.round(normalized / ANGLE_STEP_DEG) * ANGLE_STEP_DEG) % 360;
  const cacheKey = `${params.isArticulated ? '60' : '40'}|${bucketDeg}|${params.isSelected ? '1' : '0'}`;

  const cached = spriteDataUrlCache.get(cacheKey);
  if (cached) return cached;

  const studio = getOrCreateStudioRenderer();
  if (!studio) {
    const fallbackUrl = renderFallbackSpriteDataUrl(
      bucketDeg,
      params.isArticulated,
      params.isSelected
    );
    spriteDataUrlCache.set(cacheKey, fallbackUrl);
    return fallbackUrl;
  }

  const yaw = compassDegToThreeYaw(bucketDeg);

  studio.bus40.group.visible = !params.isArticulated;
  studio.bus60.group.visible = params.isArticulated;
  studio.shadowMesh40.visible = !params.isArticulated;
  studio.shadowMesh60.visible = params.isArticulated;

  const activeBus = params.isArticulated ? studio.bus60 : studio.bus40;
  const activeShadow = params.isArticulated ? studio.shadowMesh60 : studio.shadowMesh40;
  activeBus.group.rotation.y = yaw;
  activeShadow.rotation.y = yaw;

  studio.selectRingMesh.visible = params.isSelected;
  if (params.isSelected) {
    const ringScale = params.isArticulated ? 1.12 : 0.92;
    studio.selectRingMesh.scale.setScalar(ringScale);
  }

  if (activeBus.headlightBeamMat) {
    activeBus.headlightBeamMat.opacity = params.isSelected ? 0.44 : 0.3;
  }

  studio.renderer.render(studio.scene, studio.camera);
  const dataUrl = studio.canvas.toDataURL('image/png');
  spriteDataUrlCache.set(cacheKey, dataUrl);
  return dataUrl;
}
