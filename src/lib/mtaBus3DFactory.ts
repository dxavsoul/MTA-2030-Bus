import * as THREE from 'three';
import { SiriMonitoredVehicleJourney } from '../types/transit';

export interface Mta3DBusOptions {
  lineName: string;
  isArticulated: boolean;
  routeColorHex?: string;
  occupancyColorHex?: string;
  includeGroundRing?: boolean;
  includeHeadlightBeams?: boolean;
  includeOccupancyBeacon?: boolean;
  scale?: number;
}

export interface Mta3DBusHandle {
  group: THREE.Group;
  isArticulated: boolean;
  lineName: string;
  bodyMaterials: THREE.MeshStandardMaterial[];
  ringMat: THREE.MeshBasicMaterial | null;
  occBeaconMat: THREE.MeshStandardMaterial | null;
  headlightBeamMat: THREE.MeshBasicMaterial | null;
  setVisualState: (opts: {
    isSelected: boolean;
    matchesFilter: boolean;
    routeColorHex: string;
    occupancyColorHex: string;
    baseScale?: number;
  }) => void;
  dispose: () => void;
}

/**
 * Converts standard compass bearing (0° = North, 90° = East, 180° = South, 270° = West)
 * into Three.js Y-axis rotation (radians) for a bus model whose front nose faces +X.
 */
export function compassDegToThreeYaw(compassDeg: number): number {
  const normalized = ((compassDeg % 360) + 360) % 360;
  return ((90 - normalized) * Math.PI) / 180;
}

/**
 * Shortest-arc angular interpolation (radians) so buses turn smoothly without spinning 350°.
 */
export function lerpAngleRad(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

/**
 * Computes compass bearing (0° = N, 90° = E) from a Three.js scene movement vector (dx, dz).
 */
export function sceneDeltaToCompassDeg(dx: number, dz: number): number {
  const rad = Math.atan2(dx, -dz);
  return ((rad * 180) / Math.PI + 360) % 360;
}

/**
 * Auto-detects whether an MTA bus is a 60ft Articulated coach or 40ft Standard/Electric coach
 * using OperationalMeta.CoachType, SBS route markers, and real NYC MTA articulated fleet series.
 */
export function detectArticulatedCoach(mvj: SiriMonitoredVehicleJourney): boolean {
  const coachType = mvj.Extensions?.OperationalMeta?.CoachType;
  if (coachType) {
    return coachType.toLowerCase().includes('articulated') || coachType.includes('60');
  }

  const lineStr = Array.isArray(mvj.PublishedLineName)
    ? String(mvj.PublishedLineName[0] || '')
    : String(mvj.PublishedLineName || '');
  const lineRef = String(mvj.LineRef || '');
  if (lineStr.includes('+') || lineStr.toUpperCase().includes('SBS') || lineRef.includes('+')) {
    return true;
  }

  // Real-world MTA NYCT / MTA Bus 60ft articulated fleet series (Nova LFSA, New Flyer XD60/XE60)
  const numericRef = parseInt(String(mvj.VehicleRef || '').replace(/\D/g, ''), 10);
  if (!Number.isNaN(numericRef)) {
    if (
      (numericRef >= 1200 && numericRef <= 1299) ||
      (numericRef >= 5200 && numericRef <= 6299)
    ) {
      return true;
    }
  }

  return false;
}

// Cached procedural amber LED route headsign textures keyed by route short name
const ledTextureCache = new Map<string, THREE.CanvasTexture>();

function getAmberLedTexture(lineName: string): THREE.CanvasTexture {
  const clean = (lineName || 'MTA').trim().toUpperCase().slice(0, 6);
  const existing = ledTextureCache.get(clean);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep matte black LED housing
    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle LED dot-matrix backing grid
    ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
    for (let x = 6; x < canvas.width; x += 8) {
      for (let y = 6; y < canvas.height; y += 8) {
        ctx.fillRect(x, y, 3, 3);
      }
    }

    // Glowing amber MTA Luminator LED route text
    ctx.save();
    ctx.font = '900 40px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#F59E0B';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#FBBF24';
    ctx.fillText(clean, canvas.width / 2, canvas.height / 2 + 2);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FEF3C7';
    ctx.fillText(clean, canvas.width / 2, canvas.height / 2 + 2);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  ledTextureCache.set(clean, tex);
  return tex;
}

// Shared reusable wheel geometry (axis along Z so wheel sits on left/right sides of +X bus)
let sharedTireGeom: THREE.CylinderGeometry | null = null;
let sharedRimGeom: THREE.CylinderGeometry | null = null;

function getWheelGeometries(): {
  tireGeom: THREE.CylinderGeometry;
  rimGeom: THREE.CylinderGeometry;
} {
  if (!sharedTireGeom) {
    sharedTireGeom = new THREE.CylinderGeometry(0.46, 0.46, 0.32, 16);
    sharedTireGeom.rotateX(Math.PI / 2);
  }
  if (!sharedRimGeom) {
    sharedRimGeom = new THREE.CylinderGeometry(0.25, 0.25, 0.34, 12);
    sharedRimGeom.rotateX(Math.PI / 2);
  }
  return { tireGeom: sharedTireGeom, rimGeom: sharedRimGeom };
}

/**
 * Creates a rounded extruded cabin block along X (length), Y (height), Z (width)
 * with chamfered transit bodywork edges.
 */
function createRoundedCoachShell(
  length: number,
  height: number,
  width: number,
  bevel = 0.1
): THREE.ExtrudeGeometry {
  const halfL = length / 2 - bevel;
  const halfH = height / 2 - bevel;
  const shape = new THREE.Shape();
  shape.moveTo(-halfL, -halfH);
  shape.lineTo(halfL, -halfH);
  // Subtle aerodynamic front windshield brow slant on +X upper edge
  shape.lineTo(halfL, halfH * 0.48);
  shape.lineTo(halfL - 0.18, halfH);
  shape.lineTo(-halfL, halfH);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.2, width - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    steps: 1,
  });
  geom.center();
  return geom;
}

