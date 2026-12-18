import type { LatLng, PlaceHint, RaceMode, TrackData3D, TrackPoint3D } from './types';

const EARTH_RADIUS_M = 6371000;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export interface OfflineCitySpot {
  id: string;
  name: string;
  center: LatLng;
  waterPolygon?: LatLng[];
  parkPolygons?: LatLng[][];
  arterialRoads: LatLng[][];
  landmarks: Array<{ name: string; lat: number; lng: number; kind: PlaceHint['kind'] }>;
}

/**
 * Built-in offline Tokyo/Japan city vector maps so Course Builder works with ZERO external fetch() calls
 * when Google Maps API key is not entered or offline.
 */
export const OFFLINE_CITIES: OfflineCitySpot[] = [
  {
    id: 'tokyo',
    name: '東京駅・丸の内',
    center: { lat: 35.6812, lng: 139.7645 },
    waterPolygon: [
      { lat: 35.6865, lng: 139.7565 },
      { lat: 35.6865, lng: 139.7586 },
      { lat: 35.6775, lng: 139.7584 },
      { lat: 35.6775, lng: 139.7563 },
    ],
    parkPolygons: [
      [
        { lat: 35.6858, lng: 139.7510 },
        { lat: 35.6858, lng: 139.7562 },
        { lat: 35.6775, lng: 139.7562 },
        { lat: 35.6775, lng: 139.7510 },
      ],
    ],
    arterialRoads: [
      // Hibiya Dori (N-S)
      [{ lat: 35.676, lng: 139.7602 }, { lat: 35.687, lng: 139.7608 }],
      // Marunouchi Naka-Dori (N-S)
      [{ lat: 35.676, lng: 139.7632 }, { lat: 35.687, lng: 139.7638 }],
      // Sotobori / Tokyo Station West (N-S)
      [{ lat: 35.676, lng: 139.7658 }, { lat: 35.687, lng: 139.7664 }],
      // Yaesu Dori (N-S)
      [{ lat: 35.676, lng: 139.7705 }, { lat: 35.687, lng: 139.7712 }],
      // Gyoko Dori (E-W)
      [{ lat: 35.6815, lng: 139.758 }, { lat: 35.6815, lng: 139.774 }],
      // Eitai Dori (E-W)
      [{ lat: 35.6848, lng: 139.758 }, { lat: 35.6848, lng: 139.774 }],
      // Babasaki / Kajicho Dori (E-W)
      [{ lat: 35.6784, lng: 139.758 }, { lat: 35.6784, lng: 139.774 }],
    ],
    landmarks: [
      { name: '丸の内ビルディング', lat: 35.6813, lng: 139.7638, kind: 'tower' },
      { name: '新丸の内ビル', lat: 35.6825, lng: 139.7640, kind: 'tower' },
      { name: 'JPタワー KITTE', lat: 35.6797, lng: 139.7648, kind: 'shop' },
      { name: '大手町パークビル', lat: 35.6852, lng: 139.7634, kind: 'office' },
      { name: '東京国際フォーラム', lat: 35.6768, lng: 139.7637, kind: 'office' },
    ],
  },
  {
    id: 'shibuya',
    name: '渋谷駅周辺',
    center: { lat: 35.6585, lng: 139.7016 },
    arterialRoads: [
      [{ lat: 35.654, lng: 139.6985 }, { lat: 35.663, lng: 139.6995 }],
      [{ lat: 35.654, lng: 139.7018 }, { lat: 35.663, lng: 139.7024 }],
      [{ lat: 35.654, lng: 139.7052 }, { lat: 35.663, lng: 139.7058 }],
      [{ lat: 35.6582, lng: 139.695 }, { lat: 35.6592, lng: 139.709 }],
      [{ lat: 35.6615, lng: 139.695 }, { lat: 35.6612, lng: 139.709 }],
      [{ lat: 35.6556, lng: 139.695 }, { lat: 35.6556, lng: 139.709 }],
    ],
    landmarks: [
      { name: '渋谷スクランブルスクエア', lat: 35.6584, lng: 139.7022, kind: 'tower' },
      { name: '渋谷ヒカリエ', lat: 35.6590, lng: 139.7035, kind: 'shop' },
      { name: 'SHIBUYA109', lat: 35.6596, lng: 139.6987, kind: 'shop' },
    ],
  },
  {
    id: 'odaiba',
    name: 'お台場ベイエリア',
    center: { lat: 35.6275, lng: 139.7760 },
    waterPolygon: [
      { lat: 35.635, lng: 139.766 },
      { lat: 35.635, lng: 139.772 },
      { lat: 35.621, lng: 139.772 },
      { lat: 35.621, lng: 139.766 },
    ],
    arterialRoads: [
      [{ lat: 35.622, lng: 139.773 }, { lat: 35.633, lng: 139.774 }],
      [{ lat: 35.622, lng: 139.777 }, { lat: 35.633, lng: 139.778 }],
      [{ lat: 35.622, lng: 139.781 }, { lat: 35.633, lng: 139.782 }],
      [{ lat: 35.625, lng: 139.771 }, { lat: 35.625, lng: 139.785 }],
      [{ lat: 35.6285, lng: 139.771 }, { lat: 35.6285, lng: 139.785 }],
      [{ lat: 35.6315, lng: 139.771 }, { lat: 35.6315, lng: 139.785 }],
    ],
    landmarks: [
      { name: 'アクアシティお台場', lat: 35.6280, lng: 139.7732, kind: 'shop' },
      { name: 'フジテレビ本社', lat: 35.6272, lng: 139.7742, kind: 'tower' },
      { name: 'ダイバーシティ東京', lat: 35.6250, lng: 139.7755, kind: 'shop' },
    ],
  },
  {
    id: 'yokohama',
    name: '横浜みなとみらい',
    center: { lat: 35.4550, lng: 139.6325 },
    arterialRoads: [
      [{ lat: 35.449, lng: 139.629 }, { lat: 35.461, lng: 139.630 }],
      [{ lat: 35.449, lng: 139.633 }, { lat: 35.461, lng: 139.634 }],
      [{ lat: 35.449, lng: 139.637 }, { lat: 35.461, lng: 139.638 }],
      [{ lat: 35.452, lng: 139.626 }, { lat: 35.452, lng: 139.641 }],
      [{ lat: 35.456, lng: 139.626 }, { lat: 35.456, lng: 139.641 }],
      [{ lat: 35.459, lng: 139.626 }, { lat: 35.459, lng: 139.641 }],
    ],
    landmarks: [
      { name: '横浜ランドマークタワー', lat: 35.4549, lng: 139.6313, kind: 'tower' },
      { name: 'クイーンズスクエア', lat: 35.4566, lng: 139.6333, kind: 'shop' },
    ],
  },
];

