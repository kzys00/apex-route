import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { kartAudio } from '../game/audio3d';
import { CPU_NAMES, computeCpuInput } from '../game/cpuAI';
import { closestPointOn3DTrack } from '../game/geo3d';
import {
  ITEM_ROULETTE_MS,
  MUSHROOM_BOOST_MS,
  SPIN_OUT_MS,
  STAR_DURATION_MS,
  THUNDER_SHRINK_MS,
  checkBananaHits3D,
  checkCoinPickup3D,
  checkItemBoxPickup3D,
  rollItemForRank,
  spawnCoins3D,
  spawnItemBoxes3D,
  stepShells3D,
  tickCoinRespawns3D,
  tickItemBoxRespawns3D,
} from '../game/items';
import { makeCpuKart } from '../game/kartConfig';
import { buildKartMesh, type KartMeshHandles } from '../game/kartMesh';
import {
  createGridStartRacer,
  resolveKartToKartCollisions,
  stepKartPhysics,
  type KartInput,
} from '../game/kartPhysics';
import type { PeerRoomManager } from '../game/peerManager';
import type {
  BananaEntity,
  CoinEntity,
  ItemBoxEntity,
  KartItemType,
  LobbyParticipant,
  NetMessage,
  PlayMode,
  RaceSettings,
  RacerState,
  ShellEntity,
  TrackData3D,
} from '../game/types';
import {
  detectSoftwareWebGL,
  getAtmospherePreset,
  populateTrackAndCity3D,
} from '../game/world3d';
import { RaceHud3D } from './RaceHud3D';

interface Race3DViewProps {
  track: TrackData3D;
  settings: RaceSettings;
  playMode: PlayMode;
  participants: LobbyParticipant[];
  myPeerId: string;
  startEpochMs: number;
  peerManager: PeerRoomManager | null;
  latestNetMessage: { seq: number; from: string; msg: NetMessage } | null;
  onFinishRace: (finalRacers: RacerState[]) => void;
  onExitRace: () => void;
}

const ALL_ITEMS: KartItemType[] = ['mushroom', 'shell', 'banana', 'thunder', 'star'];