/**
 * Adds a pair of left/right wheels at a given longitudinal X position, resting flush at y = 0.
 */
function addAxle(
  parent: THREE.Group,
  xPos: number,
  busWidth: number,
  tireMat: THREE.MeshStandardMaterial,
  rimMat: THREE.MeshStandardMaterial
) {
  const { tireGeom, rimGeom } = getWheelGeometries();
  const zOffset = busWidth / 2 - 0.12;

  for (const side of [-1, 1]) {
    const tire = new THREE.Mesh(tireGeom, tireMat);
    tire.position.set(xPos, 0.46, side * zOffset);
    parent.add(tire);

    const rim = new THREE.Mesh(rimGeom, rimMat);
    rim.position.set(xPos, 0.46, side * zOffset);
    parent.add(rim);
  }
}

/**
 * Builds a complete, composite multi-part 3D NYC MTA Bus (40ft Standard or 60ft Articulated)
 * in classic white, MTA blue, and MTA gold livery with glowing amber LED route sign,
 * tinted panoramic windows, headlights, taillights, rooftop HVAC pods, wheels, and
 * ribbed accordion bellows on articulated coaches.
 *
 * Orientation:
 * - Front nose & headlights face +X
 * - Ground contact sits flush at y = 0
 */
export function createMta3DBusModel(options: Mta3DBusOptions): Mta3DBusHandle {
  const {
    lineName,
    isArticulated,
    routeColorHex = '#0EA5E9',
    occupancyColorHex = '#22C55E',
    includeGroundRing = true,
    includeHeadlightBeams = true,
    includeOccupancyBeacon = true,
    scale = 1.0,
  } = options;

  const group = new THREE.Group();
  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const bodyMaterials: THREE.MeshStandardMaterial[] = [];

  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T, isBody = false): T => {
    ownedMaterials.push(m);
    if (isBody && m instanceof THREE.MeshStandardMaterial) {
      bodyMaterials.push(m);
    }
    return m;
  };

  // --- Classic NYC MTA PBR Material Library (calibrated roughness/metalness contrast) ---
  const mtaWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f7fb,
      roughness: 0.36,
      metalness: 0.08,
      emissive: 0x1e293b,
      emissiveIntensity: 0.16,
    }),
    true
  );

  const mtaBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0039a6, // Authentic MTA Blue
      roughness: 0.28,
      metalness: 0.22,
      emissive: 0x002d8a,
      emissiveIntensity: 0.35,
    }),
    true
  );

  const mtaGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfccc0a, // Authentic MTA Gold Accent Stripe
      roughness: 0.3,
      metalness: 0.28,
      emissive: 0xd99b00,
      emissiveIntensity: 0.38,
    }),
    true
  );

  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.72,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.08,
    }),
    true
  );

  const trimBlackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.72,
      metalness: 0.12,
    }),
    true
  );

  const hvacMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8e2ee,
      roughness: 0.56,
      metalness: 0.1,
      emissive: 0x1e293b,
      emissiveIntensity: 0.12,
    }),
    true
  );

  const bellowsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262f3d,
      roughness: 0.85,
      metalness: 0.06,
    }),
    true
  );

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.92,
      metalness: 0.04,
    })
  );

  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.25,
      metalness: 0.85,
    })
  );

  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfefce8,
      emissive: 0xfef08a,
      emissiveIntensity: 2.0,
      roughness: 0.15,
      metalness: 0.1,
    })
  );

  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.1,
    })
  );

  const ledMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: getAmberLedTexture(lineName),
      emissive: 0xf59e0b,
      emissiveMap: getAmberLedTexture(lineName),
      emissiveIntensity: 1.35,
      roughness: 0.22,
      metalness: 0.1,
    })
  );

  const busWidth = 2.4;
  const cabinHeight = 2.25;
  const cabinCenterY = 0.52 + cabinHeight / 2; // Chassis sits cleanly over axles

  // Helper to assemble a coach section (full 40ft bus or front/rear articulated cabin)
  const buildCabinSection = (
    sectionLength: number,
    centerX: number,
    hasFrontEnd: boolean,
    hasRearEnd: boolean
  ) => {
    const secGroup = new THREE.Group();
    secGroup.position.set(centerX, 0, 0);

    // 1. Primary MTA White Upper Body Shell
    const shellGeom = trackGeom(createRoundedCoachShell(sectionLength, cabinHeight, busWidth, 0.1));
    const shellMesh = new THREE.Mesh(shellGeom, mtaWhiteMat);
    shellMesh.position.y = cabinCenterY;
    secGroup.add(shellMesh);

    // 2. Signature MTA Blue Lower Skirt Band
    const blueSkirtGeom = trackGeom(
      new THREE.BoxGeometry(sectionLength + 0.03, 0.72, busWidth + 0.04)
    );
    const blueSkirt = new THREE.Mesh(blueSkirtGeom, mtaBlueMat);
    blueSkirt.position.y = 0.88;
    secGroup.add(blueSkirt);

    // 3. Signature MTA Gold/Yellow Beltline Accent Stripe
    const goldStripeGeom = trackGeom(
      new THREE.BoxGeometry(sectionLength + 0.05, 0.13, busWidth + 0.06)
    );
    const goldStripe = new THREE.Mesh(goldStripeGeom, mtaGoldMat);
    goldStripe.position.y = 1.29;
    secGroup.add(goldStripe);

    // 4. Side Passenger Tinted Window Strip (both flanks)
    const sideWindowLen = Math.max(1.2, sectionLength - (hasFrontEnd ? 0.85 : 0.35) - (hasRearEnd ? 0.55 : 0.25));
    const sideWindowCenterX = (hasFrontEnd ? -0.15 : 0) + (hasRearEnd ? 0.12 : 0);
    const sideWinGeom = trackGeom(new THREE.BoxGeometry(sideWindowLen, 0.84, busWidth + 0.05));
    const sideWin = new THREE.Mesh(sideWinGeom, glassMat);
    sideWin.position.set(sideWindowCenterX, 1.92, 0);
    secGroup.add(sideWin);

    // 5. Window Mullion Pillars (breaks long window band into authentic NYC bus bays)
    const pillarCount = Math.max(2, Math.floor(sideWindowLen / 1.15));
    const pillarGeom = trackGeom(new THREE.BoxGeometry(0.1, 0.86, busWidth + 0.07));
    for (let i = 1; i < pillarCount; i++) {
      const px = sideWindowCenterX - sideWindowLen / 2 + (i * sideWindowLen) / pillarCount;
      const pillar = new THREE.Mesh(pillarGeom, trimBlackMat);
      pillar.position.set(px, 1.92, 0);
      secGroup.add(pillar);
    }

    // 6. Roofline MTA Blue Edge Trim & HVAC Pod
    const hvacLen = Math.max(1.6, sectionLength * 0.54);
    const hvacGeom = trackGeom(new THREE.BoxGeometry(hvacLen, 0.32, 1.56));
    const hvac = new THREE.Mesh(hvacGeom, hvacMat);
    hvac.position.set(hasFrontEnd ? -0.25 : 0, cabinCenterY + cabinHeight / 2 + 0.14, 0);
    secGroup.add(hvac);

    const roofAccentGeom = trackGeom(new THREE.BoxGeometry(sectionLength - 0.3, 0.08, 1.92));
    const roofAccent = new THREE.Mesh(roofAccentGeom, mtaBlueMat);
    roofAccent.position.set(0, cabinCenterY + cabinHeight / 2 + 0.02, 0);
    secGroup.add(roofAccent);

    // 7. Front Fascia (+X): Slanted Windshield, Amber LED Route Sign, Bumper, Mirrors, Headlights
    if (hasFrontEnd) {
      const frontX = sectionLength / 2;

      // Panoramic tinted front windshield
      const windshieldGeom = trackGeom(new THREE.BoxGeometry(0.14, 1.05, busWidth - 0.26));
      const windshield = new THREE.Mesh(windshieldGeom, glassMat);
      windshield.position.set(frontX + 0.01, 1.72, 0);
      windshield.rotation.z = 0.08;
      secGroup.add(windshield);

      // Front black destination sign housing
      const signHousingGeom = trackGeom(new THREE.BoxGeometry(0.16, 0.38, busWidth - 0.38));
      const signHousing = new THREE.Mesh(signHousingGeom, trimBlackMat);
      signHousing.position.set(frontX - 0.04, 2.42, 0);
      secGroup.add(signHousing);

      // Illuminated Amber LED Route Display (facing +X)
      const ledPlaneGeom = trackGeom(new THREE.PlaneGeometry(busWidth - 0.52, 0.28));
      ledPlaneGeom.rotateY(Math.PI / 2);
      const ledPlane = new THREE.Mesh(ledPlaneGeom, ledMat);
      ledPlane.position.set(frontX + 0.055, 2.42, 0);
      secGroup.add(ledPlane);

      // Front Heavy-Duty Black Transit Bumper
      const bumperGeom = trackGeom(new THREE.BoxGeometry(0.24, 0.32, busWidth + 0.06));
      const bumper = new THREE.Mesh(bumperGeom, trimBlackMat);
      bumper.position.set(frontX + 0.06, 0.64, 0);
      secGroup.add(bumper);

      // Twin Warm-White LED Headlights
      const lampGeom = trackGeom(new THREE.BoxGeometry(0.12, 0.2, 0.36));
      for (const side of [-1, 1]) {
        const lamp = new THREE.Mesh(lampGeom, headlightMat);
        lamp.position.set(frontX + 0.05, 0.92, side * (busWidth / 2 - 0.38));
        secGroup.add(lamp);
      }

      // Wing Side Mirrors (instant front silhouette cue)
      const mirrorGeom = trackGeom(new THREE.BoxGeometry(0.22, 0.32, 0.14));
      for (const side of [-1, 1]) {
        const mirror = new THREE.Mesh(mirrorGeom, trimBlackMat);
        mirror.position.set(frontX + 0.16, 1.75, side * (busWidth / 2 + 0.15));
        secGroup.add(mirror);
      }
    }

    // 8. Rear Fascia (-X): Engine Grille, Bumper & Ruby Red LED Taillights
    if (hasRearEnd) {
      const rearX = -sectionLength / 2;

      const rearBumperGeom = trackGeom(new THREE.BoxGeometry(0.2, 0.3, busWidth + 0.04));
      const rearBumper = new THREE.Mesh(rearBumperGeom, trimBlackMat);
      rearBumper.position.set(rearX - 0.05, 0.64, 0);
      secGroup.add(rearBumper);

      const grilleGeom = trackGeom(new THREE.BoxGeometry(0.1, 0.72, busWidth - 0.75));
      const grille = new THREE.Mesh(grilleGeom, trimBlackMat);
      grille.position.set(rearX - 0.02, 1.2, 0);
      secGroup.add(grille);

      // Vertical Ruby-Red LED Taillights
      const tailGeom = trackGeom(new THREE.BoxGeometry(0.12, 0.42, 0.22));
      for (const side of [-1, 1]) {
        const tail = new THREE.Mesh(tailGeom, taillightMat);
        tail.position.set(rearX - 0.04, 1.15, side * (busWidth / 2 - 0.28));
        secGroup.add(tail);
      }
    }

    group.add(secGroup);
  };

  let totalLength = 6.2;
  let frontTipX = 3.1;

  if (isArticulated) {
    // 60ft Articulated MTA Coach (Front cabin + Ribbed Accordion Bellows + Rear cabin + 3 Axles)
    const frontLen = 5.2;
    const bellowsLen = 0.95;
    const rearLen = 3.45;
    totalLength = frontLen + bellowsLen + rearLen; // 9.6 units
    const frontCenterX = (bellowsLen + frontLen) / 2 - 0.85;
    const bellowsCenterX = frontCenterX - frontLen / 2 - bellowsLen / 2;
    const rearCenterX = bellowsCenterX - bellowsLen / 2 - rearLen / 2;
    frontTipX = frontCenterX + frontLen / 2;

    buildCabinSection(frontLen, frontCenterX, true, false);
    buildCabinSection(rearLen, rearCenterX, false, true);

    // Ribbed Dark Accordion Bellows Joint (3 pleated segments for high visual fidelity)
    const pleatGeom = trackGeom(new THREE.BoxGeometry(0.26, cabinHeight - 0.14, busWidth - 0.14));
    for (let i = -1; i <= 1; i++) {
      const pleat = new THREE.Mesh(pleatGeom, bellowsMat);
      pleat.position.set(bellowsCenterX + i * 0.3, cabinCenterY, 0);
      group.add(pleat);
    }
    const coreBellowsGeom = trackGeom(
      new THREE.BoxGeometry(bellowsLen + 0.12, cabinHeight - 0.26, busWidth - 0.28)
    );
    const coreBellows = new THREE.Mesh(coreBellowsGeom, trimBlackMat);
    coreBellows.position.set(bellowsCenterX, cabinCenterY, 0);
    group.add(coreBellows);

    // 3 Axles (Front Steer, Mid Drive, Rear Trailer)
    addAxle(group, frontCenterX + frontLen * 0.28, busWidth, tireMat, rimMat);
    addAxle(group, frontCenterX - frontLen * 0.32, busWidth, tireMat, rimMat);
    addAxle(group, rearCenterX - rearLen * 0.08, busWidth, tireMat, rimMat);
  } else {
    // 40ft Standard / Hybrid / Electric MTA Coach (Single cabin + 2 Axles)
    totalLength = 6.2;
    frontTipX = totalLength / 2;
    buildCabinSection(totalLength, 0, true, true);
    addAxle(group, totalLength * 0.28, busWidth, tireMat, rimMat);
    addAxle(group, -totalLength * 0.28, busWidth, tireMat, rimMat);
  }

  // Forward Translucent Headlight Beam Cone (clearly shows travel direction along +X)
  let headlightBeamMat: THREE.MeshBasicMaterial | null = null;
  if (includeHeadlightBeams) {
    const beamShape = new THREE.Shape();
    beamShape.moveTo(0, -0.85);
    beamShape.lineTo(3.6, -1.95);
    beamShape.lineTo(3.6, 1.95);
    beamShape.lineTo(0, 0.85);
    beamShape.closePath();

    const beamGeom = trackGeom(new THREE.ShapeGeometry(beamShape));
    beamGeom.rotateX(-Math.PI / 2);
    headlightBeamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const beamMesh = new THREE.Mesh(beamGeom, headlightBeamMat);
    beamMesh.position.set(frontTipX + 0.1, 0.14, 0);
    group.add(beamMesh);
  }

  // Optional 3D Real-Time Occupancy Beacon on roof
  let occBeaconMat: THREE.MeshStandardMaterial | null = null;
  if (includeOccupancyBeacon) {
    const beaconGeom = trackGeom(new THREE.CylinderGeometry(0.42, 0.48, 0.28, 12));
    occBeaconMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(occupancyColorHex),
        emissive: new THREE.Color(occupancyColorHex),
        emissiveIntensity: 0.95,
        roughness: 0.2,
        metalness: 0.1,
      })
    );
    const beaconMesh = new THREE.Mesh(beaconGeom, occBeaconMat);
    beaconMesh.position.set(isArticulated ? 1.2 : 0.4, cabinCenterY + cabinHeight / 2 + 0.44, 0);
    group.add(beaconMesh);
  }

  // Optional Ground Selection / Route Halo Ring
  let ringMat: THREE.MeshBasicMaterial | null = null;
  if (includeGroundRing) {
    const ringInner = isArticulated ? 5.2 : 3.6;
    const ringOuter = isArticulated ? 6.2 : 4.5;
    const ringGeom = trackGeom(new THREE.RingGeometry(ringInner, ringOuter, 28));
    ringGeom.rotateX(-Math.PI / 2);
    ringMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(routeColorHex),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    const ringMesh = new THREE.Mesh(ringGeom, ringMat);
    ringMesh.position.y = 0.16;
    group.add(ringMesh);
  }

  if (scale !== 1.0) {
    group.scale.setScalar(scale);
  }

  const setVisualState: Mta3DBusHandle['setVisualState'] = ({
    isSelected,
    matchesFilter,
    routeColorHex: nextRouteHex,
    occupancyColorHex: nextOccHex,
    baseScale = 1.0,
  }) => {
    const finalScale = baseScale * (isSelected ? 1.38 : matchesFilter ? 1.0 : 0.45);
    group.scale.setScalar(finalScale);

    const targetOpacity = matchesFilter ? 1.0 : 0.25;
    for (const mat of bodyMaterials) {
      mat.transparent = !matchesFilter;
      mat.opacity = targetOpacity;
    }

    if (occBeaconMat) {
      occBeaconMat.color.set(nextOccHex);
      occBeaconMat.emissive.set(nextOccHex);
    }
    if (ringMat) {
      ringMat.color.set(isSelected ? 0x38bdf8 : matchesFilter ? nextRouteHex : 0x475569);
      ringMat.opacity = isSelected ? 0.92 : matchesFilter ? 0.58 : 0.18;
    }
    if (headlightBeamMat) {
      headlightBeamMat.opacity = isSelected ? 0.42 : matchesFilter ? 0.22 : 0.04;
    }
  };

  const dispose = () => {
    for (const g of ownedGeometries) g.dispose();
    for (const m of ownedMaterials) m.dispose();
  };

  return {
    group,
    isArticulated,
    lineName,
    bodyMaterials,
    ringMat,
    occBeaconMat,
    headlightBeamMat,
    setVisualState,
    dispose,
  };
}
