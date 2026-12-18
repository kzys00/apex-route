import * as THREE from 'three';
import { normalizeKartConfig } from './kartConfig';
import {
  createCarbonFiberTexture,
  createContactShadowTexture,
  createMetallicFlakeTexture,
  createTireTreadTexture,
} from './textures';
import type { KartConfig, KartTireId } from './types';

let sharedShadowTex: THREE.CanvasTexture | null = null;
let sharedCarbonTex: THREE.CanvasTexture | null = null;
let sharedFlakeTex: THREE.CanvasTexture | null = null;
const sharedTreadTex = new Map<KartTireId, THREE.CanvasTexture>();

function getShadowTex(): THREE.CanvasTexture {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  return sharedShadowTex;
}
function getCarbonTex(): THREE.CanvasTexture {
  if (!sharedCarbonTex) sharedCarbonTex = createCarbonFiberTexture(4);
  return sharedCarbonTex;
}
function getFlakeTex(): THREE.CanvasTexture {
  if (!sharedFlakeTex) sharedFlakeTex = createMetallicFlakeTexture(2);
  return sharedFlakeTex;
}
function getTreadTex(tireId: KartTireId): THREE.CanvasTexture {
  let t = sharedTreadTex.get(tireId);
  if (!t) {
    t = createTireTreadTexture(tireId, 4);
    sharedTreadTex.set(tireId, t);
  }
  return t;
}

export interface KartMeshHandles {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  chassisMount: THREE.Group;
  wheelsMount: THREE.Group;
  gliderMount: THREE.Group;
  frontLeftPivot: THREE.Group;
  frontRightPivot: THREE.Group;
  wheels: THREE.Mesh[];
  flameLeft: THREE.Mesh;
  flameRight: THREE.Mesh;
  sparkLeft: THREE.Mesh;
  sparkRight: THREE.Mesh;
  smokePuffs: THREE.Mesh[];
  updateVisuals: (params: {
    steerAngle: number;
    wheelSpinRad: number;
    driftDir: -1 | 0 | 1;
    driftTier: 0 | 1 | 2 | 3;
    isBoosted: boolean;
    isStar?: boolean;
    isShrunk: boolean;
    spinAngle: number;
    dt: number;
  }) => void;
}

/**
 * Build a detailed multi-part 3D Kart matching Frame (5 types), Tire (5 types), Glider (4 types), and Paint.
 * Facing +Z locally so yaw = Math.atan2(tx, tz) aligns cleanly along track tangents.
 */
