import { closestPointOn3DTrack, update3DTrackProgress } from './geo3d';
import { computeKartStats } from './kartConfig';
import type { KartConfig, OsmBuilding3D, RacerState, TrackData3D, XZPoint } from './types';

export interface KartInput {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  driftHeld: boolean;
  driftJustPressed: boolean;
  itemJustPressed: boolean;
}

export const KART_RADIUS_M = 1.05;

export function createGridStartRacer(params: {
  id: string;
  name: string;
  isLocal: boolean;
  isCpu: boolean;
  kart: KartConfig;
  gridIndex: number;
  track: TrackData3D;
}): RacerState {
  const { id, name, isLocal, isCpu, kart, gridIndex, track } = params;
  const p0 = track.points[0] ?? {
    x: 0,
    z: 0,
    tx: 0,
    tz: -1,
    nx: 1,
    nz: 0,
    distFromStartM: 0,
  };
  const yaw = Math.atan2(p0.tx, p0.tz);

  const row = Math.floor(gridIndex / 2);
  const col = gridIndex % 2 === 0 ? -1 : 1;
  const backOffset = 2 + row * 4.5;
  const sideOffset = col * 2.1;

  const x = p0.x - p0.tx * backOffset + p0.nx * sideOffset;
  const z = p0.z - p0.tz * backOffset + p0.nz * sideOffset;

  return {
    id,
    name,
    isLocal,
    isCpu,
    kart,
    x,
    y: 0,
    z,
    yaw,
    vx: 0,
    vz: 0,
    speedMs: 0,
    speedKmh: 0,
    steerAngle: 0,
    hopVelocityY: 0,
    driftDir: 0,
    driftChargeSec: 0,
    driftTier: 0,
    boostUntil: 0,
    starUntil: 0,
    spinUntil: 0,
    shrunkUntil: 0,
    coins: 0,
    isOffRoad: false,
    isWrongWay: false,
    segmentIndex: 0,
    sectorMask: 0,
    lap: 1,
    lapProgress: 0,
    totalProgress: 0,
    rank: gridIndex + 1,
    heldItem: null,
    rouletteUntil: 0,
    rouletteResult: null,
    finished: false,
    finishTimeMs: null,
    lastNetUpdateAt: 0,
  };
}

export interface KartStepResult {
  racer: RacerState;
  miniTurboTriggered: 0 | 1 | 2 | 3;
  hopped: boolean;
  wallHitSpeed: number;
}

function pointInPolygonXZ(px: number, pz: number, poly: XZPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Push a kart circle (radius = KART_RADIUS_M) smoothly out of 2D building polygon footprints.
 */
export function resolveKartBuildingsCollision(
  x: number,
  z: number,
  vx: number,
  vz: number,
  buildings: OsmBuilding3D[],
  radius = KART_RADIUS_M
): { x: number; z: number; vx: number; vz: number; hitSpeed: number } {
  let rx = x;
  let rz = z;
  let rvx = vx;
  let rvz = vz;
  let hitSpeed = 0;

  for (const b of buildings) {
    if (b.footprintXZ.length < 3) continue;
    const broadDist = Math.hypot(rx - b.centerX, rz - b.centerZ);
    if (broadDist > b.boundingRadiusM + radius + 0.4) continue;

    const poly = b.footprintXZ;
    let bestDistSq = Infinity;
    let closestX = rx;
    let closestZ = rz;

    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const abx = p2.x - a.x;
      const abz = p2.z - a.z;
      const lenSq = abx * abx + abz * abz;
      const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, ((rx - a.x) * abx + (rz - a.z) * abz) / lenSq)) : 0;
      const px = a.x + abx * t;
      const pz = a.z + abz * t;
      const dSq = (rx - px) * (rx - px) + (rz - pz) * (rz - pz);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        closestX = px;
        closestZ = pz;
      }
    }

    const inside = pointInPolygonXZ(rx, rz, poly);
    const dist = Math.sqrt(bestDistSq);

    if (inside || dist < radius) {
      let nx = rx - closestX;
      let nz = rz - closestZ;
      if (inside) {
        nx = closestX - rx;
        nz = closestZ - rz;
      }
      const nLen = Math.hypot(nx, nz);
      if (nLen > 1e-6) {
        nx /= nLen;
        nz /= nLen;
      } else {
        const cx = rx - b.centerX;
        const cz = rz - b.centerZ;
        const cLen = Math.max(1e-6, Math.hypot(cx, cz));
        nx = cx / cLen;
        nz = cz / cLen;
      }

      const pushDist = inside ? dist + radius : radius - dist;
      rx += nx * pushDist;
      rz += nz * pushDist;

      // Remove velocity pointing into building face and keep smooth wall-slide along tangent
      const vn = rvx * nx + rvz * nz;
      if (vn < 0) {
        hitSpeed = Math.max(hitSpeed, Math.abs(vn));
        rvx -= vn * nx;
        rvz -= vn * nz;
        const friction = Math.max(0.68, 1 - Math.abs(vn) * 0.025);
        rvx *= friction;
        rvz *= friction;
      }
    }
  }

  return { x: rx, z: rz, vx: rvx, vz: rvz, hitSpeed };
}

