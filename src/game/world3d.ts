import * as THREE from 'three';
import { closestPointOn3DTrack, normalizeYawDiff } from './geo3d';
import { generateProceduralCityData } from './overpassCity';
import {
  createAsphaltBumpTexture,
  createAsphaltTexture,
  createCheckeredTexture,
  createChevronSignTexture,
  createCurbTexture,
  createGlassCurtainWallTexture,
  createGroundTexture,
  createHelipadTexture,
  createHouseWallTexture,
  createLedGateScoreboard,
  createNeonShopSignTexture,
  createParkGrassTexture,
  createPitchedRoofTexture,
  createSkyGradientTexture,
  createWaterTexture,
} from './textures';
import type { OsmBuilding3D, TimeOfDay, TrackData3D, XZPoint } from './types';

function makeCCWShapeXZ(poly: XZPoint[]): THREE.Shape {
  const vecs = poly.map((p) => new THREE.Vector2(p.x, -p.z));
  if (THREE.ShapeUtils.isClockWise(vecs)) {
    vecs.reverse();
  }
  return new THREE.Shape(vecs);
}

function makeHousePitchedRoofGeometry(poly: XZPoint[], baseHeightM: number, peakH = 2.4): THREE.BufferGeometry {
  let cx = 0;
  let cz = 0;
  for (const p of poly) {
    cx += p.x;
    cz += p.z;
  }
  cx /= poly.length;
  cz /= poly.length;

  const positions: number[] = [];
  const uvs: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    positions.push(a.x, baseHeightM, a.z);
    positions.push(b.x, baseHeightM, b.z);
    positions.push(cx, baseHeightM + peakH, cz);

    const edgeLen = Math.hypot(b.x - a.x, b.z - a.z);
    uvs.push(0, 0, edgeLen * 0.25, 0, edgeLen * 0.125, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function findRoadFacingEdge(b: OsmBuilding3D, track: TrackData3D): {
  midX: number;
  midZ: number;
  outYaw: number;
  widthM: number;
} {
  const poly = b.footprintXZ;
  let bestDist = Infinity;
  let bestMidX = b.centerX;
  let bestMidZ = b.centerZ;
  let bestYaw = b.facingYaw ?? 0;
  let bestWidth = 6;

  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    const mx = (p1.x + p2.x) * 0.5;
    const mz = (p1.z + p2.z) * 0.5;
    const match = closestPointOn3DTrack(mx, mz, track.points);
    if (match.distanceM < bestDist) {
      bestDist = match.distanceM;
      bestMidX = mx;
      bestMidZ = mz;
      // Edge outward normal pointing away from building centroid
      const ex = p2.x - p1.x;
      const ez = p2.z - p1.z;
      let nx = -ez;
      let nz = ex;
      if (nx * (mx - b.centerX) + nz * (mz - b.centerZ) < 0) {
        nx = -nx;
        nz = -nz;
      }
      bestYaw = Math.atan2(nx, nz);
      bestWidth = Math.min(8.5, Math.max(3.2, Math.hypot(ex, ez) * 0.72));
    }
  }
  return { midX: bestMidX, midZ: bestMidZ, outYaw: bestYaw, widthM: bestWidth };
}

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function getAtmospherePreset(timeOfDay: TimeOfDay): {
  fogColor: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunElevation: [number, number, number];
} {
  if (timeOfDay === 'sunset') {
    return {
      fogColor: '#fb923c',
      fogDensity: 0.0024,
      hemiSky: '#fdba74',
      hemiGround: '#1e1b4b',
      hemiIntensity: 0.85,
      sunColor: '#ffedd5',
      sunIntensity: 2.35,
      sunElevation: [-160, 75, 110],
    };
  }
  if (timeOfDay === 'night') {
    return {
      fogColor: '#091224',
      fogDensity: 0.0032,
      hemiSky: '#38bdf8',
      hemiGround: '#020617',
      hemiIntensity: 0.68,
      sunColor: '#bae6fd',
      sunIntensity: 1.55,
      sunElevation: [90, 150, -80],
    };
  }
  return {
    fogColor: '#8ec5fc',
    fogDensity: 0.0019,
    hemiSky: '#bae6fd',
    hemiGround: '#1e293b',
    hemiIntensity: 0.95,
    sunColor: '#fff5e0',
    sunIntensity: 2.65,
    sunElevation: [120, 185, 90],
  };
}

function buildRoadRibbonGeometry(
  track: TrackData3D,
  offsetLeftM: number,
  offsetRightM: number,
  yLeft: number,
  yRight: number = yLeft,
  uScale = 1,
  vRepeatPerM = 0.08
): THREE.BufferGeometry {
  const pts = track.points;
  const count = pts.length;
  const positions = new Float32Array(count * 2 * 3);
  const normals = new Float32Array(count * 2 * 3);
  const uvs = new Float32Array(count * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i < count; i++) {
    const p = pts[i];
    const lx = p.x + p.nx * offsetLeftM;
    const lz = p.z + p.nz * offsetLeftM;
    const rx = p.x + p.nx * offsetRightM;
    const rz = p.z + p.nz * offsetRightM;

    const vi = i * 2;
    positions[vi * 3 + 0] = lx;
    positions[vi * 3 + 1] = yLeft;
    positions[vi * 3 + 2] = lz;
    positions[(vi + 1) * 3 + 0] = rx;
    positions[(vi + 1) * 3 + 1] = yRight;
    positions[(vi + 1) * 3 + 2] = rz;

    normals[vi * 3 + 1] = 1;
    normals[(vi + 1) * 3 + 1] = 1;

    const v = p.distFromStartM * vRepeatPerM;
    uvs[vi * 2 + 0] = 0;
    uvs[vi * 2 + 1] = v;
    uvs[(vi + 1) * 2 + 0] = uScale;
    uvs[(vi + 1) * 2 + 1] = v;

    if (i < count - 1) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  geo.computeVertexNormals();
  return geo;
}

function seededHash(a: number, b: number): number {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Populate the 3D world with procedural sky dome, textured asphalt, 3D raised curbstones,
 * translucent energy guardrails, scrolling LED Start/Goal archway, glowing chevron turn signs,
 * and true-scale extruded OSM / procedural city buildings, parks, water, trees & streetlamps.
 */
export function populateTrackAndCity3D(
  scene: THREE.Scene,
  track: TrackData3D,
  anisotropy: number,
  castShadows: boolean,
  timeOfDay: TimeOfDay = 'day'
): {
  disposables: Array<{ dispose(): void }>;
  checkpointRings: THREE.Mesh[];
  updateWorld: (elapsedSec: number) => void;
} {
  const disposables: Array<{ dispose(): void }> = [];
  const checkpointRings: THREE.Mesh[] = [];
  const halfW = track.roadWidthM * 0.5;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of track.points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const span = Math.max(950, Math.max(maxX - minX, maxZ - minZ) + 560);

  // Procedural Sky Dome
  const skyTex = createSkyGradientTexture(timeOfDay, 1);
  const skyGeo = new THREE.SphereGeometry(620, 24, 16);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.position.set(cx, 0, cz);
  scene.add(skyDome);
  disposables.push(skyTex, skyGeo, skyMat);

  // Extended urban ground surface
  const groundTex = createGroundTexture(anisotropy, timeOfDay);
  const groundGeo = new THREE.PlaneGeometry(span, span);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: groundTex,
    roughness: 0.92,
    metalness: 0.05,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, 0, cz);
  ground.receiveShadow = castShadows;
  scene.add(ground);
  disposables.push(groundTex, groundGeo, groundMat);

  // High-detail Road Asphalt Ribbon
  const asphaltTex = createAsphaltTexture(anisotropy);
  const asphaltBump = createAsphaltBumpTexture(anisotropy);
  const roadGeo = buildRoadRibbonGeometry(track, -halfW, halfW, 0.06, 0.06, 1, 0.075);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: asphaltTex,
    bumpMap: asphaltBump,
    bumpScale: 0.025,
    roughness: 0.72,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = castShadows;
  scene.add(roadMesh);
  disposables.push(asphaltTex, asphaltBump, roadGeo, roadMat);

  // Red-White Racing Curbs
  const curbTex = createCurbTexture(anisotropy, timeOfDay === 'night' ? 'amber_dark' : 'red_white');
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: curbTex,
    roughness: 0.58,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const leftCurbGeo = buildRoadRibbonGeometry(track, -halfW - 1.35, -halfW + 0.04, 0.035, 0.035, 1, 0.22);
  const rightCurbGeo = buildRoadRibbonGeometry(track, halfW - 0.04, halfW + 1.35, 0.035, 0.035, 1, 0.22);
  const leftCurb = new THREE.Mesh(leftCurbGeo, curbMat);
  const rightCurb = new THREE.Mesh(rightCurbGeo, curbMat);
  scene.add(leftCurb, rightCurb);
  disposables.push(curbTex, curbMat, leftCurbGeo, rightCurbGeo);

  // 3D Raised Outer Curbstones
  const curbBlockGeo = new THREE.BoxGeometry(0.45, 0.22, 3.6);
  const curbBlockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: curbTex,
    roughness: 0.5,
  });
  const curbTransforms: Array<{ x: number; z: number; yaw: number }> = [];
  for (let i = 2; i < track.points.length - 3; i += 2) {
    const pt = track.points[i];
    const yaw = Math.atan2(pt.tx, pt.tz);
    for (const side of [-1, 1]) {
      const cxEdge = pt.x + pOffset(pt.nx, side, halfW + 1.35);
      const czEdge = pt.z + pOffset(pt.nz, side, halfW + 1.35);
      const near = closestPointOn3DTrack(cxEdge, czEdge, track.points);
      if (near.distanceM >= halfW + 0.95) {
        curbTransforms.push({ x: cxEdge, z: czEdge, yaw });
      }
    }
  }
  function pOffset(n: number, side: number, dist: number) {
    return n * side * dist;
  }
  if (curbTransforms.length > 0) {
    const curbInst = new THREE.InstancedMesh(curbBlockGeo, curbBlockMat, curbTransforms.length);
    const dummyCurb = new THREE.Object3D();
    curbTransforms.forEach((cb, idx) => {
      dummyCurb.position.set(cb.x, 0.11, cb.z);
      dummyCurb.rotation.set(0, cb.yaw, 0);
      dummyCurb.updateMatrix();
      curbInst.setMatrixAt(idx, dummyCurb.matrix);
    });
    curbInst.computeBoundingSphere();
    scene.add(curbInst);
    disposables.push(curbBlockGeo, curbBlockMat);
  }

  // Translucent Energy-Barrier Guardrails flanking outer borders
  const barrierMat = new THREE.MeshBasicMaterial({
    color: timeOfDay === 'night' ? '#22d3ee' : timeOfDay === 'sunset' ? '#fb923c' : '#38bdf8',
    transparent: true,
    opacity: timeOfDay === 'night' ? 0.36 : 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const buildVerticalBarrier = (offset: number): THREE.BufferGeometry => {
    const pts = track.points;
    const count = pts.length;
    const positions = new Float32Array(count * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i < count; i++) {
      const p = pts[i];
      const bx = p.x + p.nx * offset;
      const bz = p.z + p.nz * offset;
      const vi = i * 2;
      positions[vi * 3 + 0] = bx;
      positions[vi * 3 + 1] = 0.16;
      positions[vi * 3 + 2] = bz;
      positions[(vi + 1) * 3 + 0] = bx;
      positions[(vi + 1) * 3 + 1] = 0.92;
      positions[(vi + 1) * 3 + 2] = bz;
      if (i < count - 1) {
        const a = vi;
        const b = vi + 1;
        const c = vi + 2;
        const d = vi + 3;
        indices.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeBoundingSphere();
    return g;
  };
  const railGeoL = buildVerticalBarrier(-halfW - 1.6);
  const railGeoR = buildVerticalBarrier(halfW + 1.6);
  scene.add(new THREE.Mesh(railGeoL, barrierMat), new THREE.Mesh(railGeoR, barrierMat));
  disposables.push(railGeoL, railGeoR, barrierMat);

  // Start/Finish Checkered Archway Gate + Scrolling LED Scoreboard
  const ledBoard = createLedGateScoreboard(anisotropy);
  disposables.push(ledBoard);

  const p0 = track.points[0];
  if (p0) {
    const gateGroup = new THREE.Group();
    gateGroup.position.set(p0.x, 0, p0.z);
    gateGroup.rotation.y = Math.atan2(p0.tx, p0.tz);

    const pillarGeo = new THREE.BoxGeometry(0.95, 8.6, 0.95);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.25,
      metalness: 0.82,
    });
    const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
    leftPillar.position.set(-halfW - 1.25, 4.3, 0);
    leftPillar.castShadow = castShadows;
    const rightPillar = leftPillar.clone();
    rightPillar.position.x = halfW + 1.25;

    const checkerTex = createCheckeredTexture(anisotropy);
    const bannerGeo = new THREE.BoxGeometry(track.roadWidthM + 3.4, 1.15, 0.85);
    const bannerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: checkerTex,
      roughness: 0.35,
      metalness: 0.15,
    });
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 8.0, 0);
    banner.castShadow = castShadows;

    const ledHousingGeo = new THREE.BoxGeometry(track.roadWidthM + 2.4, 1.4, 0.82);
    const ledHousingMat = new THREE.MeshStandardMaterial({ color: '#050811', roughness: 0.4, metalness: 0.6 });
    const ledHousing = new THREE.Mesh(ledHousingGeo, ledHousingMat);
    ledHousing.position.set(0, 6.7, 0);

    const ledPlaneGeo = new THREE.PlaneGeometry(track.roadWidthM + 2.2, 1.28);
    const ledMat = new THREE.MeshBasicMaterial({ map: ledBoard.texture });
    const ledFront = new THREE.Mesh(ledPlaneGeo, ledMat);
    ledFront.position.set(0, 6.7, -0.43);
    ledFront.rotation.y = Math.PI;
    const ledBack = new THREE.Mesh(ledPlaneGeo, ledMat);
    ledBack.position.set(0, 6.7, 0.43);

    const stripGeo = new THREE.PlaneGeometry(track.roadWidthM, 2.8);
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: checkerTex,
      roughness: 0.7,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.y = 0.075;

    gateGroup.add(leftPillar, rightPillar, banner, ledHousing, ledFront, ledBack, strip);
    scene.add(gateGroup);
    disposables.push(
      pillarGeo,
      pillarMat,
      checkerTex,
      bannerGeo,
      bannerMat,
      ledHousingGeo,
      ledHousingMat,
      ledPlaneGeo,
      ledMat,
      stripGeo,
      stripMat
    );

    if (!track.isClosed && track.points.length > 2) {
      const pEnd = track.points[track.points.length - 1];
      const finishGate = gateGroup.clone();
      finishGate.position.set(pEnd.x, 0, pEnd.z);
      finishGate.rotation.y = Math.atan2(pEnd.tx, pEnd.tz);
      scene.add(finishGate);
    }
  }

  // Translucent Glowing Checkpoint Rings
  const ringStep = Math.max(12, Math.floor(track.points.length / 10));
  const ringGeo = new THREE.TorusGeometry(halfW * 0.8, 0.22, 8, 28, Math.PI);
  const ringMat = new THREE.MeshBasicMaterial({
    color: timeOfDay === 'sunset' ? '#fbbf24' : '#38bdf8',
    transparent: true,
    opacity: 0.44,
  });
  disposables.push(ringGeo, ringMat);

  for (let i = ringStep; i < track.points.length - ringStep / 2; i += ringStep) {
    const pt = track.points[i];
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(pt.x, 0.1, pt.z);
    ring.rotation.y = Math.atan2(pt.tx, pt.tz);
    scene.add(ring);
    checkpointRings.push(ring);
  }

  // Sharp-Turn Chevron Warning Signs
  const leftChevronTex = createChevronSignTexture(anisotropy, 'left');
  const rightChevronTex = createChevronSignTexture(anisotropy, 'right');
  const signPostGeo = new THREE.CylinderGeometry(0.1, 0.12, 2.8, 8);
  const signPostMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.7, roughness: 0.3 });
  const signPanelGeo = new THREE.BoxGeometry(2.4, 2.4, 0.22);
  const leftSignMat = new THREE.MeshBasicMaterial({ map: leftChevronTex });
  const rightSignMat = new THREE.MeshBasicMaterial({ map: rightChevronTex });
  disposables.push(leftChevronTex, rightChevronTex, signPostGeo, signPostMat, signPanelGeo, leftSignMat, rightSignMat);

  let lastSignIdx = -12;
  for (let i = 4; i < track.points.length - 6; i++) {
    if (i - lastSignIdx < 10) continue;
    const pPrev = track.points[i - 2];
    const pCurr = track.points[i];
    const pNext = track.points[i + 3];
    const yawA = Math.atan2(pCurr.tx, pCurr.tz);
    const yawB = Math.atan2(pNext.tx, pNext.tz);
    const turnDelta = normalizeYawDiff(yawB, yawA);

    if (Math.abs(turnDelta) > 0.34) {
      lastSignIdx = i;
      const isLeftTurn = turnDelta > 0;
      const outerSide = isLeftTurn ? 1 : -1;
      const signDist = halfW + 2.45;
      const sx = pPrev.x + pPrev.nx * outerSide * signDist;
      const sz = pPrev.z + pPrev.nz * outerSide * signDist;
      const match = closestPointOn3DTrack(sx, sz, track.points);
      if (match.distanceM >= halfW + 1.2) {
        const sg = new THREE.Group();
        sg.position.set(sx, 0, sz);
        sg.rotation.y = Math.atan2(pPrev.tx, pPrev.tz);

        const post = new THREE.Mesh(signPostGeo, signPostMat);
        post.position.y = 1.4;
        const panel = new THREE.Mesh(signPanelGeo, isLeftTurn ? leftSignMat : rightSignMat);
        panel.position.y = 3.1;
        sg.add(post, panel);
        scene.add(sg);
      }
    }
  }

  // =========================================================================
  // OSM / Procedural Real-Scale 3D City Architecture (ExtrudeGeometry)
  // =========================================================================
  const cityData = track.cityData && track.cityData.buildings.length > 0
    ? track.cityData
    : generateProceduralCityData(track);

  const glassTex = createGlassCurtainWallTexture(anisotropy, timeOfDay);
  const houseTexA = createHouseWallTexture(anisotropy, timeOfDay, false);
  const houseTexB = createHouseWallTexture(anisotropy, timeOfDay, true);
  const pitchedRoofTex = createPitchedRoofTexture(anisotropy);
  const helipadTex = createHelipadTexture(anisotropy);
  const parkTex = createParkGrassTexture(anisotropy, timeOfDay);
  const waterTex = createWaterTexture(anisotropy, timeOfDay);

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: glassTex,
    roughness: 0.22,
    metalness: 0.55,
    emissive: timeOfDay === 'night' ? '#38bdf8' : '#000000',
    emissiveMap: timeOfDay === 'night' ? glassTex : null,
    emissiveIntensity: timeOfDay === 'night' ? 0.45 : 0,
  });
  const houseMatA = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: houseTexA,
    roughness: 0.72,
    metalness: 0.08,
    emissive: timeOfDay === 'night' ? '#fde047' : '#000000',
    emissiveMap: timeOfDay === 'night' ? houseTexA : null,
    emissiveIntensity: timeOfDay === 'night' ? 0.28 : 0,
  });
  const houseMatB = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: houseTexB,
    roughness: 0.74,
    metalness: 0.08,
    emissive: timeOfDay === 'night' ? '#fde047' : '#000000',
    emissiveMap: timeOfDay === 'night' ? houseTexB : null,
    emissiveIntensity: timeOfDay === 'night' ? 0.28 : 0,
  });
  const flatRoofMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85, metalness: 0.12 });
  const pitchedRoofMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pitchedRoofTex,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const helipadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: helipadTex, roughness: 0.6 });
  const hvacMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.55, metalness: 0.5 });
  const awningMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 });
  const parkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: parkTex, roughness: 0.9, side: THREE.DoubleSide });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: waterTex,
    roughness: 0.12,
    metalness: 0.65,
    side: THREE.DoubleSide,
  });

  disposables.push(
    glassTex,
    houseTexA,
    houseTexB,
    pitchedRoofTex,
    helipadTex,
    parkTex,
    waterTex,
    glassMat,
    houseMatA,
    houseMatB,
    flatRoofMat,
    pitchedRoofMat,
    helipadMat,
    hvacMat,
    awningMat,
    parkMat,
    waterMat
  );

  // Render Water & Park Polygons
  for (const wPoly of cityData.waters) {
    if (wPoly.footprintXZ.length < 3) continue;
    const shape = makeCCWShapeXZ(wPoly.footprintXZ);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, waterMat);
    mesh.position.y = 0.015;
    scene.add(mesh);
    disposables.push(geo);
  }

  const treeTransforms: Array<{ x: number; z: number; scale: number; tint: number }> = [];

  for (const pkPoly of cityData.parks) {
    if (pkPoly.footprintXZ.length < 3) continue;
    const shape = makeCCWShapeXZ(pkPoly.footprintXZ);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, parkMat);
    mesh.position.y = 0.022;
    scene.add(mesh);
    disposables.push(geo);

    // Scatter trees inside park
    const pt = closestPointOn3DTrack(pkPoly.centerX, pkPoly.centerZ, track.points);
    if (pt.distanceM > halfW + 3.2) {
      treeTransforms.push({ x: pkPoly.centerX, z: pkPoly.centerZ, scale: 1.15, tint: 0.55 });
    }
  }

  // Render True-Scale Extruded Buildings
  const signGeo = new THREE.PlaneGeometry(5.6, 1.4);
  const awningGeo = new THREE.BoxGeometry(5.2, 0.28, 1.4);
  const helipadGeo = new THREE.PlaneGeometry(8.5, 8.5);
  const hvacGeo = new THREE.BoxGeometry(3.2, 1.4, 2.6);
  disposables.push(signGeo, awningGeo, helipadGeo, hvacGeo);

  let signCount = 0;

  for (let i = 0; i < cityData.buildings.length; i++) {
    const b = cityData.buildings[i];
    if (b.footprintXZ.length < 3) continue;

    const shape = makeCCWShapeXZ(b.footprintXZ);
    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: b.heightM,
      bevelEnabled: false,
    });
    extrudeGeo.rotateX(-Math.PI / 2);

    const wallMat =
      b.kind === 'office' || b.kind === 'commercial' || b.kind === 'station'
        ? glassMat
        : i % 2 === 0
          ? houseMatA
          : houseMatB;

    const bMesh = new THREE.Mesh(extrudeGeo, [flatRoofMat, wallMat]);
    bMesh.castShadow = castShadows && i < 80;
    bMesh.receiveShadow = castShadows;
    scene.add(bMesh);
    disposables.push(extrudeGeo);

    // Architectural Rooftops & Street-Facing Details
    if (b.kind === 'house') {
      const roofGeo = makeHousePitchedRoofGeometry(b.footprintXZ, b.heightM, 2.35);
      const roofMesh = new THREE.Mesh(roofGeo, pitchedRoofMat);
      scene.add(roofMesh);
      disposables.push(roofGeo);
    } else if (b.hasHelipad && b.boundingRadiusM >= 6.5) {
      const heli = new THREE.Mesh(helipadGeo, helipadMat);
      heli.rotation.x = -Math.PI / 2;
      heli.position.set(b.centerX, b.heightM + 0.06, b.centerZ);
      scene.add(heli);
    } else if (b.kind === 'office' || b.kind === 'apartments') {
      const hvac = new THREE.Mesh(hvacGeo, hvacMat);
      hvac.position.set(b.centerX, b.heightM + 0.7, b.centerZ);
      scene.add(hvac);
    }

    // Commercial / Station / Amenity Neon Signboards & Entrance Awnings
    if (
      (b.kind === 'commercial' || b.kind === 'station' || b.kind === 'amenity') &&
      b.label &&
      signCount < 24
    ) {
      signCount += 1;
      const edge = findRoadFacingEdge(b, track);
      const accentCol =
        b.kind === 'station' ? '#38bdf8' : b.kind === 'amenity' ? '#22c55e' : '#f59e0b';
      const signTex = createNeonShopSignTexture(b.label, accentCol, anisotropy);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      disposables.push(signTex, signMat);

      const signMesh = new THREE.Mesh(signGeo, signMat);
      const signY = Math.min(b.heightM - 0.9, 5.4);
      const sinE = Math.sin(edge.outYaw);
      const cosE = Math.cos(edge.outYaw);
      signMesh.position.set(edge.midX + sinE * 0.14, signY, edge.midZ + cosE * 0.14);
      signMesh.rotation.y = edge.outYaw;
      signMesh.scale.set(edge.widthM / 5.6, 1, 1);
      scene.add(signMesh);

      const awning = new THREE.Mesh(awningGeo, awningMat);
      awning.position.set(edge.midX + sinE * 0.55, 3.1, edge.midZ + cosE * 0.55);
      awning.rotation.y = edge.outYaw;
      awning.scale.set(edge.widthM / 5.2, 1, 1);
      scene.add(awning);
    }
  }

  // Roadside Streetlamps & Corridor Trees
  const lampTransforms: Array<{ x: number; z: number; yaw: number }> = [];
  const stridePts = Math.max(4, Math.floor(track.points.length / 55));
  for (let i = 2; i < track.points.length - 2; i += stridePts) {
    const pt = track.points[i];
    const yaw = Math.atan2(pt.tx, pt.tz);

    const lampSide = (i / stridePts) % 2 === 0 ? 1 : -1;
    const lx = pt.x + pt.nx * lampSide * (halfW + 1.9);
    const lz = pt.z + pt.nz * lampSide * (halfW + 1.9);
    const lampMatch = closestPointOn3DTrack(lx, lz, track.points);
    if (lampMatch.distanceM >= halfW + 1.4) {
      lampTransforms.push({ x: lx, z: lz, yaw: yaw + (lampSide > 0 ? Math.PI : 0) });
    }

    for (const side of [-1, 1]) {
      const h1 = seededHash(pt.x + side * 13, pt.z);
      const h2 = seededHash(pt.z, pt.x - side * 7);
      const tx = pt.x + pt.nx * side * (halfW + 4.4);
      const tz = pt.z + pt.nz * side * (halfW + 4.4);
      if (h1 > 0.42) {
        const tm = closestPointOn3DTrack(tx, tz, track.points);
        if (tm.distanceM >= halfW + 3.0) {
          treeTransforms.push({ x: tx, z: tz, scale: 0.85 + h2 * 0.35, tint: h1 });
        }
      }
    }
  }

  if (treeTransforms.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 2.8, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 });
    const leafGeo = new THREE.DodecahedronGeometry(1.75, 0);
    const leafMat = new THREE.MeshStandardMaterial({ color: '#2e7d32', roughness: 0.82 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, treeTransforms.length);
    const dummy = new THREE.Object3D();
    const colorScratch = new THREE.Color();

    treeTransforms.forEach((tr, idx) => {
      dummy.position.set(tr.x, 1.4 * tr.scale, tr.z);
      dummy.scale.setScalar(tr.scale);
      dummy.rotation.set(0, tr.tint * Math.PI * 2, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tr.x, 3.6 * tr.scale, tr.z);
      dummy.scale.set(tr.scale, tr.scale * 1.15, tr.scale);
      dummy.updateMatrix();
      leaves.setMatrixAt(idx, dummy.matrix);

      colorScratch.setHSL(0.32 + tr.tint * 0.06, 0.52, 0.32 + tr.tint * 0.12);
      leaves.setColorAt(idx, colorScratch);
    });

    trunks.computeBoundingSphere();
    leaves.computeBoundingSphere();
    scene.add(trunks, leaves);
    disposables.push(trunkGeo, trunkMat, leafGeo, leafMat);
  }

  if (lampTransforms.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 5.4, 8);
    const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.7, roughness: 0.35 });
    const bulbGeo = new THREE.BoxGeometry(0.65, 0.2, 0.4);
    const bulbMat = new THREE.MeshBasicMaterial({
      color: timeOfDay === 'night' ? '#fef08a' : '#fde047',
    });

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampTransforms.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampTransforms.length);
    const dummy = new THREE.Object3D();

    lampTransforms.forEach((lp, idx) => {
      dummy.position.set(lp.x, 2.7, lp.z);
      dummy.rotation.set(0, lp.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(
        lp.x + Math.cos(lp.yaw) * 0.35,
        5.35,
        lp.z - Math.sin(lp.yaw) * 0.35
      );
      dummy.updateMatrix();
      bulbs.setMatrixAt(idx, dummy.matrix);
    });

    poles.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    scene.add(poles, bulbs);
    disposables.push(poleGeo, poleMat, bulbGeo, bulbMat);
  }

  const gateLabel = track.mode === 'circuit' ? 'START / GOAL' : 'START LINE';

  return {
    disposables,
    checkpointRings,
    updateWorld: (elapsedSec: number) => {
      ledBoard.update(elapsedSec, gateLabel);
    },
  };
}
