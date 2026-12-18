import { closestPointOn3DTrack, latLngToWorldXZ } from './geo3d';
import type {
  CitySceneData,
  LatLng,
  OsmBuilding3D,
  OsmBuildingKind,
  OsmPolygon3D,
  TrackData3D,
  XZPoint,
} from './types';

export interface GeoBoundingBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

interface OverpassNode {
  type: 'node';
  id: number;
  lat: number;
  lon: number;
}

interface OverpassWay {
  type: 'way';
  id: number;
  nodes: number[];
  tags?: Record<string, string>;
}

export interface OverpassJsonResponse {
  elements?: Array<OverpassNode | OverpassWay | { type: string }>;
}

function seededHash(a: number, b: number): number {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Compute WGS84 bounding box around the track points with meter margin (default 155m).
 */
export function computeTrackBoundingBox(points: LatLng[], marginM = 155): GeoBoundingBox {
  if (points.length === 0) {
    return { south: 35.678, west: 139.758, north: 35.687, east: 139.769 };
  }
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }

  const midLatRad = (((minLat + maxLat) * 0.5) * Math.PI) / 180;
  const dLat = marginM / 111320;
  const dLng = marginM / (111320 * Math.max(0.2, Math.cos(midLatRad)));

  return {
    south: minLat - dLat,
    west: minLng - dLng,
    north: maxLat + dLat,
    east: maxLng + dLng,
  };
}

function polygonAreaXZ(pts: XZPoint[]): number {
  if (pts.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.z - b.x * a.z;
  }
  return Math.abs(area) * 0.5;
}

function polygonCentroidXZ(pts: XZPoint[]): XZPoint {
  if (pts.length === 0) return { x: 0, z: 0 };
  let sx = 0;
  let sz = 0;
  for (const p of pts) {
    sx += p.x;
    sz += p.z;
  }
  return { x: sx / pts.length, z: sz / pts.length };
}

function simplifyRing(pts: XZPoint[], maxVertices = 10): XZPoint[] {
  if (pts.length < 3) return pts;
  const clean: XZPoint[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (i === pts.length - 1 && Math.hypot(p.x - pts[0].x, p.z - pts[0].z) < 0.35) {
      continue;
    }
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.z - prev.z) >= 0.4) {
      clean.push({ x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 });
    }
  }
  if (clean.length <= maxVertices) return clean;
  const sampled: XZPoint[] = [];
  for (let i = 0; i < maxVertices; i++) {
    const idx = Math.floor((i * clean.length) / maxVertices);
    sampled.push(clean[idx]);
  }
  return sampled;
}

