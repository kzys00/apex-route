import test from 'node:test';
import assert from 'node:assert/strict';
import { build3DTrackData } from './geo3d';
import { checkCoinPickup3D, spawnCoins3D } from './items';
import { computeKartStats, computeStatBars, DEFAULT_KART_CONFIG } from './kartConfig';
import { createGridStartRacer, stepKartPhysics } from './kartPhysics';

test('stepKartPhysics supports acceleration, hop + 3-stage drift mini-turbo (Blue/Orange/Purple)', () => {
  const track = build3DTrackData({
    waypoints: [
      { lat: 35.680, lng: 139.760 },
      { lat: 35.688, lng: 139.760 },
    ],
    rawCoords: [
      { lat: 35.680, lng: 139.760 },
      { lat: 35.688, lng: 139.760 },
    ],
    mode: 'sprint',
    totalLaps: 1,
    roadWidthM: 100, // Wide skidpad tarmac so continuous circle drift stays strictly on-road
  });

  let racer = createGridStartRacer({
    id: 'p1',
    name: 'Test',
    isLocal: true,
    isCpu: false,
    kart: DEFAULT_KART_CONFIG,
    gridIndex: 0,
    track,
  });

  // Accelerate straight for 3.2s -> reaches realistic ~95-115 km/h range smoothly
  for (let i = 0; i < 192; i++) {
    const res = stepKartPhysics({
      racer,
      input: {
        throttle: true,
        brake: false,
        left: false,
        right: false,
        driftHeld: false,
        driftJustPressed: false,
        itemJustPressed: false,
      },
      track,
      dt: 1 / 60,
      nowMs: i * 16,
      raceElapsedMs: i * 16,
    });
    racer = res.racer;
  }
  assert.ok(racer.speedKmh >= 88 && racer.speedKmh <= 122);

  // Hop + Drift left -> Tier 1 Blue -> Tier 2 Orange -> Tier 3 Purple
  const hopRes = stepKartPhysics({
    racer,
    input: {
      throttle: true,
      brake: false,
      left: true,
      right: false,
      driftHeld: true,
      driftJustPressed: true,
      itemJustPressed: false,
    },
    track,
    dt: 1 / 60,
    nowMs: 3400,
    raceElapsedMs: 3400,
  });
  assert.equal(hopRes.hopped, true);
  racer = hopRes.racer;

  for (let i = 1; i < 65; i++) {
    racer = stepKartPhysics({
      racer,
      input: {
        throttle: true,
        brake: false,
        left: true,
        right: false,
        driftHeld: true,
        driftJustPressed: false,
        itemJustPressed: false,
      },
      track,
      dt: 1 / 60,
      nowMs: 3400 + i * 16,
      raceElapsedMs: 3400 + i * 16,
    }).racer;
  }
  assert.equal(racer.driftTier, 2);

  for (let i = 65; i < 115; i++) {
    racer = stepKartPhysics({
      racer,
      input: {
        throttle: true,
        brake: false,
        left: true,
        right: false,
        driftHeld: true,
        driftJustPressed: false,
        itemJustPressed: false,
      },
      track,
      dt: 1 / 60,
      nowMs: 3400 + i * 16,
      raceElapsedMs: 3400 + i * 16,
    }).racer;
  }
  assert.equal(racer.driftTier, 3);

  // Release drift -> triggers Tier 3 Ultra Mini-Turbo!
  const releaseRes = stepKartPhysics({
    racer,
    input: {
      throttle: true,
      brake: false,
      left: false,
      right: false,
      driftHeld: false,
      driftJustPressed: false,
      itemJustPressed: false,
    },
    track,
    dt: 1 / 60,
    nowMs: 5600,
    raceElapsedMs: 5600,
  });
  assert.equal(releaseRes.miniTurboTriggered, 3);
  assert.ok(releaseRes.racer.boostUntil > 5600);
});

test('computeStatBars & coins spawning/pickup & building/kart collisions work accurately', async () => {
  const { resolveKartBuildingsCollision, resolveKartToKartCollisions } = await import('./kartPhysics');
  const formulaBars = computeStatBars({
    bodyId: 'formula',
    tireId: 'slick',
    gliderId: 'stealth',
    color: '#ef4444',
    accentColor: '#fef08a',
  });
  const pipeBars = computeStatBars({
    bodyId: 'pipe',
    tireId: 'roller',
    gliderId: 'parafoil',
    color: '#2563eb',
    accentColor: '#38bdf8',
  });

  assert.ok(formulaBars.speed > pipeBars.speed);
  assert.ok(pipeBars.accel > formulaBars.accel);
  assert.ok(pipeBars.handling > formulaBars.handling);

  const stats = computeKartStats({
    bodyId: 'buggy',
    tireId: 'wild',
    gliderId: 'kite',
    color: '#10b981',
    accentColor: '#fde047',
  });
  assert.ok(stats.offRoadPenaltyFactor > 0.8);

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

  const coins = spawnCoins3D(track);
  assert.ok(coins.length >= 6);

  const racer = createGridStartRacer({
    id: 'p1',
    name: 'Test',
    isLocal: true,
    isCpu: false,
    kart: DEFAULT_KART_CONFIG,
    gridIndex: 0,
    track,
  });
  const placedOnCoin = { ...racer, x: coins[0].x, z: coins[0].z };
  const pickup = checkCoinPickup3D(placedOnCoin, coins, 1000);
  assert.ok(pickup.coin !== null);
  assert.equal(pickup.updated[0].active, false);

  // Building push-out pushes kart cleanly outside polygon footprint
  const bPush = resolveKartBuildingsCollision(10.2, 0, 12, 0, [
    {
      id: 'b1',
      kind: 'office',
      footprintXZ: [
        { x: 10, z: -5 },
        { x: 20, z: -5 },
        { x: 20, z: 5 },
        { x: 10, z: 5 },
      ],
      centerX: 15,
      centerZ: 0,
      boundingRadiusM: 7.5,
      heightM: 30,
      levels: 8,
    },
  ]);
  assert.ok(bPush.x <= 9.05);
  assert.ok(bPush.hitSpeed > 0);

  // Kart-to-kart Star collision spins out victim and separates karts
  const r2 = createGridStartRacer({
    id: 'p2',
    name: 'CPU',
    isLocal: false,
    isCpu: true,
    kart: DEFAULT_KART_CONFIG,
    gridIndex: 1,
    track,
  });
  const starBump = resolveKartToKartCollisions(
    [
      { ...racer, x: 0, z: 0, vx: 18, vz: 0, starUntil: 5000 },
      { ...r2, x: 0.8, z: 0, vx: -5, vz: 0 },
    ],
    2000
  );
  assert.deepEqual(starBump.hitRacerIds, ['p2']);
  assert.ok(Math.hypot(starBump.racers[0].x - starBump.racers[1].x, starBump.racers[0].z - starBump.racers[1].z) >= 2.0);
});