/**
 * Pure 3D kart kinematics step with realistic 92-116 km/h top speeds, smooth 2.8-3.4s acceleration,
 * speed-sensitive steering (~60% max turn rate), controlled drift grip, continuous guardrail slide,
 * and 2D building polygon push-out.
 */
export function stepKartPhysics(params: {
  racer: RacerState;
  input: KartInput;
  track: TrackData3D;
  dt: number;
  nowMs: number;
  raceElapsedMs: number;
}): KartStepResult {
  const { racer, input, track, dt, nowMs, raceElapsedMs } = params;
  const cDt = Math.min(Math.max(dt, 0), 0.05);
  if (cDt <= 0) {
    return { racer, miniTurboTriggered: 0, hopped: false, wallHitSpeed: 0 };
  }

  const stats = computeKartStats(racer.kart);
  const roadMatch = closestPointOn3DTrack(racer.x, racer.z, track.points, racer.segmentIndex, 22);
  const roadHalfW = track.roadWidthM * 0.5;
  const isOffRoad = roadMatch.distanceM > roadHalfW + 0.4;

  const isStar = nowMs < racer.starUntil;
  const isSpinning = !isStar && nowMs < racer.spinUntil;
  const isBoosted = isStar || nowMs < racer.boostUntil;
  const isShrunk = !isStar && nowMs < racer.shrunkUntil;

  // Hop physics
  let y = racer.y;
  let hopVy = racer.hopVelocityY;
  let hopped = false;
  if (input.driftJustPressed && y <= 0.01 && !isSpinning && !racer.finished) {
    hopVy = 4.5;
    hopped = true;
  }
  if (y > 0 || hopVy > 0) {
    y += hopVy * cDt;
    hopVy -= 26 * cDt;
    if (y <= 0) {
      y = 0;
      hopVy = 0;
    }
  }

  // Drift Initiation & 3-Stage Mini-Turbo charging (Blue -> Orange -> Purple)
  let driftDir = racer.driftDir;
  let driftChargeSec = racer.driftChargeSec;
  let driftTier: 0 | 1 | 2 | 3 = racer.driftTier;
  let boostUntil = racer.boostUntil;
  let miniTurboTriggered: 0 | 1 | 2 | 3 = 0;

  const steerRaw = (input.left ? 1 : 0) - (input.right ? 1 : 0);

  if (isSpinning || racer.finished) {
    driftDir = 0;
    driftChargeSec = 0;
    driftTier = 0;
  } else if (input.driftHeld && racer.speedMs > 9) {
    if (driftDir === 0 && steerRaw !== 0) {
      driftDir = steerRaw > 0 ? 1 : -1;
      driftChargeSec = 0;
      driftTier = 0;
    }
    if (driftDir !== 0) {
      const innerFactor = steerRaw === driftDir ? 1.3 : steerRaw === 0 ? 0.9 : 0.6;
      driftChargeSec += cDt * stats.driftChargeScale * innerFactor;
      if (driftChargeSec >= 2.55) {
        driftTier = 3;
      } else if (driftChargeSec >= 1.5) {
        driftTier = 2;
      } else if (driftChargeSec >= 0.68) {
        driftTier = 1;
      }
    }
  } else if (driftDir !== 0) {
    if (driftTier === 3) {
      boostUntil = Math.max(boostUntil, nowMs + 2500);
      miniTurboTriggered = 3;
    } else if (driftTier === 2) {
      boostUntil = Math.max(boostUntil, nowMs + 1750);
      miniTurboTriggered = 2;
    } else if (driftTier === 1) {
      boostUntil = Math.max(boostUntil, nowMs + 950);
      miniTurboTriggered = 1;
    }
    driftDir = 0;
    driftChargeSec = 0;
    driftTier = 0;
  }

  let sinY = Math.sin(racer.yaw);
  let cosY = Math.cos(racer.yaw);
  let forwardSpeed = racer.vx * sinY + racer.vz * cosY;

  const coinBonusMult = 1 + Math.min(10, Math.max(0, racer.coins)) * 0.01; // up to +10%
  let maxSpeedMs = (stats.maxSpeedKmh / 3.6) * coinBonusMult;
  if (isStar) {
    maxSpeedMs *= 1.24;
  } else if (isBoosted) {
    maxSpeedMs *= 1.28;
  } else if (isOffRoad) {
    maxSpeedMs *= stats.offRoadPenaltyFactor;
  }
  if (isShrunk) {
    maxSpeedMs *= 0.72;
  }

  const maxReverseMs = 9.5;
  // Smooth eased acceleration (~2.8 - 3.3s from 0 to top speed)
  const baseAccelMs2 = 14.5 * stats.accelScale * (isBoosted ? 1.55 : 1.0);
  const accelTaper = 1 - 0.56 * Math.min(1, Math.max(0, forwardSpeed) / Math.max(1, maxSpeedMs));
  const effectiveAccelMs2 = Math.max(4.5, baseAccelMs2 * accelTaper);

  if (isSpinning || racer.finished) {
    forwardSpeed *= Math.exp(-3.4 * cDt);
  } else if (isBoosted) {
    forwardSpeed = Math.max(forwardSpeed + effectiveAccelMs2 * cDt, maxSpeedMs * 0.88);
    if (forwardSpeed > maxSpeedMs) forwardSpeed = maxSpeedMs;
  } else if (input.throttle) {
    if (forwardSpeed < -0.5) {
      forwardSpeed += 26 * cDt;
    } else if (forwardSpeed < maxSpeedMs) {
      forwardSpeed = Math.min(maxSpeedMs, forwardSpeed + effectiveAccelMs2 * cDt);
    }
  } else if (input.brake) {
    if (forwardSpeed > 0.8) {
      forwardSpeed -= 26 * cDt;
    } else {
      forwardSpeed -= baseAccelMs2 * 0.55 * cDt;
    }
  } else {
    forwardSpeed *= Math.exp(-(isOffRoad ? 2.5 : 1.15) * cDt);
    if (Math.abs(forwardSpeed) < 0.08) forwardSpeed = 0;
  }

  if (forwardSpeed > maxSpeedMs) {
    const excess = forwardSpeed - maxSpeedMs;
    forwardSpeed = maxSpeedMs + excess * Math.exp(-5.8 * cDt);
    if (forwardSpeed - maxSpeedMs < 0.04) forwardSpeed = maxSpeedMs;
  } else if (forwardSpeed < -maxReverseMs) {
    forwardSpeed = -maxReverseMs;
  }

  // Speed-sensitive steering: agile at low speed, steady and grounded at top speed (~60% max yaw rate)
  let yaw = racer.yaw;
  if (!isSpinning && !racer.finished) {
    const lowSpeedEngage = Math.min(1, Math.abs(forwardSpeed) / 4.2);
    const highSpeedFrac = Math.min(1, Math.abs(forwardSpeed) / 31.0);
    const speedSteerScale = 1 - 0.34 * highSpeedFrac;
    const reverseSign = forwardSpeed >= -0.4 ? 1 : -1;
    const baseTurn = 1.32 * stats.turnRateScale * speedSteerScale;

    if (driftDir !== 0) {
      // Controlled drift arc with crisp front-end cornering grip
      const driftYawRate = (driftDir * 0.96 + steerRaw * 0.44) * speedSteerScale;
      yaw += driftYawRate * lowSpeedEngage * cDt;
    } else {
      yaw += steerRaw * baseTurn * lowSpeedEngage * reverseSign * cDt;
    }
  }

  sinY = Math.sin(yaw);
  cosY = Math.cos(yaw);

  // Subtle lateral drift slip so corners feel planted and trace out-in-out cleanly
  const rightX = cosY;
  const rightZ = -sinY;
  const slipSpeed = driftDir !== 0 ? -driftDir * Math.abs(forwardSpeed) * 0.09 : 0;

  let vx = sinY * forwardSpeed + rightX * slipSpeed;
  let vz = cosY * forwardSpeed + rightZ * slipSpeed;

  let nextX = racer.x + vx * cDt;
  let nextZ = racer.z + vz * cDt;
  let wallHitSpeed = 0;

  // Continuous guardrail boundary slide (guardrails sit at roadHalfW + 1.6m, kart radius 1.05m -> wall at roadHalfW + 1.15m)
  const postMatch = closestPointOn3DTrack(nextX, nextZ, track.points, roadMatch.segmentIndex, 22);
  const barrierLimitM = roadHalfW + 1.15;
  if (postMatch.distanceM > barrierLimitM) {
    const dx = nextX - postMatch.projX;
    const dz = nextZ - postMatch.projZ;
    const len = Math.max(1e-6, Math.hypot(dx, dz));
    const outNx = dx / len;
    const outNz = dz / len;

    nextX = postMatch.projX + outNx * barrierLimitM;
    nextZ = postMatch.projZ + outNz * barrierLimitM;

    const outwardV = vx * outNx + vz * outNz;
    if (outwardV > 0) {
      wallHitSpeed = Math.max(wallHitSpeed, outwardV);
      vx -= outwardV * outNx;
      vz -= outwardV * outNz;
      const grazingFriction = Math.max(0.72, 1 - outwardV * 0.024);
      vx *= grazingFriction;
      vz *= grazingFriction;
    }
  }

  // Exact 2D polygon footprint collision against real OSM / procedural buildings
  if (track.cityData && track.cityData.buildings.length > 0) {
    const bHit = resolveKartBuildingsCollision(nextX, nextZ, vx, vz, track.cityData.buildings, KART_RADIUS_M);
    nextX = bHit.x;
    nextZ = bHit.z;
    vx = bHit.vx;
    vz = bHit.vz;
    wallHitSpeed = Math.max(wallHitSpeed, bHit.hitSpeed);
  }

  const speedMs = Math.hypot(vx, vz);
  const speedKmh = speedMs * 3.6;

  const progress = racer.finished
    ? {
        segmentIndex: racer.segmentIndex,
        sectorMask: racer.sectorMask,
        lap: racer.lap,
        lapProgress: 1,
        totalProgress: 1,
        isWrongWay: false,
        finished: true,
      }
    : update3DTrackProgress({
        x: nextX,
        z: nextZ,
        yaw,
        speedMs,
        prevSegmentIndex: racer.segmentIndex,
        prevSectorMask: racer.sectorMask,
        prevLap: racer.lap,
        prevLapProgress: racer.lapProgress,
        track,
      });

  const targetSteerAngle = steerRaw * 0.36;
  const steerAngle = racer.steerAngle + (targetSteerAngle - racer.steerAngle) * Math.min(1, 14 * cDt);

  return {
    racer: {
      ...racer,
      x: nextX,
      y,
      z: nextZ,
      yaw,
      vx,
      vz,
      speedMs,
      speedKmh,
      steerAngle,
      hopVelocityY: hopVy,
      driftDir,
      driftChargeSec,
      driftTier,
      boostUntil,
      isOffRoad,
      isWrongWay: progress.isWrongWay,
      segmentIndex: progress.segmentIndex,
      sectorMask: progress.sectorMask,
      lap: progress.lap,
      lapProgress: progress.lapProgress,
      totalProgress: progress.totalProgress,
      finished: progress.finished,
      finishTimeMs: progress.finished && racer.finishTimeMs === null ? raceElapsedMs : racer.finishTimeMs,
    },
    miniTurboTriggered,
    hopped,
    wallHitSpeed,
  };
}