function classifyOsmBuilding(tags: Record<string, string>, seedVal: number): {
  kind: OsmBuildingKind;
  levels: number;
  heightM: number;
  hasHelipad: boolean;
  label?: string;
} {
  const bTag = (tags.building ?? '').toLowerCase();
  const amenity = (tags.amenity ?? '').toLowerCase();
  const shop = (tags.shop ?? '').toLowerCase();
  const railway = (tags.railway ?? '').toLowerCase();
  const publicTransport = (tags.public_transport ?? '').toLowerCase();

  let parsedHeight = Number.parseFloat((tags.height ?? '').replace(/[^\d.]/g, ''));
  if (!Number.isFinite(parsedHeight) || parsedHeight <= 0) parsedHeight = 0;

  let parsedLevels = Number.parseInt(tags['building:levels'] ?? '', 10);
  if (!Number.isFinite(parsedLevels) || parsedLevels <= 0) parsedLevels = 0;

  let kind: OsmBuildingKind = 'residential';
  if (railway === 'station' || publicTransport === 'station' || bTag === 'train_station') {
    kind = 'station';
  } else if (
    amenity === 'school' ||
    amenity === 'university' ||
    amenity === 'hospital' ||
    amenity === 'townhall' ||
    bTag === 'school' ||
    bTag === 'hospital' ||
    bTag === 'public' ||
    bTag === 'civic'
  ) {
    kind = 'amenity';
  } else if (bTag === 'office' || parsedLevels >= 7 || parsedHeight >= 24) {
    kind = 'office';
  } else if (bTag === 'commercial' || bTag === 'retail' || Boolean(shop)) {
    kind = 'commercial';
  } else if (bTag === 'apartments' || parsedLevels >= 4) {
    kind = 'apartments';
  } else if (bTag === 'house' || bTag === 'detached' || bTag === 'semidetached_house') {
    kind = 'house';
  }

  let levels = parsedLevels;
  if (levels === 0) {
    if (parsedHeight > 0) {
      levels = Math.max(1, Math.round(parsedHeight / 3.5));
    } else if (kind === 'office') {
      levels = 8 + Math.floor(seedVal * 9);
    } else if (kind === 'commercial') {
      levels = 3 + Math.floor(seedVal * 4);
    } else if (kind === 'apartments') {
      levels = 4 + Math.floor(seedVal * 4);
    } else if (kind === 'station' || kind === 'amenity') {
      levels = 3 + Math.floor(seedVal * 2);
    } else if (kind === 'house') {
      levels = 2;
    } else {
      levels = 2 + Math.floor(seedVal * 3);
    }
  }

  const heightM =
    parsedHeight > 0
      ? Math.max(4, Math.min(130, parsedHeight))
      : Math.max(4.5, Math.min(130, levels * 3.5));

  const hasHelipad = kind === 'office' && heightM >= 31 && seedVal > 0.45;

  let label = tags.name || tags['name:ja'] || tags['name:en'] || undefined;
  if (!label && (kind === 'commercial' || kind === 'station' || kind === 'amenity')) {
    if (kind === 'station') label = 'STATION';
    else if (shop === 'convenience' || shop === 'supermarket') label = 'MART 24H';
    else if (amenity === 'hospital') label = 'CLINIC';
    else if (amenity === 'school' || amenity === 'university') label = 'ACADEMY';
    else label = 'PLAZA';
  }

  return { kind, levels, heightM, hasHelipad, label };
}

/**
 * Ensure a building footprint never overlaps the drivable road ribbon or curbs.
 * Pushes/shrinks polygons intersecting track bounds; returns null if wholly trapped on road.
 */
export function clampPolygonClearOfTrack(
  rawPoly: XZPoint[],
  track: TrackData3D
): {
  footprintXZ: XZPoint[];
  centerX: number;
  centerZ: number;
  boundingRadiusM: number;
  minTrackDistM: number;
  facingYaw: number;
} | null {
  if (rawPoly.length < 3 || track.points.length < 2) return null;
  const clearanceM = track.roadWidthM * 0.5 + 2.4;

  let poly = rawPoly.map((p) => ({ ...p }));
  let centroid = polygonCentroidXZ(poly);
  let centerMatch = closestPointOn3DTrack(centroid.x, centroid.z, track.points);

  // If centroid itself is inside or very close to the road corridor, push the whole footprint outward
  if (centerMatch.distanceM < clearanceM + 2.5) {
    if (centerMatch.distanceM < 1.2) return null; // Centered right inside the lane
    const dx = centroid.x - centerMatch.projX;
    const dz = centroid.z - centerMatch.projZ;
    const len = Math.max(1e-6, Math.hypot(dx, dz));
    const pushOut = clearanceM + 3.5 - centerMatch.distanceM;
    const ux = (dx / len) * pushOut;
    const uz = (dz / len) * pushOut;
    poly = poly.map((p) => ({ x: p.x + ux, z: p.z + uz }));
    centroid = polygonCentroidXZ(poly);
    centerMatch = closestPointOn3DTrack(centroid.x, centroid.z, track.points);
  }

  // Push any vertices protruding onto the road radially outward past clearanceM
  for (let i = 0; i < poly.length; i++) {
    const v = poly[i];
    const m = closestPointOn3DTrack(v.x, v.z, track.points, centerMatch.segmentIndex, 35);
    if (m.distanceM < clearanceM) {
      const rx = v.x - m.projX;
      const rz = v.z - m.projZ;
      const rLen = Math.hypot(rx, rz);
      if (rLen > 0.4) {
        const pushScale = (clearanceM + 0.25) / rLen;
        poly[i] = {
          x: Math.round((m.projX + rx * pushScale) * 100) / 100,
          z: Math.round((m.projZ + rz * pushScale) * 100) / 100,
        };
      } else {
        // Fallback toward centroid if vertex sits right on track centerline
        const cx = centroid.x - v.x;
        const cz = centroid.z - v.z;
        const cLen = Math.max(1e-6, Math.hypot(cx, cz));
        poly[i] = {
          x: Math.round((v.x + (cx / cLen) * clearanceM) * 100) / 100,
          z: Math.round((v.z + (cz / cLen) * clearanceM) * 100) / 100,
        };
      }
    }
  }

  if (polygonAreaXZ(poly) < 12) return null;

  centroid = polygonCentroidXZ(poly);
  let maxR = 0;
  for (const p of poly) {
    const d = Math.hypot(p.x - centroid.x, p.z - centroid.z);
    if (d > maxR) maxR = d;
  }

  const finalMatch = closestPointOn3DTrack(centroid.x, centroid.z, track.points, centerMatch.segmentIndex, 40);
  if (finalMatch.distanceM < clearanceM) return null;

  // Yaw pointing from building center back toward nearest road point
  const facingYaw = Math.atan2(finalMatch.projX - centroid.x, finalMatch.projZ - centroid.z);

  return {
    footprintXZ: poly,
    centerX: Math.round(centroid.x * 100) / 100,
    centerZ: Math.round(centroid.z * 100) / 100,
    boundingRadiusM: Math.round(maxR * 100) / 100,
    minTrackDistM: finalMatch.distanceM,
    facingYaw,
  };
}

