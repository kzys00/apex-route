import test from 'node:test';
import assert from 'node:assert/strict';
import { build3DTrackData } from './geo3d';
import {
  checkBananaHits3D,
  checkItemBoxPickup3D,
  rollItemForRank,
  spawnItemBoxes3D,
  stepShells3D,
} from './items';
import { DEFAULT_KART_CONFIG } from './kartConfig';
import { createGridStartRacer } from './kartPhysics';

test('item boxes spawn in rows of 3 and shells/bananas hit racers accurately', () => {
  const track = build3DTrackData({
    waypoints: [
      { lat: 35.680, lng: 139.760 },
      { lat: 35.685, lng: 139.760 },
    ],
    rawCoords: [
      { lat: 35.680, lng: 139.760 },
      { lat: 35.685, lng: 139.760 },
    ],
    mode: 'sprint',
    totalLaps: 1,
    roadWidthM: 11,
  });

  const boxes = spawnItemBoxes3D(track);
  assert.ok(boxes.length >= 6);
  assert.equal(boxes.length % 3, 0);

  const r1 = createGridStartRacer({
    id: 'p1',
    name: 'P1',
    isLocal: true,
    isCpu: false,
    kart: DEFAULT_KART_CONFIG,
    gridIndex: 0,
    track,
  });

  const picked = checkItemBoxPickup3D({ ...r1, x: boxes[0].x, z: boxes[0].z }, boxes, 1000);
  assert.ok(picked.box !== null);
  assert.equal(picked.updated[0].active, false);

  // Rank-weighted roll always returns valid item
  const item = rollItemForRank(4, 4, 0.45);
  assert.ok(['mushroom', 'shell', 'banana', 'thunder', 'star'].includes(item));

  // Green shell hits rival at target position
  const shellHit = stepShells3D({
    shells: [
      {
        id: 's1',
        ownerId: 'other',
        x: r1.x,
        z: r1.z,
        vx: 0,
        vz: -40,
        bouncesLeft: 3,
        expiresAt: 9000,
      },
    ],
    racers: [r1],
    track,
    dt: 1 / 60,
    nowMs: 2000,
  });
  assert.deepEqual(shellHit.hitRacerIds, ['p1']);

  // Star-invincible racer ignores shell & banana hits
  const starRacer = { ...r1, starUntil: 9999 };
  const starShellCheck = stepShells3D({
    shells: [
      {
        id: 's2',
        ownerId: 'other',
        x: starRacer.x,
        z: starRacer.z,
        vx: 0,
        vz: -40,
        bouncesLeft: 3,
        expiresAt: 9000,
      },
    ],
    racers: [starRacer],
    track,
    dt: 1 / 60,
    nowMs: 2000,
  });
  assert.deepEqual(starShellCheck.hitRacerIds, []);

  // Banana hits racer driving over it
  const banHit = checkBananaHits3D({
    bananas: [{ id: 'b1', ownerId: 'other', x: r1.x, z: r1.z, placedAt: 0 }],
    racers: [r1],
    nowMs: 2000,
  });
  assert.deepEqual(banHit.hitRacerIds, ['p1']);
});
