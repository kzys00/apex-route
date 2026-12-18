import test from 'node:test';
import assert from 'node:assert/strict';
import { build3DTrackData, closestPointOn3DTrack, worldXZToLatLng } from './geo3d';
import {
  computeTrackBoundingBox,
  fetchOverpassCityData,
  generateProceduralCityData,
  parseOverpassResponse,
} from './overpassCity';

test('parseOverpassResponse converts OSM building levels, tags, parks, and prevents road overlap', () => {
  const track = build3DTrackData({
    waypoints: [
      { lat: 35.680, lng: 139.760 },
      { lat: 35.686, lng: 139.760 },
    ],
    rawCoords: [
      { lat: 35.680, lng: 139.760 },
      { lat: 35.686, lng: 139.760 },
    ],
    mode: 'sprint',
    totalLaps: 1,
    roadWidthM: 12,
  });

  // 1) An office building safely off to the right side (+30m East) with 10 levels -> 35m height
  const offCenter = worldXZToLatLng(32, -120, track.origin);
  const offA = worldXZToLatLng(24, -128, track.origin);
  const offB = worldXZToLatLng(40, -128, track.origin);
  const offC = worldXZToLatLng(40, -112, track.origin);
  const offD = worldXZToLatLng(24, -112, track.origin);

  // 2) A house whose edge encroaches inside roadHalfW (x=+4m) -> should be pushed/clamped clear of road!
  const encA = worldXZToLatLng(4, -210, track.origin);
  const encB = worldXZToLatLng(18, -210, track.origin);
  const encC = worldXZToLatLng(18, -196, track.origin);
  const encD = worldXZToLatLng(4, -196, track.origin);

  // 3) A park polygon
  const pkA = worldXZToLatLng(-45, -180, track.origin);
  const pkB = worldXZToLatLng(-25, -180, track.origin);
  const pkC = worldXZToLatLng(-25, -160, track.origin);
  const pkD = worldXZToLatLng(-45, -160, track.origin);

  const mockJson = {
    elements: [
      { type: 'node', id: 1, lat: offA.lat, lon: offA.lng },
      { type: 'node', id: 2, lat: offB.lat, lon: offB.lng },
      { type: 'node', id: 3, lat: offC.lat, lon: offC.lng },
      { type: 'node', id: 4, lat: offD.lat, lon: offD.lng },
      { type: 'node', id: 5, lat: encA.lat, lon: encA.lng },
      { type: 'node', id: 6, lat: encB.lat, lon: encB.lng },
      { type: 'node', id: 7, lat: encC.lat, lon: encC.lng },
      { type: 'node', id: 8, lat: encD.lat, lon: encD.lng },
      { type: 'node', id: 9, lat: pkA.lat, lon: pkA.lng },
      { type: 'node', id: 10, lat: pkB.lat, lon: pkB.lng },
      { type: 'node', id: 11, lat: pkC.lat, lon: pkC.lng },
      { type: 'node', id: 12, lat: pkD.lat, lon: pkD.lng },
      {
        type: 'way',
        id: 101,
        nodes: [1, 2, 3, 4, 1],
        tags: { building: 'office', 'building:levels': '10', name: 'APEX TOWER' },
      },
      {
        type: 'way',
        id: 102,
        nodes: [5, 6, 7, 8, 5],
        tags: { building: 'house', 'building:levels': '2' },
      },
      {
        type: 'way',
        id: 103,
        nodes: [9, 10, 11, 12, 9],
        tags: { leisure: 'park' },
      },
    ],
  };

  assert.ok(offCenter.lat > 0);
  const city = parseOverpassResponse(mockJson, track);
  assert.equal(city.source, 'overpass');
  assert.equal(city.buildings.length, 2);
  assert.equal(city.parks.length, 1);

  const office = city.buildings.find((b) => b.id === 'osm-bld-101');
  assert.ok(office);
  assert.equal(office.kind, 'office');
  assert.equal(office.heightM, 35);
  assert.equal(office.label, 'APEX TOWER');

  // Verify ALL vertices of clamped encroaching house stay strictly outside road half-width + curb!
  const house = city.buildings.find((b) => b.id === 'osm-bld-102');
  assert.ok(house);
  assert.equal(house.kind, 'house');
  for (const v of house.footprintXZ) {
    const match = closestPointOn3DTrack(v.x, v.z, track.points);
    assert.ok(match.distanceM >= track.roadWidthM * 0.5 + 2.0);
  }

  const bbox = computeTrackBoundingBox(track.points, 150);
  assert.ok(bbox.north > bbox.south);
  assert.ok(bbox.east > bbox.west);
});

test('fetchOverpassCityData falls back cleanly to procedural city on fetch error or timeout', async () => {
  const track = build3DTrackData({
    waypoints: [
      { lat: 35.680, lng: 139.760 },
      { lat: 35.686, lng: 139.760 },
    ],
    rawCoords: [
      { lat: 35.680, lng: 139.760 },
      { lat: 35.686, lng: 139.760 },
    ],
    mode: 'sprint',
    totalLaps: 1,
    roadWidthM: 11,
  });

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('Network timeout simulated');
  }) as typeof fetch;

  try {
    const fallbackCity = await fetchOverpassCityData(track, 50);
    assert.equal(fallbackCity.source, 'procedural');
    assert.ok(fallbackCity.buildings.length >= 6);

    const directProc = generateProceduralCityData(track);
    assert.ok(directProc.buildings.length >= 6);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