/**
 * Pure parser transforming raw Overpass API JSON into clamped 3D city geometry.
 */
export function parseOverpassResponse(
  json: OverpassJsonResponse,
  track: TrackData3D,
  maxBuildings = 200
): CitySceneData {
  const elements = Array.isArray(json.elements) ? json.elements : [];
  const nodeMap = new Map<number, LatLng>();
  const ways: OverpassWay[] = [];

  for (const el of elements) {
    if (el.type === 'node') {
      const n = el as OverpassNode;
      if (typeof n.id === 'number' && typeof n.lat === 'number' && typeof n.lon === 'number') {
        nodeMap.set(n.id, { lat: n.lat, lng: n.lon });
      }
    } else if (el.type === 'way') {
      const w = el as OverpassWay;
      if (Array.isArray(w.nodes) && w.nodes.length >= 3) {
        ways.push(w);
      }
    }
  }

  const parsedBuildings: Array<OsmBuilding3D & { _dist: number }> = [];
  const parks: OsmPolygon3D[] = [];
  const waters: OsmPolygon3D[] = [];

  for (const w of ways) {
    const tags = w.tags ?? {};
    const xzPts: XZPoint[] = [];
    for (const nid of w.nodes) {
      const ll = nodeMap.get(nid);
      if (ll) xzPts.push(latLngToWorldXZ(ll, track.origin));
    }
    const ring = simplifyRing(xzPts, 10);
    if (ring.length < 3 || polygonAreaXZ(ring) < 14) continue;

    if (tags.leisure === 'park') {
      if (parks.length < 24) {
        const c = polygonCentroidXZ(ring);
        parks.push({ id: `osm-park-${w.id}`, kind: 'park', footprintXZ: ring, centerX: c.x, centerZ: c.z });
      }
      continue;
    }

    if (tags.natural === 'water' || tags.waterway === 'riverbank') {
      if (waters.length < 12) {
        const c = polygonCentroidXZ(ring);
        waters.push({ id: `osm-water-${w.id}`, kind: 'water', footprintXZ: ring, centerX: c.x, centerZ: c.z });
      }
      continue;
    }

    if (tags.building) {
      const clamped = clampPolygonClearOfTrack(ring, track);
      if (!clamped) continue;
      const seed = seededHash(w.id, clamped.centerX);
      const spec = classifyOsmBuilding(tags, seed);
      parsedBuildings.push({
        id: `osm-bld-${w.id}`,
        kind: spec.kind,
        footprintXZ: clamped.footprintXZ,
        centerX: clamped.centerX,
        centerZ: clamped.centerZ,
        boundingRadiusM: clamped.boundingRadiusM,
        heightM: spec.heightM,
        levels: spec.levels,
        hasHelipad: spec.hasHelipad,
        label: spec.label,
        facingYaw: clamped.facingYaw,
        _dist: clamped.minTrackDistM,
      });
    }
  }

  parsedBuildings.sort((a, b) => a._dist - b._dist);
  const buildings: OsmBuilding3D[] = parsedBuildings.slice(0, maxBuildings).map(({ _dist: _unused, ...b }) => b);

  return {
    source: 'overpass',
    buildings,
    parks,
    waters,
  };
}