export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const s1 = Math.sin(dLat * 0.5);
  const s2 = Math.sin(dLng * 0.5);
  const h = s1 * s1 + Math.cos(lat1) * Math.cos(lat2) * s2 * s2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Convert WGS84 LatLng into Three.js world XZ meters relative to `origin`.
 * +X = East, -Z = North (+Z = South), 1.0 unit = 1 meter.
 */
export function latLngToWorldXZ(point: LatLng, origin: LatLng): { x: number; z: number } {
  const cosLat = Math.cos(origin.lat * DEG_TO_RAD);
  const x = (point.lng - origin.lng) * DEG_TO_RAD * EARTH_RADIUS_M * cosLat;
  const north = (point.lat - origin.lat) * DEG_TO_RAD * EARTH_RADIUS_M;
  return { x: x === 0 ? 0 : x, z: north === 0 ? 0 : -north };
}

export function worldXZToLatLng(x: number, z: number, origin: LatLng): LatLng {
  const cosLat = Math.max(1e-6, Math.cos(origin.lat * DEG_TO_RAD));
  const lat = origin.lat + (-z / EARTH_RADIUS_M) * RAD_TO_DEG;
  const lng = origin.lng + (x / (EARTH_RADIUS_M * cosLat)) * RAD_TO_DEG;
  return { lat, lng };
}

