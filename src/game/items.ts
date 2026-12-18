import { closestPointOn3DTrack } from './geo3d';
import type {
  BananaEntity,
  CoinEntity,
  ItemBoxEntity,
  KartItemType,
  RacerState,
  ShellEntity,
  TrackData3D,
} from './types';

export const ITEM_BOX_RESPAWN_MS = 6000;
export const COIN_RESPAWN_MS = 7500;
export const ITEM_ROULETTE_MS = 1150;
export const MUSHROOM_BOOST_MS = 2200;
export const STAR_DURATION_MS = 6500;
export const SPIN_OUT_MS = 1100;
export const THUNDER_SHRINK_MS = 3800;

export const ITEM_META: Record<
  KartItemType,
  { label: string; shortLabel: string; color: string }
> = {
  mushroom: { label: 'ダッシュキノコ', shortLabel: 'MUSHROOM', color: '#ef4444' },
  shell: { label: 'ミドリこうら', shortLabel: 'SHELL', color: '#22c55e' },
  banana: { label: 'バナナ', shortLabel: 'BANANA', color: '#eab308' },
  thunder: { label: 'サンダー', shortLabel: 'THUNDER', color: '#38bdf8' },
  star: { label: 'スーパースター', shortLabel: 'STAR', color: '#facc15' },
};

/**
 * Spawn rows of 3 rainbow Item Boxes across the road width at balanced intervals along the track.
 */
export function spawnItemBoxes3D(track: TrackData3D): ItemBoxEntity[] {
  if (track.points.length < 6 || track.totalLengthM < 120) return [];

  const rowCount = Math.max(2, Math.min(8, Math.floor(track.totalLengthM / 220)));
  const startFrac = 0.1;
  const endFrac = track.isClosed ? 0.88 : 0.85;
  const span = endFrac - startFrac;

  const boxes: ItemBoxEntity[] = [];
  for (let r = 0; r < rowCount; r++) {
    const frac = startFrac + (span * (r + 0.5)) / rowCount;
    const targetDist = track.totalLengthM * frac;
    const pt =
      track.points.find((p) => p.distFromStartM >= targetDist) ??
      track.points[Math.floor(track.points.length * frac)];
    if (!pt) continue;

    // 3 boxes across road width (-3.0m, 0m, +3.0m)
    const offsets = [-3.0, 0, 3.0];
    offsets.forEach((off, laneIdx) => {
      boxes.push({
        id: `box-${r}-${laneIdx}`,
        x: pt.x + pt.nx * off,
        z: pt.z + pt.nz * off,
        active: true,
        respawnAt: 0,
      });
    });
  }

  return boxes;
}

/**
 * Spawn collectible gold coins in sleek curved lines along corners & straights.
 */
export function spawnCoins3D(track: TrackData3D): CoinEntity[] {
  if (track.points.length < 6 || track.totalLengthM < 100) return [];

  const clusterCount = Math.max(4, Math.min(12, Math.floor(track.totalLengthM / 135)));
  const startFrac = 0.06;
  const endFrac = track.isClosed ? 0.94 : 0.92;
  const span = endFrac - startFrac;
  const coins: CoinEntity[] = [];

  for (let c = 0; c < clusterCount; c++) {
    const baseFrac = startFrac + (span * (c + 0.5)) / clusterCount;
    const laneSign = c % 2 === 0 ? -1 : 1;
    const laneOffset = laneSign * 2.3;

    // Place a line of 3 coins slightly spaced along the racing line
    for (let k = -1; k <= 1; k++) {
      const targetDist = Math.max(
        10,
        Math.min(track.totalLengthM - 10, track.totalLengthM * baseFrac + k * 7.5)
      );
      const pt =
        track.points.find((p) => p.distFromStartM >= targetDist) ??
        track.points[Math.floor(track.points.length * baseFrac)];
      if (!pt) continue;

      coins.push({
        id: `coin-${c}-${k + 1}`,
        x: pt.x + pt.nx * laneOffset,
        z: pt.z + pt.nz * laneOffset,
        active: true,
        respawnAt: 0,
      });
    }
  }

  return coins;
}

export function checkCoinPickup3D(
  racer: RacerState,
  coins: CoinEntity[],
  nowMs: number,
  pickupRadiusM = 2.2
): { coin: CoinEntity | null; updated: CoinEntity[] } {
  let picked: CoinEntity | null = null;
  const updated = coins.map((c) => {
    if (!c.active || picked) return c;
    const dist = Math.hypot(racer.x - c.x, racer.z - c.z);
    if (dist <= pickupRadiusM) {
      picked = { ...c, active: false, respawnAt: nowMs + COIN_RESPAWN_MS };
      return picked;
    }
    return c;
  });

  return { coin: picked, updated: picked ? updated : coins };
}

export function tickCoinRespawns3D(
  coins: CoinEntity[],
  nowMs: number
): { updated: CoinEntity[]; respawnedIds: string[] } {
  const respawnedIds: string[] = [];
  let changed = false;

  const updated = coins.map((c) => {
    if (!c.active && c.respawnAt > 0 && nowMs >= c.respawnAt) {
      changed = true;
      respawnedIds.push(c.id);
      return { ...c, active: true, respawnAt: 0 };
    }
    return c;
  });

  return { updated: changed ? updated : coins, respawnedIds };
}

/**
 * Pick an item weighted by racer rank (leaders get defense, trailing racers get speed/offense).
 */