export function Race3DView({
  track,
  settings,
  playMode,
  participants,
  myPeerId,
  startEpochMs,
  peerManager,
  latestNetMessage,
  onFinishRace,
  onExitRace,
}: Race3DViewProps) {
  const onFinishRaceRef = useRef(onFinishRace);
  onFinishRaceRef.current = onFinishRace;
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hudRacers, setHudRacers] = useState<RacerState[]>([]);
  const [countdownText, setCountdownText] = useState<string | null>(null);
  const [raceElapsedMs, setRaceElapsedMs] = useState<number>(0);
  const [paused, setPaused] = useState<boolean>(false);
  const [rouletteDisplayItem, setRouletteDisplayItem] = useState<KartItemType | null>(null);
  const [thunderFlash, setThunderFlash] = useState<boolean>(false);
  const [speedLinesActive, setSpeedLinesActive] = useState<boolean>(false);

  const pausedRef = useRef(false);
  const finishedReportedRef = useRef(false);
  const keyStateRef = useRef<{
    throttle: boolean;
    brake: boolean;
    left: boolean;
    right: boolean;
    driftHeld: boolean;
    driftQueued: boolean;
    itemQueued: boolean;
  }>({
    throttle: false,
    brake: false,
    left: false,
    right: false,
    driftHeld: false,
    driftQueued: false,
    itemQueued: false,
  });

  const racersRef = useRef<RacerState[]>([]);
  const itemBoxesRef = useRef<ItemBoxEntity[]>([]);
  const coinsRef = useRef<CoinEntity[]>([]);
  const shellsRef = useRef<ShellEntity[]>([]);
  const bananasRef = useRef<BananaEntity[]>([]);
  const prevLapRef = useRef<number>(1);
  const prevCountdownRef = useRef<string | null>('__INIT__');
  const rocketCheckedRef = useRef<boolean>(false);
  const lastRouletteTickIdxRef = useRef<number>(-1);
  const boostKickUntilRef = useRef<number>(0);

  const respawnLocal = useCallback(() => {
    const idx = racersRef.current.findIndex((r) => r.isLocal);
    if (idx < 0) return;
    const r = racersRef.current[idx];
    const match = closestPointOn3DTrack(r.x, r.z, track.points, r.segmentIndex, 65);
    racersRef.current[idx] = {
      ...r,
      x: match.projX,
      y: 0,
      z: match.projZ,
      yaw: match.tangentYaw,
      vx: 0,
      vz: 0,
      speedMs: 0,
      speedKmh: 0,
      driftDir: 0,
      driftTier: 0,
      driftChargeSec: 0,
    };
  }, [track.points]);

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      pausedRef.current = next;
      if (next) {
        kartAudio.silenceLoops();
        document.body.dataset.state = 'paused';
      } else {
        document.body.dataset.state = 'playing';
      }
      return next;
    });
  }, []);

  const toggleMute = useCallback(() => {
    kartAudio.toggleMute();
  }, []);

  // Build initial grid of racers + item boxes + gold coins
  useEffect(() => {
    finishedReportedRef.current = false;
    rocketCheckedRef.current = false;
    prevLapRef.current = 1;
    prevCountdownRef.current = null;
    lastRouletteTickIdxRef.current = -1;
    boostKickUntilRef.current = 0;

    const initialRacers: RacerState[] = [];
    let gridIdx = 0;

    for (const p of participants) {
      initialRacers.push(
        createGridStartRacer({
          id: p.peerId,
          name: p.name,
          isLocal: p.peerId === myPeerId,
          isCpu: false,
          kart: p.kart,
          gridIndex: gridIdx++,
          track,
        })
      );
    }

    for (let c = 0; c < settings.cpuCount; c++) {
      initialRacers.push(
        createGridStartRacer({
          id: `cpu-${c}`,
          name: CPU_NAMES[c % CPU_NAMES.length],
          isLocal: false,
          isCpu: true,
          kart: makeCpuKart(c),
          gridIndex: gridIdx++,
          track,
        })
      );
    }

    racersRef.current = initialRacers;
    itemBoxesRef.current = settings.itemsEnabled ? spawnItemBoxes3D(track) : [];
    coinsRef.current = spawnCoins3D(track);
    shellsRef.current = [];
    bananasRef.current = [];
    prevCountdownRef.current = '__INIT__';
    setHudRacers(initialRacers);
    document.body.dataset.state = 'playing';

    return () => {
      kartAudio.silenceLoops();
    };
  }, [myPeerId, participants, settings.cpuCount, settings.itemsEnabled, track]);

  // Keyboard Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      switch (e.code) {
        case 'ArrowUp':
        case 'KeyW':
          keyStateRef.current.throttle = true;
          break;
        case 'ArrowDown':
        case 'KeyS':
          keyStateRef.current.brake = true;
          break;
        case 'ArrowLeft':
        case 'KeyA':
          keyStateRef.current.left = true;
          break;
        case 'ArrowRight':
        case 'KeyD':
          keyStateRef.current.right = true;
          break;
        case 'Space':
          e.preventDefault();
          if (!keyStateRef.current.driftHeld) {
            keyStateRef.current.driftQueued = true;
          }
          keyStateRef.current.driftHeld = true;
          break;
        case 'KeyE':
        case 'ShiftLeft':
        case 'ShiftRight':
          keyStateRef.current.itemQueued = true;
          break;
        case 'KeyR':
          respawnLocal();
          break;
        case 'KeyM':
          toggleMute();
          break;
        case 'KeyP':
        case 'Escape':
          togglePause();
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      switch (e.code) {
        case 'ArrowUp':
        case 'KeyW':
          keyStateRef.current.throttle = false;
          break;
        case 'ArrowDown':
        case 'KeyS':
          keyStateRef.current.brake = false;
          break;
        case 'ArrowLeft':
        case 'KeyA':
          keyStateRef.current.left = false;
          break;
        case 'ArrowRight':
        case 'KeyD':
          keyStateRef.current.right = false;
          break;
        case 'Space':
          keyStateRef.current.driftHeld = false;
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [respawnLocal, toggleMute, togglePause]);

  // Incoming PeerJS NetMessages during race
  useEffect(() => {
    if (!latestNetMessage) return;
    const msg = latestNetMessage.msg;
    const now = performance.now();

    if (msg.type === 'racer_telemetry') {
      const idx = racersRef.current.findIndex((r) => r.id === msg.racerId);
      if (idx >= 0 && !racersRef.current[idx].isLocal) {
        racersRef.current[idx] = {
          ...racersRef.current[idx],
          x: msg.x,
          y: msg.y,
          z: msg.z,
          yaw: msg.yaw,
          speedKmh: msg.speedKmh,
          speedMs: msg.speedKmh / 3.6,
          driftDir: msg.driftDir,
          driftTier: msg.driftTier,
          boostUntil: msg.boostUntil,
          starUntil: msg.starUntil ?? racersRef.current[idx].starUntil,
          spinUntil: msg.spinUntil,
          shrunkUntil: msg.shrunkUntil,
          coins: msg.coins ?? racersRef.current[idx].coins,
          lap: msg.lap,
          totalProgress: msg.totalProgress,
          finished: msg.finished,
          finishTimeMs: msg.finishTimeMs,
          lastNetUpdateAt: now,
        };
      }
    } else if (msg.type === 'item_box_taken') {
      itemBoxesRef.current = itemBoxesRef.current.map((b) =>
        b.id === msg.boxId ? { ...b, active: false, respawnAt: msg.respawnAt } : b
      );
    } else if (msg.type === 'item_box_respawn') {
      itemBoxesRef.current = itemBoxesRef.current.map((b) =>
        b.id === msg.boxId ? { ...b, active: true, respawnAt: 0 } : b
      );
    } else if (msg.type === 'coin_taken') {
      coinsRef.current = coinsRef.current.map((c) =>
        c.id === msg.coinId ? { ...c, active: false, respawnAt: msg.respawnAt } : c
      );
    } else if (msg.type === 'coin_respawn') {
      coinsRef.current = coinsRef.current.map((c) =>
        c.id === msg.coinId ? { ...c, active: true, respawnAt: 0 } : c
      );
    } else if (msg.type === 'item_spawn_shell') {
      shellsRef.current = [...shellsRef.current, msg.shell];
    } else if (msg.type === 'item_spawn_banana') {
      bananasRef.current = [...bananasRef.current, msg.banana];
    } else if (msg.type === 'item_remove_hazard') {
      if (msg.kind === 'shell') {
        shellsRef.current = shellsRef.current.filter((s) => s.id !== msg.id);
      } else {
        bananasRef.current = bananasRef.current.filter((b) => b.id !== msg.id);
      }
    } else if (msg.type === 'item_thunder_strike') {
      setThunderFlash(true);
      window.setTimeout(() => setThunderFlash(false), 260);
      kartAudio.playItemUse('thunder');
      racersRef.current = racersRef.current.map((r) =>
        r.id !== msg.attackerId && !r.finished && now >= r.starUntil
          ? {
              ...r,
              spinUntil: Math.max(r.spinUntil, now + 700),
              shrunkUntil: Math.max(r.shrunkUntil, now + THUNDER_SHRINK_MS),
            }
          : r
      );
    }
  }, [latestNetMessage]);

  // Main Three.js Renderer + Simulation Loop
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const timeOfDay = settings.timeOfDay ?? 'day';
    const atmo = getAtmospherePreset(timeOfDay);

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = timeOfDay === 'night' ? 1.15 : 1.02;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(atmo.fogColor);
    scene.fog = new THREE.FogExp2(atmo.fogColor, atmo.fogDensity);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.5,
      680
    );

    const hemiLight = new THREE.HemisphereLight(atmo.hemiSky, atmo.hemiGround, atmo.hemiIntensity);
    const sunLight = new THREE.DirectionalLight(atmo.sunColor, atmo.sunIntensity);
    const originCenter = track.points[Math.floor(track.points.length * 0.5)] ?? { x: 0, z: 0 };
    sunLight.position.set(
      originCenter.x + atmo.sunElevation[0],
      atmo.sunElevation[1],
      originCenter.z + atmo.sunElevation[2]
    );
    sunLight.target.position.set(originCenter.x, 0, originCenter.z);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 20;
      sunLight.shadow.camera.far = 480;
      sunLight.shadow.camera.left = -180;
      sunLight.shadow.camera.right = 180;
      sunLight.shadow.camera.top = 180;
      sunLight.shadow.camera.bottom = -180;
    }
    scene.add(hemiLight, sunLight, sunLight.target);

    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const worldAssets = populateTrackAndCity3D(scene, track, maxAniso, !isSoftwareGl, timeOfDay);

    // Build 3D Kart Meshes
    const kartMeshes = new Map<string, KartMeshHandles>();
    const wheelSpins = new Map<string, number>();
    for (const r of racersRef.current) {
      const km = buildKartMesh(r.kart, !isSoftwareGl, { showroomGlider: false });
      km.root.position.set(r.x, r.y, r.z);
      km.root.rotation.y = r.yaw;
      scene.add(km.root);
      kartMeshes.set(r.id, km);
      wheelSpins.set(r.id, 0);
    }

    // Build Item Box Meshes
    const boxGeo = new THREE.BoxGeometry(1.45, 1.45, 1.45);
    const boxMeshes = new Map<string, THREE.Mesh>();
    for (const b of itemBoxesRef.current) {
      const mat = new THREE.MeshStandardMaterial({
        color: '#f472b6',
        emissive: '#38bdf8',
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.35,
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(boxGeo, mat);
      mesh.position.set(b.x, 1.2, b.z);
      scene.add(mesh);
      boxMeshes.set(b.id, mesh);
    }

    // Build Collectible Gold Coin Meshes
    const coinGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.16, 16);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.42,
      roughness: 0.18,
      metalness: 0.88,
    });
    const coinMeshes = new Map<string, THREE.Mesh>();
    for (const c of coinsRef.current) {
      const m = new THREE.Mesh(coinGeo, coinMat);
      m.position.set(c.x, 0.95, c.z);
      scene.add(m);
      coinMeshes.set(c.id, m);
    }

    // Shared Shell & Banana geometry/material pools
    const shellGeo = new THREE.SphereGeometry(0.65, 14, 10);
    shellGeo.scale(1.1, 0.72, 1.15);
    const shellMat = new THREE.MeshStandardMaterial({
      color: '#16a34a',
      emissive: '#14532d',
      emissiveIntensity: 0.3,
      roughness: 0.3,
    });
    const shellMeshes = new Map<string, THREE.Mesh>();

    const bananaGeo = new THREE.ConeGeometry(0.55, 0.95, 8);
    const bananaMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.45,
    });
    const bananaMeshes = new Map<string, THREE.Mesh>();

    const confettiPieces: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number }> = [];
    const confettiGeo = new THREE.PlaneGeometry(0.32, 0.18);
    let confettiSpawned = false;

    const spawnConfettiAround = (x: number, z: number) => {
      if (confettiSpawned) return;
      confettiSpawned = true;
      const palette = ['#ef4444', '#facc15', '#38bdf8', '#22c55e', '#f472b6'];
      for (let i = 0; i < 64; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: palette[i % palette.length],
          side: THREE.DoubleSide,
        });
        const m = new THREE.Mesh(confettiGeo, mat);
        m.position.set(
          x + (Math.random() - 0.5) * 8,
          2 + Math.random() * 5,
          z + (Math.random() - 0.5) * 8
        );
        scene.add(m);
        confettiPieces.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 6,
          vy: 2 + Math.random() * 5,
          vz: (Math.random() - 0.5) * 6,
        });
      }
    };

    const localInit = racersRef.current.find((r) => r.isLocal) ?? racersRef.current[0];
    const camPos = new THREE.Vector3(
      localInit ? localInit.x - Math.sin(localInit.yaw) * 8.5 : 0,
      4.4,
      localInit ? localInit.z - Math.cos(localInit.yaw) * 8.5 : 8.5
    );
    const camTarget = new THREE.Vector3(
      localInit ? localInit.x : 0,
      1.3,
      localInit ? localInit.z : 0
    );

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    const gl = renderer.getContext();
    let timeoutId = 0;
    const afterDraw = (cb: () => void) => {
      if (isSoftwareGl && gl instanceof WebGL2RenderingContext) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl.flush();
          gl.deleteSync(sync);
        }
        timeoutId = window.setTimeout(cb, 65);
      } else {
        rafId = requestAnimationFrame(cb);
      }
    };

    const triggerItemUse = (racerIdx: number, nowPerfMs: number) => {
      const user = racersRef.current[racerIdx];
      if (!user || !user.heldItem) return;
      const item = user.heldItem;
      racersRef.current[racerIdx] = { ...user, heldItem: null };

      if (user.isLocal) {
        kartAudio.playItemUse(item);
      }

      if (item === 'mushroom') {
        if (user.isLocal) boostKickUntilRef.current = nowPerfMs + 340;
        racersRef.current[racerIdx] = {
          ...racersRef.current[racerIdx],
          boostUntil: Math.max(user.boostUntil, nowPerfMs + MUSHROOM_BOOST_MS),
        };
      } else if (item === 'star') {
        if (user.isLocal) boostKickUntilRef.current = nowPerfMs + 400;
        racersRef.current[racerIdx] = {
          ...racersRef.current[racerIdx],
          starUntil: Math.max(user.starUntil, nowPerfMs + STAR_DURATION_MS),
          shrunkUntil: 0,
          spinUntil: 0,
        };
      } else if (item === 'shell') {
        const sinY = Math.sin(user.yaw);
        const cosY = Math.cos(user.yaw);
        const shellSpeed = 52;
        const shell: ShellEntity = {
          id: `sh-${user.id}-${Math.floor(nowPerfMs)}-${Math.random().toString(36).slice(2, 6)}`,
          ownerId: user.id,
          x: user.x + sinY * 2.4,
          z: user.z + cosY * 2.4,
          vx: sinY * shellSpeed,
          vz: cosY * shellSpeed,
          bouncesLeft: 4,
          expiresAt: nowPerfMs + 8000,
        };
        shellsRef.current = [...shellsRef.current, shell];
        peerManager?.broadcast({ type: 'item_spawn_shell', shell });
      } else if (item === 'banana') {
        const sinY = Math.sin(user.yaw);
        const cosY = Math.cos(user.yaw);
        const banana: BananaEntity = {
          id: `bn-${user.id}-${Math.floor(nowPerfMs)}-${Math.random().toString(36).slice(2, 6)}`,
          ownerId: user.id,
          x: user.x - sinY * 2.5,
          z: user.z - cosY * 2.5,
          placedAt: nowPerfMs,
        };
        bananasRef.current = [...bananasRef.current, banana];
        peerManager?.broadcast({ type: 'item_spawn_banana', banana });
      } else if (item === 'thunder') {
        setThunderFlash(true);
        window.setTimeout(() => setThunderFlash(false), 260);
        racersRef.current = racersRef.current.map((other, idx) =>
          idx !== racerIdx && !other.finished && nowPerfMs >= other.starUntil
            ? {
                ...other,
                spinUntil: Math.max(other.spinUntil, nowPerfMs + 700),
                shrunkUntil: Math.max(other.shrunkUntil, nowPerfMs + THUNDER_SHRINK_MS),
              }
            : other
        );
        peerManager?.broadcast({ type: 'item_thunder_strike', attackerId: user.id });
      }
    };

    let disposed = false;
    let rafId = 0;
    let prevPerf = performance.now();
    let lastHudSyncAt = 0;
    let lastNetSendAt = 0;
    let lastCrashSeAt = 0;

    const tick = () => {
      if (disposed) return;
      const nowPerf = performance.now();
      const rawDt = (nowPerf - prevPerf) / 1000;
      prevPerf = nowPerf;
      const dt = pausedRef.current ? 0 : Math.min(0.05, Math.max(0.001, rawDt));

      const epochNow = Date.now();
      const msUntilStart = startEpochMs - epochNow;
      const raceStarted = msUntilStart <= 0;
      const elapsedMs = raceStarted ? epochNow - startEpochMs : 0;

      // Update world animations (LED scrolling scoreboard)
      worldAssets.updateWorld(nowPerf * 0.001);

      let nextCd: string | null = null;
      if (msUntilStart > 2000) nextCd = '3';
      else if (msUntilStart > 1000) nextCd = '2';
      else if (msUntilStart > 0) nextCd = '1';
      else if (msUntilStart > -850) nextCd = 'GO!';

      if (nextCd !== prevCountdownRef.current) {
        prevCountdownRef.current = nextCd;
        setCountdownText(nextCd);
        if (nextCd) {
          kartAudio.playCountdown(nextCd === 'GO!');
        }
      }

      if (raceStarted && !rocketCheckedRef.current) {
        rocketCheckedRef.current = true;
        if (keyStateRef.current.throttle) {
          const lIdx = racersRef.current.findIndex((r) => r.isLocal);
          if (lIdx >= 0) {
            racersRef.current[lIdx] = {
              ...racersRef.current[lIdx],
              boostUntil: nowPerf + 1450,
            };
            boostKickUntilRef.current = nowPerf + 340;
            kartAudio.playMiniTurbo(2);
          }
        }
      }

      if (raceStarted && dt > 0) {
        const isAuthoritativeCpu = playMode !== 'guest';

        for (let i = 0; i < racersRef.current.length; i++) {
          const r = racersRef.current[i];
          if (!r.isLocal && !(isAuthoritativeCpu && r.isCpu)) {
            if (r.speedMs > 0.5 && !r.finished) {
              const ex = r.x + Math.sin(r.yaw) * r.speedMs * dt * 0.45;
              const ez = r.z + Math.cos(r.yaw) * r.speedMs * dt * 0.45;
              racersRef.current[i] = { ...r, x: ex, z: ez };
            }
            continue;
          }

          let input: KartInput;
          if (r.isLocal) {
            input = {
              throttle: keyStateRef.current.throttle,
              brake: keyStateRef.current.brake,
              left: keyStateRef.current.left,
              right: keyStateRef.current.right,
              driftHeld: keyStateRef.current.driftHeld,
              driftJustPressed: keyStateRef.current.driftQueued,
              itemJustPressed: keyStateRef.current.itemQueued,
            };
            keyStateRef.current.driftQueued = false;
            keyStateRef.current.itemQueued = false;
          } else {
            const cpuIdx = Number.parseInt(r.id.replace('cpu-', ''), 10) || 0;
            input = computeCpuInput({
              cpu: r,
              cpuIndex: cpuIdx,
              track,
              difficulty: settings.cpuDifficulty,
              nowMs: nowPerf,
            });
          }

          const step = stepKartPhysics({
            racer: r,
            input,
            track,
            dt,
            nowMs: nowPerf,
            raceElapsedMs: elapsedMs,
          });
          racersRef.current[i] = step.racer;

          if (r.isLocal) {
            if (step.hopped) kartAudio.playHop();
            if (step.wallHitSpeed > 4.5 && nowPerf - lastCrashSeAt > 260) {
              lastCrashSeAt = nowPerf;
              kartAudio.playCrashHit(Math.min(1, step.wallHitSpeed / 18));
            }
            if (
              step.miniTurboTriggered === 1 ||
              step.miniTurboTriggered === 2 ||
              step.miniTurboTriggered === 3
            ) {
              kartAudio.playMiniTurbo(step.miniTurboTriggered);
              boostKickUntilRef.current = nowPerf + 300;
            }
            if (step.racer.lap > prevLapRef.current && !step.racer.finished) {
              prevLapRef.current = step.racer.lap;
              const enteringFinal = track.mode === 'circuit' && track.totalLaps > 1 && step.racer.lap === track.totalLaps;
              if (enteringFinal) {
                kartAudio.triggerFinalLap();
              } else {
                kartAudio.playLapComplete();
              }
            }
          }

          // Roulette resolution
          const cur = racersRef.current[i];
          if (cur.rouletteResult && nowPerf >= cur.rouletteUntil && cur.heldItem === null) {
            const locked = cur.rouletteResult;
            racersRef.current[i] = {
              ...cur,
              heldItem: locked,
              rouletteResult: null,
              rouletteUntil: 0,
            };
            if (cur.isLocal) {
              kartAudio.playItemLock(locked);
              setRouletteDisplayItem(null);
            }
          }

          // Item Box Pickup
          if (settings.itemsEnabled && !cur.finished) {
            const pickup = checkItemBoxPickup3D(cur, itemBoxesRef.current, nowPerf);
            if (pickup.box) {
              itemBoxesRef.current = pickup.updated;
              const rolled = rollItemForRank(cur.rank, racersRef.current.length);
              racersRef.current[i] = {
                ...racersRef.current[i],
                rouletteUntil: nowPerf + ITEM_ROULETTE_MS,
                rouletteResult: rolled,
              };
              peerManager?.broadcast({
                type: 'item_box_taken',
                boxId: pickup.box.id,
                respawnAt: pickup.box.respawnAt,
              });
            }
          }

          // Gold Coin Pickup
          if (!cur.finished) {
            const coinPick = checkCoinPickup3D(cur, coinsRef.current, nowPerf);
            if (coinPick.coin) {
              coinsRef.current = coinPick.updated;
              racersRef.current[i] = {
                ...racersRef.current[i],
                coins: Math.min(10, racersRef.current[i].coins + 1),
              };
              if (cur.isLocal) kartAudio.playCoinPickup();
              peerManager?.broadcast({
                type: 'coin_taken',
                coinId: coinPick.coin.id,
                respawnAt: coinPick.coin.respawnAt,
              });
            }
          }

          // Item Usage
          if (input.itemJustPressed && racersRef.current[i].heldItem !== null) {
            triggerItemUse(i, nowPerf);
          }
        }

        // Respawn Item Boxes & Coins
        if (settings.itemsEnabled) {
          const resp = tickItemBoxRespawns3D(itemBoxesRef.current, nowPerf);
          itemBoxesRef.current = resp.updated;
          for (const id of resp.respawnedIds) {
            peerManager?.broadcast({ type: 'item_box_respawn', boxId: id });
          }
        }

        const coinResp = tickCoinRespawns3D(coinsRef.current, nowPerf);
        coinsRef.current = coinResp.updated;
        for (const id of coinResp.respawnedIds) {
          peerManager?.broadcast({ type: 'coin_respawn', coinId: id });
        }

        // Step Green Shells & Banana Hazards
        if (shellsRef.current.length > 0) {
          const shStep = stepShells3D({
            shells: shellsRef.current,
            racers: racersRef.current,
            track,
            dt,
            nowMs: nowPerf,
          });
          shellsRef.current = shStep.shells;
          for (const rid of shStep.removedShellIds) {
            peerManager?.broadcast({ type: 'item_remove_hazard', kind: 'shell', id: rid });
          }
          for (const hitId of shStep.hitRacerIds) {
            const idx = racersRef.current.findIndex((x) => x.id === hitId);
            if (idx >= 0) {
              racersRef.current[idx] = {
                ...racersRef.current[idx],
                spinUntil: nowPerf + SPIN_OUT_MS,
              };
              if (racersRef.current[idx].isLocal) kartAudio.playSpinHit();
            }
          }
        }

        if (bananasRef.current.length > 0) {
          const banStep = checkBananaHits3D({
            bananas: bananasRef.current,
            racers: racersRef.current,
            nowMs: nowPerf,
          });
          bananasRef.current = banStep.bananas;
          for (const rid of banStep.removedBananaIds) {
            peerManager?.broadcast({ type: 'item_remove_hazard', kind: 'banana', id: rid });
          }
          for (const hitId of banStep.hitRacerIds) {
            const idx = racersRef.current.findIndex((x) => x.id === hitId);
            if (idx >= 0) {
              racersRef.current[idx] = {
                ...racersRef.current[idx],
                spinUntil: nowPerf + SPIN_OUT_MS,
              };
              if (racersRef.current[idx].isLocal) kartAudio.playSpinHit();
            }
          }
        }

        // Kart-to-Kart Bump & Star Knockback Collisions
        if (racersRef.current.length > 1) {
          const k2k = resolveKartToKartCollisions(racersRef.current, nowPerf, SPIN_OUT_MS);
          racersRef.current = k2k.racers;
          const localAfter = racersRef.current.find((r) => r.isLocal);
          if (localAfter) {
            if (k2k.hitRacerIds.includes(localAfter.id)) {
              kartAudio.playSpinHit();
            } else if (k2k.bumpRacerIds.includes(localAfter.id)) {
              kartAudio.playCrashHit(0.75);
            }
          }
        }
      }

      // Live Standings Ranks
      const rankedOrder = [...racersRef.current].sort((a, b) => {
        if (a.finished && b.finished) {
          return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0);
        }
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.totalProgress - a.totalProgress;
      });
      rankedOrder.forEach((r, idx) => {
        const refIdx = racersRef.current.findIndex((x) => x.id === r.id);
        if (refIdx >= 0) {
          racersRef.current[refIdx] = { ...racersRef.current[refIdx], rank: idx + 1 };
        }
      });

      // Sync Kart Meshes
      for (const r of racersRef.current) {
        const km = kartMeshes.get(r.id);
        if (!km) continue;
        km.root.position.set(r.x, r.y, r.z);
        km.root.rotation.y = r.yaw;

        const prevSpin = wheelSpins.get(r.id) ?? 0;
        const nextSpin = prevSpin + r.speedMs * dt * 2.8;
        wheelSpins.set(r.id, nextSpin);

        const isSpinning = nowPerf < r.spinUntil;
        const spinAngle = isSpinning ? ((r.spinUntil - nowPerf) / 1000) * 14 : 0;

        km.updateVisuals({
          steerAngle: r.steerAngle,
          wheelSpinRad: nextSpin,
          driftDir: r.driftDir,
          driftTier: r.driftTier,
          isBoosted: nowPerf < r.boostUntil,
          isStar: nowPerf < r.starUntil,
          isShrunk: nowPerf < r.shrunkUntil,
          spinAngle,
          dt: Math.max(0.008, dt),
        });
      }

      // Animate Rainbow Item Boxes & Gold Coins
      const hue = (nowPerf * 0.00045) % 1;
      for (const b of itemBoxesRef.current) {
        const m = boxMeshes.get(b.id);
        if (!m) continue;
        m.visible = b.active;
        if (b.active) {
          m.rotation.y += dt * 2.4;
          m.rotation.x += dt * 1.1;
          m.position.y = 1.18 + Math.sin(nowPerf * 0.004 + b.x) * 0.22;
          (m.material as THREE.MeshStandardMaterial).color.setHSL(hue, 0.85, 0.6);
        }
      }

      for (const c of coinsRef.current) {
        const m = coinMeshes.get(c.id);
        if (!m) continue;
        m.visible = c.active;
        if (c.active) {
          m.rotation.y += dt * 3.4;
          m.position.y = 0.92 + Math.sin(nowPerf * 0.005 + c.x) * 0.14;
        }
      }

      // Sync Shells & Bananas
      const activeShellIds = new Set(shellsRef.current.map((s) => s.id));
      for (const [id, mesh] of shellMeshes.entries()) {
        if (!activeShellIds.has(id)) {
          scene.remove(mesh);
          shellMeshes.delete(id);
        }
      }
      for (const s of shellsRef.current) {
        let mesh = shellMeshes.get(s.id);
        if (!mesh) {
          mesh = new THREE.Mesh(shellGeo, shellMat);
          scene.add(mesh);
          shellMeshes.set(s.id, mesh);
        }
        mesh.position.set(s.x, 0.55, s.z);
        mesh.rotation.y += dt * 12;
      }

      const activeBananaIds = new Set(bananasRef.current.map((b) => b.id));
      for (const [id, mesh] of bananaMeshes.entries()) {
        if (!activeBananaIds.has(id)) {
          scene.remove(mesh);
          bananaMeshes.delete(id);
        }
      }
      for (const bn of bananasRef.current) {
        let mesh = bananaMeshes.get(bn.id);
        if (!mesh) {
          mesh = new THREE.Mesh(bananaGeo, bananaMat);
          scene.add(mesh);
          bananaMeshes.set(bn.id, mesh);
        }
        mesh.position.set(bn.x, 0.48, bn.z);
      }

      for (let i = 0; i < worldAssets.checkpointRings.length; i++) {
        worldAssets.checkpointRings[i].scale.setScalar(
          1 + Math.sin(nowPerf * 0.003 + i) * 0.03
        );
      }

      // Dynamic Chase Camera & Speed-Scaled FOV (60° -> 78°)
      const local = racersRef.current.find((r) => r.isLocal) ?? racersRef.current[0];
      if (local) {
        const isBoosted = nowPerf < local.boostUntil;
        const isKicking = nowPerf < boostKickUntilRef.current;
        const followDist = isKicking ? 9.8 : isBoosted ? 9.2 : 8.1;
        const sinY = Math.sin(local.yaw);
        const cosY = Math.cos(local.yaw);
        const desiredCamX = local.x - sinY * followDist;
        const desiredCamZ = local.z - cosY * followDist;
        const desiredCamY = 4.0 + local.y * 0.4;

        const blend = 1 - Math.exp(-8.5 * Math.max(0.016, dt));
        camPos.x += (desiredCamX - camPos.x) * blend;
        camPos.y += (desiredCamY - camPos.y) * blend;
        camPos.z += (desiredCamZ - camPos.z) * blend;

        const lookAheadX = local.x + sinY * 6.8;
        const lookAheadZ = local.z + cosY * 6.8;
        camTarget.x += (lookAheadX - camTarget.x) * blend;
        camTarget.y += (1.35 + local.y * 0.35 - camTarget.y) * blend;
        camTarget.z += (lookAheadZ - camTarget.z) * blend;

        camera.position.copy(camPos);
        camera.lookAt(camTarget);

        const speedFrac = Math.min(1, local.speedKmh / 120);
        const isStarActive = nowPerf < local.starUntil;
        const targetFov = 60 + speedFrac * 10 + (isBoosted || isStarActive ? 7 : 0);
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov += (targetFov - camera.fov) * Math.min(1, 7 * Math.max(0.016, dt));
          camera.updateProjectionMatrix();
        }

        const isFinalLapNow =
          track.mode === 'circuit' && track.totalLaps > 1 && local.lap >= track.totalLaps;
        if (local.finished) {
          kartAudio.setBgmScene(local.rank <= 3 ? 'result_win' : 'result_lose');
        } else if (isStarActive) {
          kartAudio.setBgmScene('star');
        } else if (raceStarted) {
          kartAudio.setBgmScene('race', isFinalLapNow);
        }

        kartAudio.updateKartLoop(
          local.speedKmh,
          local.driftDir !== 0,
          isBoosted || isStarActive,
          local.isOffRoad,
          raceStarted && !pausedRef.current && !local.finished
        );

        if (local.finished) {
          spawnConfettiAround(local.x, local.z);
          if (!finishedReportedRef.current) {
            finishedReportedRef.current = true;
            kartAudio.playFinish(local.rank <= 3);
            const finalSnapshot = [...racersRef.current];
            window.setTimeout(() => {
              if (!disposed) onFinishRaceRef.current(finalSnapshot);
            }, 1350);
          }
        }
      }

      for (const c of confettiPieces) {
        c.mesh.position.x += c.vx * dt;
        c.mesh.position.y += c.vy * dt;
        c.mesh.position.z += c.vz * dt;
        c.vy -= 5.2 * dt;
        c.mesh.rotation.x += dt * 6;
        c.mesh.rotation.y += dt * 5;
      }

      // Broadcast telemetry at ~20Hz
      if (peerManager && nowPerf - lastNetSendAt >= 50) {
        lastNetSendAt = nowPerf;
        for (const r of racersRef.current) {
          if (r.isLocal || (playMode === 'host' && r.isCpu)) {
            peerManager.broadcast({
              type: 'racer_telemetry',
              racerId: r.id,
              x: r.x,
              y: r.y,
              z: r.z,
              yaw: r.yaw,
              speedKmh: r.speedKmh,
              driftDir: r.driftDir,
              driftTier: r.driftTier,
              boostUntil: r.boostUntil,
              starUntil: r.starUntil,
              spinUntil: r.spinUntil,
              shrunkUntil: r.shrunkUntil,
              coins: r.coins,
              lap: r.lap,
              totalProgress: r.totalProgress,
              finished: r.finished,
              finishTimeMs: r.finishTimeMs,
            });
          }
        }
      }

      // Throttle React HUD updates to ~15Hz
      if (nowPerf - lastHudSyncAt >= 66) {
        lastHudSyncAt = nowPerf;
        setHudRacers([...racersRef.current]);
        setRaceElapsedMs(elapsedMs);
        setSpeedLinesActive(
          Boolean(local && (nowPerf < local.boostUntil || nowPerf < local.starUntil || local.speedKmh > 112))
        );

        if (local && local.rouletteResult && nowPerf < local.rouletteUntil) {
          const slotIdx = Math.floor(nowPerf / 90);
          if (slotIdx !== lastRouletteTickIdxRef.current) {
            lastRouletteTickIdxRef.current = slotIdx;
            kartAudio.playRouletteTick();
          }
          setRouletteDisplayItem(ALL_ITEMS[slotIdx % ALL_ITEMS.length]);
        } else {
          lastRouletteTickIdxRef.current = -1;
          setRouletteDisplayItem(null);
        }
      }

      renderer.render(scene, camera);
      afterDraw(tick);
    };

    afterDraw(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      ro.disconnect();
      kartAudio.silenceLoops();
      for (const d of worldAssets.disposables) d.dispose();
      boxGeo.dispose();
      for (const m of boxMeshes.values()) (m.material as THREE.Material).dispose();
      coinGeo.dispose();
      coinMat.dispose();
      shellGeo.dispose();
      shellMat.dispose();
      bananaGeo.dispose();
      bananaMat.dispose();
      confettiGeo.dispose();
      for (const c of confettiPieces) (c.mesh.material as THREE.Material).dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [
    peerManager,
    playMode,
    settings.cpuDifficulty,
    settings.itemsEnabled,
    settings.timeOfDay,
    startEpochMs,
    track,
  ]);

  const handleTouchControl = (
    key: 'left' | 'right' | 'throttle' | 'drift' | 'item',
    active: boolean
  ) => {
    if (key === 'left') keyStateRef.current.left = active;
    else if (key === 'right') keyStateRef.current.right = active;
    else if (key === 'throttle') keyStateRef.current.throttle = active;
    else if (key === 'drift') {
      if (active && !keyStateRef.current.driftHeld) keyStateRef.current.driftQueued = true;
      keyStateRef.current.driftHeld = active;
    } else if (key === 'item' && active) {
      keyStateRef.current.itemQueued = true;
    }
  };

  const localRacer = hudRacers.find((r) => r.isLocal) ?? null;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b0f17]">
      <div ref={mountRef} className="w-full h-full" />
      {thunderFlash && (
        <div className="pointer-events-none fixed inset-0 z-30 bg-white/65" />
      )}
      <RaceHud3D
        racers={hudRacers}
        localRacer={localRacer}
        track={track}
        countdownText={countdownText}
        raceElapsedMs={raceElapsedMs}
        paused={paused}
        rouletteDisplayItem={rouletteDisplayItem}
        speedLinesActive={speedLinesActive}
        onTogglePause={togglePause}
        onRespawn={respawnLocal}
        onExitRace={onExitRace}
        onTouchControl={handleTouchControl}
      />
    </div>
  );
}