/**
 * Offline fallback road-grid router: converts consecutive waypoints into realistic arterial L/chamfered street paths
 * so users always get real turning corners even without a Google Maps API key.
 */
export function routeOnStreetGrid(waypoints: LatLng[], mode: RaceMode): LatLng[] {
  if (waypoints.length < 2) return waypoints;
  const sequence = mode === 'circuit' ? [...waypoints, waypoints[0]] : [...waypoints];
  const raw: LatLng[] = [sequence[0]];

  for (let i = 1; i < sequence.length; i++) {
    const a = sequence[i - 1];
    const b = sequence[i];
    const dLat = b.lat - a.lat;
    const dLng = b.lng - a.lng;
    const dist = distanceMeters(a, b);

    if (dist > 45 && Math.abs(dLat) > 0.00015 && Math.abs(dLng) > 0.00015) {
      // Create smooth street-grid corner (alternate horizontal-first / vertical-first by segment index)
      const elbow: LatLng =
        i % 2 === 1
          ? { lat: a.lat + dLat * 0.15, lng: b.lng }
          : { lat: b.lat, lng: a.lng + dLng * 0.15 };
      const preElbow: LatLng = {
        lat: a.lat + (elbow.lat - a.lat) * 0.85,
        lng: a.lng + (elbow.lng - a.lng) * 0.85,
      };
      const postElbow: LatLng = {
        lat: elbow.lat + (b.lat - elbow.lat) * 0.15,
        lng: elbow.lng + (b.lng - elbow.lng) * 0.15,
      };
      raw.push(preElbow, elbow, postElbow, b);
    } else {
      raw.push(b);
    }
  }
  return raw;
}

/**
 * Densify and smooth raw LatLng route coordinates into real-meter TrackPoint3D[] (1 unit = 1m).
 */
export function build3DTrackData(params: {
  waypoints: LatLng[];
  rawCoords: LatLng[];
  mode: RaceMode;
  totalLaps: number;
  roadWidthM?: number;
  rawPlaces?: Array<{ name: string; lat: number; lng: number; kind?: PlaceHint['kind'] }>;
}): TrackData3D {
  const {
    waypoints,
    rawCoords,
    mode,
    totalLaps,
    roadWidthM = 11,
    rawPlaces = [],
  } = params;

  const origin = rawCoords[0] ?? waypoints[0] ?? { lat: 35.6812, lng: 139.7645 };
  const meterPts: Array<{ lat: number; lng: number; x: number; z: number }> = [];

  for (let i = 0; i < rawCoords.length; i++) {
    const curr = rawCoords[i];
    const { x, z } = latLngToWorldXZ(curr, origin);
    if (meterPts.length === 0) {
      meterPts.push({ ...curr, x, z });
      continue;
    }
    const prev = meterPts[meterPts.length - 1];
    const segLen = Math.hypot(x - prev.x, z - prev.z);
    if (segLen < 0.8) continue;

    // Resample to ~5m spacing for smooth curves & accurate collision
    const steps = Math.max(1, Math.ceil(segLen / 5));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      meterPts.push({
        lat: prev.lat + (curr.lat - prev.lat) * t,
        lng: prev.lng + (curr.lng - prev.lng) * t,
        x: prev.x + (x - prev.x) * t,
        z: prev.z + (z - prev.z) * t,
      });
    }
  }

  // Light corner smoothing pass (keep endpoints locked)
  const smoothed = meterPts.map((p) => ({ ...p }));
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < smoothed.length - 1; i++) {
      smoothed[i].x = smoothed[i - 1].x * 0.22 + smoothed[i].x * 0.56 + smoothed[i + 1].x * 0.22;
      smoothed[i].z = smoothed[i - 1].z * 0.22 + smoothed[i].z * 0.56 + smoothed[i + 1].z * 0.22;
    }
  }

  const points: TrackPoint3D[] = [];
  let cumulative = 0;

  for (let i = 0; i < smoothed.length; i++) {
    const p = smoothed[i];
    if (i > 0) {
      cumulative += Math.hypot(p.x - smoothed[i - 1].x, p.z - smoothed[i - 1].z);
    }

    const prev = smoothed[Math.max(0, i - 1)];
    const next = smoothed[Math.min(smoothed.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz);
    if (len > 1e-6) {
      tx /= len;
      tz /= len;
    } else {
      tx = 0;
      tz = -1;
    }
    // Right-hand perpendicular in XZ plane when forward is (tx, tz) and Up is +Y:
    // cross((tx, 0, tz), (0, 1, 0)) = (-tz, 0, tx) -> right is (-tz, tx)
    const nx = -tz;
    const nz = tx;

    points.push({
      lat: p.lat,
      lng: p.lng,
      x: p.x,
      z: p.z,
      tx,
      tz,
      nx,
      nz,
      distFromStartM: cumulative,
    });
  }

  const placeHints: PlaceHint[] = rawPlaces.map((pl) => {
    const xz = latLngToWorldXZ({ lat: pl.lat, lng: pl.lng }, origin);
    return {
      name: pl.name,
      x: xz.x,
      z: xz.z,
      kind: pl.kind ?? 'office',
    };
  });

  return {
    origin,
    waypoints,
    points,
    totalLengthM: cumulative,
    roadWidthM,
    mode,
    totalLaps: mode === 'circuit' ? Math.max(1, Math.min(5, totalLaps)) : 1,
    isClosed: mode === 'circuit',
    placeHints,
  };
}