export function buildKartMesh(
  rawKart: KartConfig,
  castShadow = true,
  options?: { showroomGlider?: boolean }
): KartMeshHandles {
  const kart = normalizeKartConfig(rawKart);
  const showroomGlider = options?.showroomGlider ?? false;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const chassisMount = new THREE.Group();
  const wheelsMount = new THREE.Group();
  const gliderMount = new THREE.Group();

  root.add(bodyGroup);
  bodyGroup.add(chassisMount, wheelsMount, gliderMount);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: kart.color,
    roughness: 0.22,
    metalness: 0.55,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    bumpMap: getFlakeTex(),
    bumpScale: 0.008,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: kart.accentColor,
    roughness: 0.28,
    metalness: 0.35,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: getCarbonTex(),
    roughness: 0.42,
    metalness: 0.3,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.16,
    metalness: 0.92,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.72,
    metalness: 0.15,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: '#f8fafc',
    roughness: 0.18,
    metalness: 0.15,
    clearcoat: 0.85,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: '#020617',
    roughness: 0.08,
    metalness: 0.9,
  });

  // Ground contact shadow plane
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 3.3),
    new THREE.MeshBasicMaterial({
      map: getShadowTex(),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  // Chassis base floor
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.12, 2.24), carbonMat);
  floor.position.set(0, 0.24, 0);
  floor.castShadow = castShadow;
  chassisMount.add(floor);

  // 1. Frame Geometry (5 distinct silhouettes)
  if (kart.bodyId === 'standard') {
    const mainHull = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.28, 1.88), paintMat);
    mainHull.position.set(0, 0.4, 0.05);
    mainHull.castShadow = castShadow;
    chassisMount.add(mainHull);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.56), accentMat);
    nose.position.set(0, 0.36, 1.06);
    nose.rotation.x = 0.18;
    chassisMount.add(nose);

    const sidePodL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 1.08), accentMat);
    sidePodL.position.set(-0.65, 0.36, -0.05);
    const sidePodR = sidePodL.clone();
    sidePodR.position.x = 0.65;
    chassisMount.add(sidePodL, sidePodR);
  } else if (kart.bodyId === 'coupe') {
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.26, 2.28), paintMat);
    lowerBody.position.set(0, 0.38, 0.06);
    lowerBody.castShadow = castShadow;
    chassisMount.add(lowerBody);

    const hoodSlope = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.16, 0.85), paintMat);
    hoodSlope.position.set(0, 0.46, 0.72);
    hoodSlope.rotation.x = 0.16;
    chassisMount.add(hoodSlope);

    const racingStripe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 2.26), accentMat);
    racingStripe.position.set(0, 0.44, 0.06);
    chassisMount.add(racingStripe);

    const frontLip = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.34), carbonMat);
    frontLip.position.set(0, 0.24, 1.24);
    chassisMount.add(frontLip);

    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.12, 0.28), accentMat);
    spoiler.position.set(0, 0.7, -1.04);
    spoiler.rotation.x = -0.22;
    chassisMount.add(spoiler);
  } else if (kart.bodyId === 'buggy') {
    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.32, 1.95), paintMat);
    tub.position.set(0, 0.46, 0);
    tub.castShadow = castShadow;
    chassisMount.add(tub);

    const skidPlate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 0.6), chromeMat);
    skidPlate.position.set(0, 0.32, 1.05);
    skidPlate.rotation.x = -0.35;
    chassisMount.add(skidPlate);

    const cagePillarGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.75, 8);
    const cpL = new THREE.Mesh(cagePillarGeo, accentMat);
    cpL.position.set(-0.44, 0.85, -0.32);
    cpL.rotation.x = 0.25;
    const cpR = cpL.clone();
    cpR.position.x = 0.44;
    const roofBar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.62), carbonMat);
    roofBar.position.set(0, 1.22, -0.18);
    chassisMount.add(cpL, cpR, roofBar);

    const fogMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    const fogL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 10), fogMat);
    fogL.rotation.x = Math.PI / 2;
    fogL.position.set(-0.24, 1.26, 0.14);
    const fogR = fogL.clone();
    fogR.position.x = 0.24;
    chassisMount.add(fogL, fogR);
  } else if (kart.bodyId === 'formula') {
    const monocoque = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 2.25), paintMat);
    monocoque.position.set(0, 0.35, 0.08);
    monocoque.castShadow = castShadow;
    chassisMount.add(monocoque);

    const sidePodF1L = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 1.1), paintMat);
    sidePodF1L.position.set(-0.54, 0.34, -0.12);
    const sidePodF1R = sidePodF1L.clone();
    sidePodF1R.position.x = 0.54;
    chassisMount.add(sidePodF1L, sidePodF1R);

    const noseCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 8), accentMat);
    noseCone.rotation.x = Math.PI / 2;
    noseCone.position.set(0, 0.32, 1.32);
    chassisMount.add(noseCone);

    const frontWing = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.06, 0.34), carbonMat);
    frontWing.position.set(0, 0.21, 1.38);
    chassisMount.add(frontWing);

    const rearWing = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.07, 0.38), carbonMat);
    rearWing.position.set(0, 0.94, -0.98);
    rearWing.rotation.x = -0.14;
    chassisMount.add(rearWing);

    const pylonGeo = new THREE.BoxGeometry(0.06, 0.48, 0.16);
    const pylonL = new THREE.Mesh(pylonGeo, accentMat);
    pylonL.position.set(-0.36, 0.7, -0.94);
    const pylonR = pylonL.clone();
    pylonR.position.x = 0.36;
    chassisMount.add(pylonL, pylonR);
  } else {
    const railGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.2, 10);
    railGeo.rotateX(Math.PI / 2);
    const railL = new THREE.Mesh(railGeo, paintMat);
    railL.position.set(-0.48, 0.36, 0);
    const railR = railL.clone();
    railR.position.x = 0.48;
    chassisMount.add(railL, railR);

    const frontBumper = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 8, 18, Math.PI), chromeMat);
    frontBumper.rotation.x = Math.PI / 2;
    frontBumper.position.set(0, 0.34, 0.98);
    chassisMount.add(frontBumper);

    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.22, 0.76), paintMat);
    cowl.position.set(0, 0.44, 0.52);
    chassisMount.add(cowl);

    const rollBar = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 8, 16, Math.PI), chromeMat);
    rollBar.position.set(0, 0.62, -0.46);
    chassisMount.add(rollBar);
  }

  // Driver seat + torso + helmet + visor
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.45, 0.16), darkMat);
  seat.position.set(0, 0.58, -0.35);
  chassisMount.add(seat);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.42, 10), accentMat);
  torso.position.set(0, 0.66, -0.12);
  chassisMount.add(torso);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), helmetMat);
  helmet.position.set(0, 1.0, -0.08);
  helmet.castShadow = castShadow;
  chassisMount.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.22), visorMat);
  visor.position.set(0, 1.01, 0.08);
  chassisMount.add(visor);

  // Steering wheel
  const steeringRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 8, 14), darkMat);
  steeringRing.position.set(0, 0.72, 0.34);
  steeringRing.rotation.x = -0.45;
  chassisMount.add(steeringRing);

  // Twin chrome exhaust pipes
  const pipeGeo = new THREE.CylinderGeometry(0.075, 0.09, 0.48, 10);
  pipeGeo.rotateX(Math.PI / 2);
  const pipeL = new THREE.Mesh(pipeGeo, chromeMat);
  pipeL.position.set(-0.28, 0.48, -1.08);
  const pipeR = pipeL.clone();
  pipeR.position.x = 0.28;
  chassisMount.add(pipeL, pipeR);

  // 2. Glider Geometry
  const gliderScale = showroomGlider ? 1.0 : 0.72;
  const gliderY = showroomGlider ? 1.48 : 1.02;
  const gliderZ = showroomGlider ? -0.78 : -0.96;

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.78, 8), chromeMat);
  mast.position.set(0, gliderY - 0.38, gliderZ + 0.08);
  mast.rotation.x = -0.25;
  gliderMount.add(mast);

  if (kart.gliderId === 'super') {
    const wingCenter = new THREE.Mesh(new THREE.BoxGeometry(1.65 * gliderScale, 0.06, 0.62 * gliderScale), paintMat);
    wingCenter.position.set(0, gliderY, gliderZ);
    wingCenter.rotation.x = -0.14;
    const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(0.55 * gliderScale, 0.06, 0.56 * gliderScale), accentMat);
    wingTipL.position.set(-0.98 * gliderScale, gliderY - 0.08, gliderZ - 0.05);
    wingTipL.rotation.z = 0.28;
    const wingTipR = wingTipL.clone();
    wingTipR.position.x = 0.98 * gliderScale;
    wingTipR.rotation.z = -0.28;
    gliderMount.add(wingCenter, wingTipL, wingTipR);
  } else if (kart.gliderId === 'parafoil') {
    const arch = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15 * gliderScale, 1.15 * gliderScale, 0.78 * gliderScale, 18, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
      new THREE.MeshStandardMaterial({ color: kart.accentColor, side: THREE.DoubleSide, roughness: 0.55 })
    );
    arch.rotation.z = Math.PI / 2;
    arch.rotation.y = Math.PI / 2;
    arch.position.set(0, gliderY - 0.36, gliderZ);
    gliderMount.add(arch);
  } else if (kart.gliderId === 'kite') {
    const delta = new THREE.Mesh(
      new THREE.ConeGeometry(1.05 * gliderScale, 0.95 * gliderScale, 3),
      accentMat
    );
    delta.scale.set(1.25, 0.09, 1.0);
    delta.rotation.x = Math.PI * 0.45;
    delta.position.set(0, gliderY, gliderZ);
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.95 * gliderScale), carbonMat);
    spine.position.set(0, gliderY, gliderZ);
    gliderMount.add(delta, spine);
  } else {
    const mainSpan = new THREE.Mesh(new THREE.BoxGeometry(2.1 * gliderScale, 0.055, 0.52 * gliderScale), carbonMat);
    mainSpan.position.set(0, gliderY, gliderZ);
    mainSpan.rotation.x = -0.18;
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34 * gliderScale, 0.48 * gliderScale), paintMat);
    finL.position.set(-1.02 * gliderScale, gliderY + 0.14, gliderZ - 0.05);
    const finR = finL.clone();
    finR.position.x = 1.02 * gliderScale;
    const centerGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.55 * gliderScale, 0.07, 0.12),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    centerGlow.position.set(0, gliderY, gliderZ - 0.24 * gliderScale);
    gliderMount.add(mainSpan, finL, finR, centerGlow);
  }

  // Cyan-blue + white boost afterburner flames
  const outerFlameGeo = new THREE.ConeGeometry(0.16, 0.95, 10);
  outerFlameGeo.rotateX(-Math.PI / 2);
  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.9,
  });
  const coreFlameGeo = new THREE.ConeGeometry(0.08, 0.62, 8);
  coreFlameGeo.rotateX(-Math.PI / 2);
  const coreFlameMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  const flameLeft = new THREE.Mesh(outerFlameGeo, outerFlameMat);
  flameLeft.add(new THREE.Mesh(coreFlameGeo, coreFlameMat));
  flameLeft.position.set(-0.28, 0.48, -1.65);
  flameLeft.visible = false;

  const flameRight = flameLeft.clone();
  flameRight.position.x = 0.28;
  bodyGroup.add(flameLeft, flameRight);

  // 3-Stage Drift Sparks near rear tires
  const sparkGeo = new THREE.OctahedronGeometry(0.2, 0);
  const sparkMatL = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  const sparkMatR = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  const sparkLeft = new THREE.Mesh(sparkGeo, sparkMatL);
  sparkLeft.position.set(-0.86, 0.22, -0.84);
  sparkLeft.visible = false;
  const sparkRight = new THREE.Mesh(sparkGeo, sparkMatR);
  sparkRight.position.set(0.86, 0.22, -0.84);
  sparkRight.visible = false;
  bodyGroup.add(sparkLeft, sparkRight);

  // Drift Tire Smoke Puffs pool
  const smokeGeo = new THREE.SphereGeometry(0.22, 8, 6);
  const smokePuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const sMat = new THREE.MeshBasicMaterial({
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(smokeGeo, sMat);
    puff.visible = false;
    bodyGroup.add(puff);
    smokePuffs.push(puff);
  }

  // 3. Wheels according to 5 Tire Types
  const tireSpecs: Record<KartTireId, { r: number; w: number; rimColor: string }> = {
    normal: { r: 0.29, w: 0.26, rimColor: '#cbd5e1' },
    slick: { r: 0.27, w: 0.34, rimColor: kart.accentColor },
    wild: { r: 0.37, w: 0.38, rimColor: '#f59e0b' },
    roller: { r: 0.22, w: 0.24, rimColor: '#38bdf8' },
    offroad: { r: 0.34, w: 0.34, rimColor: '#94a3b8' },
  };
  const ts = tireSpecs[kart.tireId];

  const rubberMat = new THREE.MeshStandardMaterial({
    color: kart.tireId === 'wild' || kart.tireId === 'offroad' ? '#1e242d' : '#111827',
    roughness: kart.tireId === 'slick' ? 0.55 : 0.88,
    metalness: 0.08,
    bumpMap: getTreadTex(kart.tireId),
    bumpScale: kart.tireId === 'slick' ? 0.008 : 0.035,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: ts.rimColor,
    roughness: 0.2,
    metalness: 0.88,
  });

  const makeWheel = () => {
    const tireGeo = new THREE.CylinderGeometry(ts.r, ts.r, ts.w, 18);
    tireGeo.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, rubberMat);
    tire.castShadow = castShadow;

    const rimGeo = new THREE.CylinderGeometry(ts.r * 0.56, ts.r * 0.56, ts.w + 0.02, 12);
    rimGeo.rotateZ(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    tire.add(rim);
    return tire;
  };

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-0.78, ts.r, 0.72);
  const wFL = makeWheel();
  frontLeftPivot.add(wFL);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(0.78, ts.r, 0.72);
  const wFR = makeWheel();
  frontRightPivot.add(wFR);

  const wRL = makeWheel();
  wRL.position.set(-0.82, ts.r, -0.74);
  const wRR = makeWheel();
  wRR.position.set(0.82, ts.r, -0.74);

  wheelsMount.add(frontLeftPivot, frontRightPivot, wRL, wRR);
  const wheels = [wFL, wFR, wRL, wRR];

  let currentScale = 1;
  let animPhase = 0;

  const updateVisuals: KartMeshHandles['updateVisuals'] = ({
    steerAngle,
    wheelSpinRad,
    driftDir,
    driftTier,
    isBoosted,
    isStar = false,
    isShrunk,
    spinAngle,
    dt,
  }) => {
    animPhase += dt;
    frontLeftPivot.rotation.y = steerAngle;
    frontRightPivot.rotation.y = steerAngle;
    for (const w of wheels) {
      w.rotation.x = wheelSpinRad;
    }

    const targetDriftYaw = driftDir * 0.25 + spinAngle;
    bodyGroup.rotation.y += (targetDriftYaw - bodyGroup.rotation.y) * Math.min(1, 14 * dt);

    const targetScale = isShrunk ? 0.56 : 1.0;
    currentScale += (targetScale - currentScale) * Math.min(1, 10 * dt);
    root.scale.setScalar(currentScale);

    if (isStar) {
      paintMat.emissive.setHSL((animPhase * 2.4) % 1, 0.95, 0.5);
      paintMat.emissiveIntensity = 0.85;
    } else if (paintMat.emissiveIntensity > 0) {
      paintMat.emissive.setHex(0x000000);
      paintMat.emissiveIntensity = 0;
    }

    flameLeft.visible = isBoosted || isStar;
    flameRight.visible = isBoosted || isStar;
    if (isBoosted || isStar) {
      const flick = 0.85 + Math.random() * 0.55;
      flameLeft.scale.set(1, 1, flick);
      flameRight.scale.set(1, 1, flick);
    }

    const showSparks = driftDir !== 0 && driftTier > 0;
    sparkLeft.visible = showSparks;
    sparkRight.visible = showSparks;
    if (showSparks) {
      const col = driftTier === 3 ? '#c084fc' : driftTier === 2 ? '#f97316' : '#38bdf8';
      (sparkLeft.material as THREE.MeshBasicMaterial).color.set(col);
      (sparkRight.material as THREE.MeshBasicMaterial).color.set(col);
      const baseScale = driftTier === 3 ? 1.35 : driftTier === 2 ? 1.05 : 0.82;
      const s = baseScale + Math.random() * 0.45;
      sparkLeft.scale.setScalar(s);
      sparkRight.scale.setScalar(s);
      sparkLeft.rotation.y += dt * 18;
      sparkRight.rotation.y -= dt * 18;
    }

    const showSmoke = driftDir !== 0;
    for (let i = 0; i < smokePuffs.length; i++) {
      const puff = smokePuffs[i];
      puff.visible = showSmoke;
      if (showSmoke) {
        const cycle = (animPhase * 3.4 + i / smokePuffs.length) % 1;
        const side = i % 2 === 0 ? -0.82 : 0.82;
        puff.position.set(side - driftDir * cycle * 0.4, 0.24 + cycle * 0.55, -0.85 - cycle * 1.1);
        const sc = 0.55 + cycle * 1.3;
        puff.scale.setScalar(sc);
        (puff.material as THREE.MeshBasicMaterial).opacity = (1 - cycle) * 0.42;
      }
    }
  };

  return {
    root,
    bodyGroup,
    chassisMount,
    wheelsMount,
    gliderMount,
    frontLeftPivot,
    frontRightPivot,
    wheels,
    flameLeft,
    flameRight,
    sparkLeft,
    sparkRight,
    smokePuffs,
    updateVisuals,
  };
}
