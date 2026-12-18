import { distanceMeters } from './geo3d';
import type { LatLng, RaceMode } from './types';

export interface PlaceSearchResult {
  name: string;
  lat: number;
  lng: number;
  source: 'nominatim' | 'pluscode' | 'coords' | 'gazetteer';
}

export interface OsrmRouteResult {
  coords: LatLng[];
  source: 'osrm' | 'fallback';
  distanceM: number;
}

const OSRM_BASE_URL = 'https://router.project-osrm.org/route/v1/driving';
const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';

const OLC_ALPHABET = '23456789CFGHJMPQRVWX';
const OLC_PAIR_RESOLUTIONS = [20.0, 1.0, 0.05, 0.0025, 0.000125];
const OLC_GRID_ROWS = 5;
const OLC_GRID_COLS = 4;

interface GazetteerEntry {
  name: string;
  keywords: string[];
  lat: number;
  lng: number;
}

export const COURSE_PRESET_CITIES: Array<{ id: string; name: string; lat: number; lng: number }> = [
  { id: 'tokyo', name: '東京駅・丸の内', lat: 35.6812, lng: 139.7671 },
  { id: 'shibuya', name: '渋谷駅周辺', lat: 35.658, lng: 139.7016 },
  { id: 'shinjuku', name: '新宿駅周辺', lat: 35.6896, lng: 139.7006 },
  { id: 'odaiba', name: 'お台場ベイエリア', lat: 35.6275, lng: 139.776 },
  { id: 'yokohama', name: '横浜みなとみらい', lat: 35.455, lng: 139.6325 },
  { id: 'osaka', name: '大阪駅・梅田', lat: 34.7025, lng: 135.4959 },
  { id: 'kyoto', name: '京都駅周辺', lat: 34.9858, lng: 135.7588 },
  { id: 'fukuoka', name: '福岡・博多駅', lat: 33.5897, lng: 130.4207 },
];

export const JAPAN_SEARCH_GAZETTEER: GazetteerEntry[] = [
  { name: '東京駅・丸の内', keywords: ['東京', '東京駅', '丸の内', 'tokyo'], lat: 35.6812, lng: 139.7671 },
  { name: '渋谷', keywords: ['渋谷', '渋谷駅', 'shibuya'], lat: 35.658, lng: 139.7016 },
  { name: '新宿', keywords: ['新宿', '新宿駅', '歌舞伎町', 'shinjuku'], lat: 35.6896, lng: 139.7006 },
  { name: '池袋', keywords: ['池袋', '池袋駅', 'ikebukuro'], lat: 35.7295, lng: 139.7109 },
  { name: '品川', keywords: ['品川', '品川駅', 'shinagawa'], lat: 35.6284, lng: 139.7387 },
  { name: '銀座', keywords: ['銀座', '有楽町', 'ginza'], lat: 35.6717, lng: 139.765 },
  { name: '六本木', keywords: ['六本木', '六本木ヒルズ', 'roppongi'], lat: 35.6628, lng: 139.7314 },
  { name: '秋葉原', keywords: ['秋葉原', 'アキバ', 'akihabara'], lat: 35.6984, lng: 139.7731 },
  { name: '上野', keywords: ['上野', '上野公園', 'ueno'], lat: 35.7141, lng: 139.7774 },
  { name: '浅草', keywords: ['浅草', '雷門', 'asakusa'], lat: 35.7148, lng: 139.7967 },
  { name: 'お台場', keywords: ['お台場', '台場', 'レインボーブリッジ', 'odaiba'], lat: 35.6275, lng: 139.776 },
  { name: '東京タワー', keywords: ['東京タワー', '芝公園', 'tokyo tower'], lat: 35.6586, lng: 139.7454 },
  { name: '東京スカイツリー', keywords: ['スカイツリー', '押上', 'skytree'], lat: 35.7101, lng: 139.8107 },
  { name: '羽田空港', keywords: ['羽田', '羽田空港', 'haneda'], lat: 35.5494, lng: 139.7798 },
  { name: '横浜・みなとみらい', keywords: ['横浜', 'みなとみらい', '桜木町', 'yokohama'], lat: 35.455, lng: 139.6325 },
  { name: '鎌倉', keywords: ['鎌倉', '江ノ島', 'kamakura'], lat: 35.3192, lng: 139.5504 },
  { name: '大宮', keywords: ['大宮', 'さいたま', 'omiya'], lat: 35.9063, lng: 139.624 },
  { name: '千葉', keywords: ['千葉', '幕張', 'chiba'], lat: 35.6133, lng: 140.1135 },
  { name: '大阪・梅田', keywords: ['大阪', '梅田', '大阪駅', 'osaka', 'umeda'], lat: 34.7025, lng: 135.4959 },
  { name: '難波・道頓堀', keywords: ['難波', 'なんば', '道頓堀', '心斎橋', 'namba'], lat: 34.6687, lng: 135.5013 },
  { name: '京都', keywords: ['京都', '京都駅', '河原町', 'kyoto'], lat: 34.9858, lng: 135.7588 },
  { name: '神戸・三宮', keywords: ['神戸', '三宮', 'kobe'], lat: 34.6937, lng: 135.1955 },
  { name: '名古屋', keywords: ['名古屋', '栄', '名駅', 'nagoya'], lat: 35.1709, lng: 136.8815 },
  { name: '札幌', keywords: ['札幌', '大通', 'すすきの', 'sapporo'], lat: 43.0687, lng: 141.3508 },
  { name: '仙台', keywords: ['仙台', '青葉', 'sendai'], lat: 38.2602, lng: 140.8824 },
  { name: '広島', keywords: ['広島', 'hiroshima'], lat: 34.3978, lng: 132.4754 },
  { name: '福岡・博多', keywords: ['福岡', '博多', '天神', 'fukuoka', 'hakata'], lat: 33.5897, lng: 130.4207 },
  { name: '那覇・沖縄', keywords: ['那覇', '沖縄', 'naha', 'okinawa'], lat: 26.2124, lng: 127.6809 },
];