export interface Closest3DMatch {
  segmentIndex: number;
  distanceM: number;
  projX: number;
  projZ: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  trackDistanceM: number;
  tangentYaw: number; // yaw where forward = (sin(yaw), cos(yaw))
}

export function closestPointOn3DTrack(
  x: number,
  z: number,
  points: TrackPoint3D[],
  hintIndex?: number,
  windowRadius = 45
): Closest3DMatch {
  if (points.length === 0) {
    return {
      segmentIndex: 0,
      distanceM: 0,
      projX: x,
      projZ: z,
      tx: 0,
      tz: -1,
      nx: 1,
      nz: 0,
      trackDistanceM: 0,
      tangentYaw: Math.PI,
    };
  }
  if (points.length === 1) {
    const p = points[0];
    return {
      segmentIndex: 0,
      distanceM: Math.hypot(x - p.x, z - p.z),
      projX: p.x,
      projZ: p.z,
      tx: p.tx,
      tz: p.tz,
      nx: p.nx,
      nz: p.nz,
      trackDistanceM: 0,
      tangentYaw: Math.atan2(p.tx, p.tz),
    };
  }

  const segCount = points.length - 1;
  const search = (start: number, end: number) => {
    let bestDistSq = Infinity;
    let bestSeg = 0;
    let bestT = 0;

    for (let i = start; i <= end; i++) {
      const idx = ((i % segCount) + segCount) % segCount;
      const a = points[idx];
      const b = points[idx + 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const abLenSq = abx * abx + abz * abz;
      let t = 0;
      if (abLenSq > 1e-8) {
        t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / abLenSq));
      }
      const px = a.x + abx * t;
      const pz = a.z + abz * t;
      const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestSeg = idx;
        bestT = t;
      }
    }
    return { bestDistSq, bestSeg, bestT };
  };

  let res =
    hintIndex !== undefined
      ? search(hintIndex - windowRadius, hintIndex + windowRadius)
      : search(0, segCount - 1);

  if (hintIndex !== undefined && res.bestDistSq > 40 * 40) {
    const full = search(0, segCount - 1);
    if (full.bestDistSq < res.bestDistSq) res = full;
  }

  const a = points[res.bestSeg];
  const b = points[res.bestSeg + 1];
  const projX = a.x + (b.x - a.x) * res.bestT;
  const projZ = a.z + (b.z - a.z) * res.bestT;
  let tx = b.x - a.x;
  let tz = b.z - a.z;
  const len = Math.hypot(tx, tz);
  if (len > 1e-6) {
    tx /= len;
    tz /= len;
  } else {
    tx = a.tx;
    tz = a.tz;
  }
  const trackDistanceM = a.distFromStartM + (b.distFromStartM - a.distFromStartM) * res.bestT;

  return {
    segmentIndex: res.bestSeg,
    distanceM: Math.sqrt(res.bestDistSq),
    projX,
    projZ,
    tx,
    tz,
    nx: -tz,
    nz: tx,
    trackDistanceM,
    tangentYaw: Math.atan2(tx, tz),
  };
}