/**
 * Resolve pairwise elastic kart-to-kart circle collisions (weighted by kart weightScale)
 * plus Star invincibility knockback spin-out.
 */
export function resolveKartToKartCollisions(
  racers: RacerState[],
  nowMs: number,
  spinOutDurationMs = 1100
): { racers: RacerState[]; bumpRacerIds: string[]; hitRacerIds: string[] } {
  const next = racers.map((r) => ({ ...r }));
  const bumpSet = new Set<string>();
  const hitSet = new Set<string>();
  const minDist = KART_RADIUS_M * 2;

  for (let i = 0; i < next.length; i++) {
    const a = next[i];
    if (a.finished) continue;
    for (let j = i + 1; j < next.length; j++) {
      const b = next[j];
      if (b.finished) continue;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist >= minDist) continue;

      const nx = dist > 1e-5 ? dx / dist : 1;
      const nz = dist > 1e-5 ? dz / dist : 0;
      const overlap = minDist - dist;

      const wA = computeKartStats(a.kart).weightScale;
      const wB = computeKartStats(b.kart).weightScale;
      const shareA = wB / (wA + wB);
      const shareB = wA / (wA + wB);

      a.x -= nx * overlap * shareA;
      a.z -= nz * overlap * shareA;
      b.x += nx * overlap * shareB;
      b.z += nz * overlap * shareB;

      // Relative velocity along collision normal
      const rvx = b.vx - a.vx;
      const rvz = b.vz - a.vz;
      const relNormal = rvx * nx + rvz * nz;
      if (relNormal < 0) {
        const restitution = 0.55;
        const jImp = -(1 + restitution) * relNormal;
        a.vx -= nx * jImp * shareA;
        a.vz -= nz * jImp * shareA;
        b.vx += nx * jImp * shareB;
        b.vz += nz * jImp * shareB;
        a.speedMs = Math.hypot(a.vx, a.vz);
        a.speedKmh = a.speedMs * 3.6;
        b.speedMs = Math.hypot(b.vx, b.vz);
        b.speedKmh = b.speedMs * 3.6;

        if (Math.abs(relNormal) > 2.2) {
          bumpSet.add(a.id);
          bumpSet.add(b.id);
        }
      }

      // Star knockback spin-out
      const aStar = nowMs < a.starUntil;
      const bStar = nowMs < b.starUntil;
      if (aStar && !bStar && nowMs >= b.spinUntil) {
        b.spinUntil = nowMs + spinOutDurationMs;
        hitSet.add(b.id);
      } else if (bStar && !aStar && nowMs >= a.spinUntil) {
        a.spinUntil = nowMs + spinOutDurationMs;
        hitSet.add(a.id);
      }
    }
  }

  return {
    racers: next,
    bumpRacerIds: Array.from(bumpSet),
    hitRacerIds: Array.from(hitSet),
  };
}