function makeRotatedRectFootprint(cx: number, cz: number, w: number, d: number, yaw: number): XZPoint[] {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const corners: Array<[number, number]> = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  return corners.map(([lx, lz]) => ({
    x: Math.round((cx + lx * cosY + lz * sinY) * 100) / 100,
    z: Math.round((cz - lx * sinY + lz * cosY) * 100) / 100,
  }));
}

/**
 * Deterministic procedural 3D city blocks with real polygon footprints (office towers, houses,
 * commercial neon shops, parks) guaranteed clear of track lanes. Used on Overpass timeout/offline.
 */
export function generateProceduralCityData(track: TrackData3D): CitySceneData {
  const buildings: OsmBuilding3D[] = [];
  const parks: OsmPolygon3D[] = [];
  const occupied: Array<{ x: number; z: number; r: number }> = [];
  const halfW = track.roadWidthM * 0.5;

  const canPlace = (x: number, z: number, r: number): boolean => {
    const m = closestPointOn3DTrack(x, z, track.points);
    if (m.distanceM < halfW + r + 3.2) return false;
    for (const o of occupied) {
      if (Math.hypot(x - o.x, z - o.z) < r + o.r + 2.4) return false;
    }
    return true;
  };

  // Landmarks from placeHints first
  track.placeHints.forEach((hint, idx) => {
    if (hint.kind === 'park') {
      const poly = makeRotatedRectFootprint(hint.x, hint.z, 26, 22, 0.2);
      if (canPlace(hint.x, hint.z, 17)) {
        occupied.push({ x: hint.x, z: hint.z, r: 17 });
        parks.push({ id: `proc-park-${idx}`, kind: 'park', footprintXZ: poly, centerX: hint.x, centerZ: hint.z });
      }
      return;
    }
    const w = hint.kind === 'tower' ? 22 : 16;
    const d = hint.kind === 'tower' ? 20 : 14;
    const radius = Math.hypot(w, d) * 0.5;
    if (!canPlace(hint.x, hint.z, radius)) return;
    occupied.push({ x: hint.x, z: hint.z, r: radius });
    const levels = hint.kind === 'tower' ? 14 : hint.kind === 'shop' ? 4 : 9;
    const nearest = closestPointOn3DTrack(hint.x, hint.z, track.points);
    buildings.push({
      id: `proc-hint-${idx}`,
      kind: hint.kind === 'shop' ? 'commercial' : 'office',
      footprintXZ: makeRotatedRectFootprint(hint.x, hint.z, w, d, nearest.tangentYaw),
      centerX: hint.x,
      centerZ: hint.z,
      boundingRadiusM: radius,
      heightM: levels * 3.5,
      levels,
      hasHelipad: hint.kind === 'tower',
      label: hint.name,
      facingYaw: Math.atan2(nearest.projX - hint.x, nearest.projZ - hint.z),
    });
  });

  const stride = Math.max(4, Math.floor(track.points.length / 46));
  const shopLabels = ['APEX MART', 'ROUTE CAFE', 'TURBO GARAGE', 'SKY STATION', 'NEON DINER'];

  for (let i = 2; i < track.points.length - 2; i += stride) {
    const pt = track.points[i];
    const yaw = Math.atan2(pt.tx, pt.tz);

    for (const side of [-1, 1]) {
      const h1 = seededHash(pt.x + side * 17, pt.z);
      const h2 = seededHash(pt.z, pt.x - side * 11);
      const dist = halfW + 14 + h1 * 18;
      const bx = pt.x + pt.nx * side * dist;
      const bz = pt.z + pt.nz * side * dist;

      // Occasional roadside urban park
      if (h1 > 0.84 && parks.length < 10 && canPlace(bx, bz, 14)) {
        occupied.push({ x: bx, z: bz, r: 14 });
        parks.push({
          id: `proc-park-${i}-${side}`,
          kind: 'park',
          footprintXZ: makeRotatedRectFootprint(bx, bz, 18, 16, yaw),
          centerX: bx,
          centerZ: bz,
        });
        continue;
      }

      const roll = seededHash(bx, bz);
      let kind: OsmBuildingKind = 'residential';
      let levels = 3;
      let w = 11 + h1 * 9;
      let d = 10 + h2 * 8;
      let label: string | undefined;

      if (roll > 0.72) {
        kind = 'office';
        levels = 8 + Math.floor(h2 * 8);
        w = 14 + h1 * 10;
        d = 13 + h2 * 9;
      } else if (roll > 0.48) {
        kind = 'commercial';
        levels = 3 + Math.floor(h1 * 3);
        label = shopLabels[(i + (side > 0 ? 1 : 0)) % shopLabels.length];
      } else if (roll > 0.25) {
        kind = 'apartments';
        levels = 4 + Math.floor(h2 * 4);
      } else {
        kind = 'house';
        levels = 2;
        w = 8.5 + h1 * 4;
        d = 8 + h2 * 3.5;
      }

      const radius = Math.hypot(w, d) * 0.5;
      if (!canPlace(bx, bz, radius)) continue;
      occupied.push({ x: bx, z: bz, r: radius });

      const footprint = makeRotatedRectFootprint(bx, bz, w, d, yaw);
      buildings.push({
        id: `proc-bld-${i}-${side}`,
        kind,
        footprintXZ: footprint,
        centerX: bx,
        centerZ: bz,
        boundingRadiusM: radius,
        heightM: levels * 3.5,
        levels,
        hasHelipad: kind === 'office' && levels >= 10 && h1 > 0.4,
        label,
        facingYaw: Math.atan2(pt.x - bx, pt.z - bz),
      });
    }
  }

  return {
    source: 'procedural',
    buildings: buildings.slice(0, 180),
    parks,
    waters: [],
  };
}