export function normalizeYawDiff(target: number, current: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export interface Progress3DResult {
  segmentIndex: number;
  sectorMask: number;
  lap: number;
  lapProgress: number;
  totalProgress: number;
  isWrongWay: boolean;
  finished: boolean;
}

export function update3DTrackProgress(params: {
  x: number;
  z: number;
  yaw: number;
  speedMs: number;
  prevSegmentIndex: number;
  prevSectorMask?: number;
  prevLap: number;
  prevLapProgress: number;
  track: TrackData3D;
}): Progress3DResult {
  const {
    x,
    z,
    yaw,
    speedMs,
    prevSegmentIndex,
    prevSectorMask = 0,
    prevLap,
    prevLapProgress,
    track,
  } = params;
  const totalLen = Math.max(1, track.totalLengthM);
  // Bounded local window prevents jumping across non-adjacent route loops
  const match = closestPointOn3DTrack(x, z, track.points, prevSegmentIndex, 18);

  const rawProgress = Math.max(0, Math.min(1, match.trackDistanceM / totalLen));
  const yawDiff = Math.abs(normalizeYawDiff(match.tangentYaw, yaw));
  const isWrongWay = speedMs > 4 && yawDiff > Math.PI * 0.62;

  let lap = prevLap;
  let lapProgress = rawProgress;
  let sectorMask = prevSectorMask;
  let finished = false;

  // Record mandatory mid-lap sectors only when not going wrong-way
  if (!isWrongWay) {
    if (rawProgress >= 0.28 && rawProgress <= 0.64) {
      sectorMask |= 0b01;
    }
    if (rawProgress >= 0.6 && rawProgress <= 0.95 && (sectorMask & 0b01) !== 0) {
      sectorMask |= 0b10;
    }
  }

  const passedAllSectors = (sectorMask & 0b11) === 0b11;

  if (track.mode === 'circuit') {
    // Crossing start/finish requires having completed both mid-course sectors and moving forward
    if (prevLapProgress > 0.78 && rawProgress < 0.22 && !isWrongWay && passedAllSectors) {
      if (lap >= track.totalLaps) {
        lap = track.totalLaps;
        lapProgress = 1;
        finished = true;
      } else {
        lap += 1;
        sectorMask = 0;
      }
    } else if (prevLapProgress < 0.22 && rawProgress > 0.78) {
      // Prevent reversing across start line from jumping progress to ~99%
      lapProgress = prevLapProgress;
    } else if (!passedAllSectors && prevLapProgress > 0.78 && rawProgress < 0.22) {
      // Prevent shortcutting straight across start/finish without passing mid-track sectors
      lapProgress = prevLapProgress;
    }
  } else {
    if (rawProgress >= 0.97 && prevLapProgress > 0.7 && passedAllSectors) {
      lapProgress = 1;
      finished = true;
    }
  }

  const totalLaps = track.mode === 'circuit' ? track.totalLaps : 1;
  const totalProgress = finished
    ? 1
    : Math.max(0, Math.min(1, (lap - 1 + lapProgress) / totalLaps));

  return {
    segmentIndex: match.segmentIndex,
    sectorMask,
    lap,
    lapProgress,
    totalProgress,
    isWrongWay,
    finished,
  };
}
