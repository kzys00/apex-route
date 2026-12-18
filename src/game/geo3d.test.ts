import test from 'node:test';
import assert from 'node:assert/strict';
import {
  build3DTrackData,
  closestPointOn3DTrack,
  routeOnStreetGrid,
  update3DTrackProgress,
} from './geo3d';

test('routeOnStreetGrid and build3DTrackData create 1m-scale closed circuit track', () => {
  const waypoints = [
    { lat: 35.6812, lng: 139.7632 },
    { lat: 35.6848, lng: 139.7638 },
    { lat: 35.6848, lng: 139.7602 },
    { lat: 35.6784, lng: 139.7602 },
  ];
  const raw = routeOnStreetGrid(waypoints, 'circuit');
  const track = build3DTrackData({
    waypoints,
    rawCoords: raw,
    mode: 'circuit',
    totalLaps: 3,
    roadWidthM: 11,
  });

  assert.equal(track.isClosed, true);
  assert.equal(track.totalLaps, 3);
  assert.ok(track.totalLengthM > 1400);
  assert.ok(track.points.length > 200);
  assert.equal(track.points[0].x, 0);
  assert.equal(track.points[0].z, 0);
});

test('closestPointOn3DTrack and update3DTrackProgress track laps and wrong-way state', () => {
  const waypoints = [
    { lat: 35.680, lng: 139.760 },
    { lat: 35.683, lng: 139.760 },
    { lat: 35.683, lng: 139.764 },
    { lat: 35.680, lng: 139.764 },
  ];
  const track = build3DTrackData({
    waypoints,
    rawCoords: routeOnStreetGrid(waypoints, 'circuit'),
    mode: 'circuit',
    totalLaps: 2,
  });

  const pMid = track.points[Math.floor(track.points.length * 0.5)];
  const match = closestPointOn3DTrack(pMid.x + pMid.nx * 7, pMid.z + pMid.nz * 7, track.points);
  assert.ok(Math.abs(match.distanceM - 7) < 0.8);

  // Moving backward relative to tangent should flag isWrongWay
  const reverseYaw = Math.atan2(-pMid.tx, -pMid.tz);
  const wrongWay = update3DTrackProgress({
    x: pMid.x,
    z: pMid.z,
    yaw: reverseYaw,
    speedMs: 12,
    prevSegmentIndex: match.segmentIndex,
    prevSectorMask: 0b01,
    prevLap: 1,
    prevLapProgress: 0.5,
    track,
  });
  assert.equal(wrongWay.isWrongWay, true);

  // Attempting to cross finish from 0.90 without passing mid-lap sectors (sectorMask = 0) must NOT advance lap
  const pJustPastStart = track.points[2];
  const shortcutAttempt = update3DTrackProgress({
    x: pJustPastStart.x,
    z: pJustPastStart.z,
    yaw: Math.atan2(pJustPastStart.tx, pJustPastStart.tz),
    speedMs: 25,
    prevSegmentIndex: track.points.length - 2,
    prevSectorMask: 0,
    prevLap: 1,
    prevLapProgress: 0.9,
    track,
  });
  assert.equal(shortcutAttempt.lap, 1);

  // Crossing finish WITH both sectors passed (sectorMask = 0b11) advances lap cleanly
  const validLap = update3DTrackProgress({
    x: pJustPastStart.x,
    z: pJustPastStart.z,
    yaw: Math.atan2(pJustPastStart.tx, pJustPastStart.tz),
    speedMs: 25,
    prevSegmentIndex: track.points.length - 2,
    prevSectorMask: 0b11,
    prevLap: 1,
    prevLapProgress: 0.9,
    track,
  });
  assert.equal(validLap.lap, 2);
  assert.equal(validLap.sectorMask, 0);
});