/**
 * Fallback straight-line interpolation between clicked waypoints (closes back to start in circuit mode).
 */
export function interpolateLinearRoute(
  waypoints: LatLng[],
  mode: RaceMode,
  stepMeters = 20
): LatLng[] {
  if (waypoints.length === 0) return [];
  if (waypoints.length === 1) return [waypoints[0]];

  const sequence = mode === 'circuit' ? [...waypoints, waypoints[0]] : [...waypoints];
  const out: LatLng[] = [sequence[0]];

  for (let i = 1; i < sequence.length; i++) {
    const a = sequence[i - 1];
    const b = sequence[i];
    const dist = distanceMeters(a, b);
    const steps = Math.max(1, Math.ceil(dist / stepMeters));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push({
        lat: a.lat + (b.lat - a.lat) * t,
        lng: a.lng + (b.lng - a.lng) * t,
      });
    }
  }
  return out;
}

/**
 * Request driving route along real roads from OSRM public API, with automatic linear interpolation fallback.
 */
export async function fetchOsrmRoute(waypoints: LatLng[], mode: RaceMode): Promise<OsrmRouteResult> {
  if (waypoints.length < 2) {
    return { coords: waypoints, source: 'fallback', distanceM: 0 };
  }

  const sequence = mode === 'circuit' ? [...waypoints, waypoints[0]] : [...waypoints];
  const coordStr = sequence.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  const url = `${OSRM_BASE_URL}/${coordStr}?overview=full&geometries=geojson`;

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 6500);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`OSRM HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance?: number;
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };

    const rawPairs = data.routes?.[0]?.geometry?.coordinates;
    if (!rawPairs || rawPairs.length < 2) {
      throw new Error('OSRM returned empty route geometry');
    }

    const coords: LatLng[] = rawPairs.map(([lng, lat]) => ({ lat, lng }));
    const measuredM = computePolylineLengthM(coords);
    if (!Number.isFinite(measuredM) || measuredM < 15) {
      throw new Error('OSRM returned degenerate zero-length route');
    }
    const distanceM = data.routes?.[0]?.distance ?? measuredM;
    return { coords, source: 'osrm', distanceM };
  } catch {
    const coords = interpolateLinearRoute(waypoints, mode);
    return {
      coords,
      source: 'fallback',
      distanceM: computePolylineLengthM(coords),
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function computePolylineLengthM(coords: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    total += distanceMeters(coords[i - 1], coords[i]);
  }
  return total;
}

/**
 * Parse direct "lat, lng" or "lat lng" text input.
 */
export function parseLatLngInput(raw: string): LatLng | null {
  const m = raw.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function isValidOlcFormat(code: string): boolean {
  const upper = code.toUpperCase();
  const plusIdx = upper.indexOf('+');
  if (plusIdx === -1) return false;
  if (plusIdx > 8 || plusIdx % 2 === 1) return false;
  const clean = upper.replace('+', '');
  if (clean.length < 2) return false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '0' && i < 8) continue;
    if (!OLC_ALPHABET.includes(ch)) return false;
  }
  return true;
}

function decodeFullPlusCode(code: string): LatLng | null {
  const upper = code.toUpperCase().replace(/\+/g, '').replace(/0/g, '');
  if (upper.length < 4) return null;

  let latLo = -90;
  let lngLo = -180;
  let latPlace = 400;
  let lngPlace = 400;

  const pairCount = Math.min(10, Math.floor(upper.length / 2) * 2);
  for (let i = 0; i < pairCount; i += 2) {
    latPlace /= 20;
    lngPlace /= 20;
    const latDigit = OLC_ALPHABET.indexOf(upper[i]);
    const lngDigit = OLC_ALPHABET.indexOf(upper[i + 1]);
    if (latDigit < 0 || lngDigit < 0) return null;
    latLo += latDigit * latPlace;
    lngLo += lngDigit * lngPlace;
  }

  for (let i = 10; i < upper.length; i++) {
    latPlace /= OLC_GRID_ROWS;
    lngPlace /= OLC_GRID_COLS;
    const digit = OLC_ALPHABET.indexOf(upper[i]);
    if (digit < 0) return null;
    const row = Math.floor(digit / OLC_GRID_COLS);
    const col = digit % OLC_GRID_COLS;
    latLo += row * latPlace;
    lngLo += col * lngPlace;
  }

  return {
    lat: Math.max(-90, Math.min(90, latLo + latPlace * 0.5)),
    lng: Math.max(-180, Math.min(180, lngLo + lngPlace * 0.5)),
  };
}

function encodePlusCodePrefix(lat: number, lng: number, prefixLen: number): string {
  let latNorm = Math.min(180 - 1e-10, Math.max(0, lat + 90));
  let lngNorm = Math.min(360 - 1e-10, Math.max(0, lng + 180));
  let code = '';
  for (let i = 0; i < OLC_PAIR_RESOLUTIONS.length && code.length < prefixLen; i++) {
    const res = OLC_PAIR_RESOLUTIONS[i];
    const latDigit = Math.floor(latNorm / res);
    const lngDigit = Math.floor(lngNorm / res);
    latNorm -= latDigit * res;
    lngNorm -= lngDigit * res;
    code += OLC_ALPHABET[latDigit] + OLC_ALPHABET[lngDigit];
  }
  return code.slice(0, prefixLen);
}

/**
 * Decode full Open Location Code (e.g. "8Q7XMQJ7+FW") OR recover a short Plus Code using `refHint`
 * (e.g. "MQJ7+FW" near Tokyo -> "8Q7XMQJ7+FW").
 */
export function decodePlusCode(rawCode: string, refHint?: LatLng): LatLng | null {
  const trimmed = rawCode.trim().toUpperCase();
  if (!isValidOlcFormat(trimmed)) return null;

  const plusIdx = trimmed.indexOf('+');
  if (plusIdx === 8) {
    return decodeFullPlusCode(trimmed);
  }

  if (!refHint) return null;
  const paddingLen = 8 - plusIdx;
  const prefix = encodePlusCodePrefix(refHint.lat, refHint.lng, paddingLen);
  const full = `${prefix}${trimmed}`;
  const decoded = decodeFullPlusCode(full);
  if (!decoded) return null;

  // Adjust by nearest cell resolution if reference sits near cell boundary
  const res = OLC_PAIR_RESOLUTIONS[Math.max(0, paddingLen / 2 - 1)] * 20;
  let lat = decoded.lat;
  let lng = decoded.lng;
  if (lat - refHint.lat > res * 0.5) lat -= res;
  else if (refHint.lat - lat > res * 0.5) lat += res;
  if (lng - refHint.lng > res * 0.5) lng -= res;
  else if (refHint.lng - lng > res * 0.5) lng += res;

  return { lat, lng };
}

export function extractPlusCodeQuery(raw: string): { code: string; locality: string } | null {
  const m = raw.trim().match(/([23456789CFGHJMPQRVWXcfghjmpqrvwx0]{2,8}\+[23456789CFGHJMPQRVWXcfghjmpqrvwx]{0,4})/);
  if (!m) return null;
  const code = m[1].toUpperCase();
  if (!isValidOlcFormat(code)) return null;
  const locality = raw.replace(m[1], '').replace(/[,\s]+/g, ' ').trim();
  return { code, locality };
}

export function searchOfflineGazetteer(query: string): PlaceSearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const matches = JAPAN_SEARCH_GAZETTEER.filter(
    (entry) =>
      entry.name.toLowerCase().includes(q) ||
      entry.keywords.some((kw) => kw.toLowerCase().includes(q) || q.includes(kw.toLowerCase()))
  );
  return matches.slice(0, 5).map((entry) => ({
    name: entry.name,
    lat: entry.lat,
    lng: entry.lng,
    source: 'gazetteer',
  }));
}

async function queryNominatim(query: string): Promise<PlaceSearchResult[]> {
  const url = `${NOMINATIM_SEARCH_URL}?format=jsonv2&limit=5&accept-language=ja,en&q=${encodeURIComponent(query)}`;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{
      display_name?: string;
      lat?: string;
      lon?: string;
    }>;
    return rows
      .map((r) => ({
        name: r.display_name || query,
        lat: Number(r.lat),
        lng: Number(r.lon),
        source: 'nominatim' as const,
      }))
      .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
  } catch {
    return [];
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Multi-strategy free search:
 * 1. Direct coordinates (lat, lng)
 * 2. Full or locality-assisted Plus Codes (Open Location Code)
 * 3. OpenStreetMap Nominatim API (city, station, address, landmark)
 * 4. Built-in Japan gazetteer fallback so common cities/stations always resolve
 */
export async function searchPlaceOrCode(rawQuery: string): Promise<PlaceSearchResult[]> {
  const q = rawQuery.trim();
  if (!q) return [];

  // 1. Direct Lat/Lng
  const direct = parseLatLngInput(q);
  if (direct) {
    return [{ name: `${direct.lat.toFixed(5)}, ${direct.lng.toFixed(5)}`, ...direct, source: 'coords' }];
  }

  // 2. Plus Code (full or short + locality)
  const plusParsed = extractPlusCodeQuery(q);
  if (plusParsed) {
    const plusIdx = plusParsed.code.indexOf('+');
    if (plusIdx === 8) {
      const decoded = decodePlusCode(plusParsed.code);
      if (decoded) {
        return [
          {
            name: `Plusコード ${plusParsed.code}`,
            lat: decoded.lat,
            lng: decoded.lng,
            source: 'pluscode',
          },
        ];
      }
    } else if (plusParsed.locality) {
      const locResults =
        (await queryNominatim(plusParsed.locality)).concat(searchOfflineGazetteer(plusParsed.locality));
      const hint = locResults[0] ?? { lat: 35.6812, lng: 139.7671 };
      const decoded = decodePlusCode(plusParsed.code, hint);
      if (decoded) {
        return [
          {
            name: `Plusコード ${plusParsed.code} (${plusParsed.locality})`,
            lat: decoded.lat,
            lng: decoded.lng,
            source: 'pluscode',
          },
        ];
      }
    } else {
      // Short code with Tokyo Station default hint if no city was specified
      const decoded = decodePlusCode(plusParsed.code, { lat: 35.6812, lng: 139.7671 });
      if (decoded) {
        return [
          {
            name: `Plusコード ${plusParsed.code} (東京基準)`,
            lat: decoded.lat,
            lng: decoded.lng,
            source: 'pluscode',
          },
        ];
      }
    }
  }

  // 3. Nominatim API
  const nomResults = await queryNominatim(q);
  if (nomResults.length > 0) {
    return nomResults;
  }

  // 4. Built-in Japan City / Station / Landmark Gazetteer fallback
  return searchOfflineGazetteer(q);
}