export function rollItemForRank(rank: number, totalRacers: number, rand = Math.random()): KartItemType {
  const rel = totalRacers <= 1 ? 0.5 : (rank - 1) / (totalRacers - 1);
  if (rel <= 0.25) {
    if (rand < 0.45) return 'banana';
    if (rand < 0.8) return 'shell';
    return 'mushroom';
  }
  if (rel <= 0.65) {
    if (rand < 0.32) return 'mushroom';
    if (rand < 0.65) return 'shell';
    if (rand < 0.84) return 'banana';
    if (rand < 0.94) return 'star';
    return 'thunder';
  }
  if (rand < 0.35) return 'mushroom';
  if (rand < 0.62) return 'star';
  if (rand < 0.84) return 'thunder';
  return 'shell';
}

export function checkItemBoxPickup3D(
  racer: RacerState,
  boxes: ItemBoxEntity[],
  nowMs: number,
  pickupRadiusM = 2.6
): { box: ItemBoxEntity | null; updated: ItemBoxEntity[] } {
  if (racer.heldItem !== null || racer.rouletteUntil > nowMs) {
    return { box: null, updated: boxes };
  }

  let picked: ItemBoxEntity | null = null;
  const updated = boxes.map((b) => {
    if (!b.active || picked) return b;
    const dist = Math.hypot(racer.x - b.x, racer.z - b.z);
    if (dist <= pickupRadiusM) {
      picked = { ...b, active: false, respawnAt: nowMs + ITEM_BOX_RESPAWN_MS };
      return picked;
    }
    return b;
  });

  return { box: picked, updated: picked ? updated : boxes };
}

export function tickItemBoxRespawns3D(
  boxes: ItemBoxEntity[],
  nowMs: number
): { updated: ItemBoxEntity[]; respawnedIds: string[] } {
  const respawnedIds: string[] = [];
  let changed = false;

  const updated = boxes.map((b) => {
    if (!b.active && b.respawnAt > 0 && nowMs >= b.respawnAt) {
      changed = true;
      respawnedIds.push(b.id);
      return { ...b, active: true, respawnAt: 0 };
    }
    return b;
  });

  return { updated: changed ? updated : boxes, respawnedIds };
}

/**
 * Step green shells: move fast forward, bounce off track outer curbs, and detect hits against racers.
 */
export function stepShells3D(params: {
  shells: ShellEntity[];
  racers: RacerState[];
  track: TrackData3D;
  dt: number;
  nowMs: number;
}): {
  shells: ShellEntity[];
  hitRacerIds: string[];
  removedShellIds: string[];
} {
  const { shells, racers, track, dt, nowMs } = params;
  const cDt = Math.min(dt, 0.05);
  const hitRacerIds: string[] = [];
  const removedShellIds: string[] = [];
  const nextShells: ShellEntity[] = [];

  const wallBoundM = track.roadWidthM * 0.5 + 1.35;

  for (const shell of shells) {
    if (nowMs >= shell.expiresAt) {
      removedShellIds.push(shell.id);
      continue;
    }

    let x = shell.x + shell.vx * cDt;
    let z = shell.z + shell.vz * cDt;
    let vx = shell.vx;
    let vz = shell.vz;
    let bouncesLeft = shell.bouncesLeft;

    const match = closestPointOn3DTrack(x, z, track.points);
    if (match.distanceM > wallBoundM) {
      if (bouncesLeft <= 0) {
        removedShellIds.push(shell.id);
        continue;
      }
      const nx = (x - match.projX) / Math.max(1e-6, match.distanceM);
      const nz = (z - match.projZ) / Math.max(1e-6, match.distanceM);
      const dot = vx * nx + vz * nz;
      if (dot > 0) {
        vx -= 2 * dot * nx;
        vz -= 2 * dot * nz;
      }
      x = match.projX + nx * (wallBoundM - 0.3);
      z = match.projZ + nz * (wallBoundM - 0.3);
      bouncesLeft -= 1;
    }

    let hit = false;
    for (const r of racers) {
      if (r.finished || nowMs < r.spinUntil || nowMs < r.starUntil) continue;
      if (r.id === shell.ownerId && shell.expiresAt - nowMs > 7600) continue;
      const d = Math.hypot(r.x - x, r.z - z);
      // Matches kart half-width (~0.95m) + shell radius (~0.62m)
      if (d <= 1.6) {
        hit = true;
        hitRacerIds.push(r.id);
        break;
      }
    }

    if (hit) {
      removedShellIds.push(shell.id);
      continue;
    }

    nextShells.push({ ...shell, x, z, vx, vz, bouncesLeft });
  }

  return { shells: nextShells, hitRacerIds, removedShellIds };
}

export function checkBananaHits3D(params: {
  bananas: BananaEntity[];
  racers: RacerState[];
  nowMs: number;
}): {
  bananas: BananaEntity[];
  hitRacerIds: string[];
  removedBananaIds: string[];
} {
  const { bananas, racers, nowMs } = params;
  const hitRacerIds: string[] = [];
  const removedBananaIds: string[] = [];
  const nextBananas: BananaEntity[] = [];

  for (const ban of bananas) {
    let triggered = false;
    for (const r of racers) {
      if (r.finished || nowMs < r.spinUntil || nowMs < r.starUntil) continue;
      if (r.id === ban.ownerId && nowMs - ban.placedAt < 650) continue;
      const d = Math.hypot(r.x - ban.x, r.z - ban.z);
      // Matches kart half-width (~0.95m) + banana cone radius (~0.52m)
      if (d <= 1.48) {
        triggered = true;
        hitRacerIds.push(r.id);
        removedBananaIds.push(ban.id);
        break;
      }
    }
    if (!triggered) nextBananas.push(ban);
  }

  return { bananas: nextBananas, hitRacerIds, removedBananaIds };
}