/**
 * Fetch real OSM building/park/water polygons from Overpass API with a strict 5-second timeout.
 * Falls back immediately to procedural 3D city generation on timeout, rate-limit, or error.
 */
export async function fetchOverpassCityData(
  track: TrackData3D,
  timeoutMs = 5000
): Promise<CitySceneData> {
  if (typeof fetch === 'undefined' || track.points.length < 2) {
    return generateProceduralCityData(track);
  }

  const bbox = computeTrackBoundingBox(track.points, 150);
  const bboxStr = `${bbox.south.toFixed(6)},${bbox.west.toFixed(6)},${bbox.north.toFixed(6)},${bbox.east.toFixed(6)}`;
  const query = `[out:json][timeout:4];(way["building"](${bboxStr});way["leisure"="park"](${bboxStr});way["natural"="water"](${bboxStr});way["waterway"="riverbank"](${bboxStr}););(._;>;);out body;`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!res.ok) {
      return generateProceduralCityData(track);
    }
    const json = (await res.json()) as OverpassJsonResponse;
    const parsed = parseOverpassResponse(json, track, 200);
    if (parsed.buildings.length < 6) {
      const fallback = generateProceduralCityData(track);
      return {
        source: parsed.buildings.length > 0 ? 'overpass' : 'procedural',
        buildings: [...parsed.buildings, ...fallback.buildings].slice(0, 180),
        parks: parsed.parks.length > 0 ? parsed.parks : fallback.parks,
        waters: parsed.waters,
      };
    }
    return parsed;
  } catch {
    return generateProceduralCityData(track);
  } finally {
    clearTimeout(timer);
  }
}
