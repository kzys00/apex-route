export interface LatLng {
  lat: number;
  lng: number;
}

export type RaceMode = 'sprint' | 'circuit';
export type CpuDifficulty = 'normal' | 'hard' | 'master';
export type TimeOfDay = 'day' | 'sunset' | 'night';

export type KartBodyId = 'standard' | 'coupe' | 'buggy' | 'formula' | 'pipe';
export type KartTireId = 'normal' | 'slick' | 'wild' | 'roller' | 'offroad';
export type KartGliderId = 'super' | 'parafoil' | 'kite' | 'stealth';
export type KartItemType = 'mushroom' | 'shell' | 'banana' | 'thunder' | 'star';

export type OsmBuildingKind =
  | 'office'
  | 'commercial'
  | 'house'
  | 'residential'
  | 'apartments'
  | 'station'
  | 'amenity';

export interface XZPoint {
  x: number;
  z: number;
}

export interface OsmBuilding3D {
  id: string;
  kind: OsmBuildingKind;
  footprintXZ: XZPoint[];
  centerX: number;
  centerZ: number;
  boundingRadiusM: number;
  heightM: number;
  levels: number;
  hasHelipad?: boolean;
  label?: string;
  facingYaw?: number;
}

export interface OsmPolygon3D {
  id: string;
  kind: 'park' | 'water';
  footprintXZ: XZPoint[];
  centerX: number;
  centerZ: number;
}

export interface CitySceneData {
  source: 'overpass' | 'procedural';
  buildings: OsmBuilding3D[];
  parks: OsmPolygon3D[];
  waters: OsmPolygon3D[];
}

export type AppScreen =
  | 'title'
  | 'course_builder'
  | 'race_settings'
  | 'kart_garage'
  | 'lobby'
  | 'race'
  | 'result';

export type PlayMode = 'solo' | 'host' | 'guest';

export interface KartConfig {
  bodyId: KartBodyId;
  tireId: KartTireId;
  gliderId?: KartGliderId;
  color: string;
  accentColor: string;
}

export interface KartStatBars {
  speed: number; // スピード (0..100)
  accel: number; // かそく (0..100)
  weight: number; // おもさ (0..100)
  handling: number; // まがりやすさ (0..100)
  grip: number; // すべりにくさ (0..100)
}

export interface KartDerivedStats {
  maxSpeedKmh: number;
  accelScale: number;
  weightScale: number;
  turnRateScale: number;
  driftChargeScale: number;
  offRoadPenaltyFactor: number; // 0.48 = slow offroad, 0.90 = strong offroad
  bars: KartStatBars;
}

export interface RaceSettings {
  cpuCount: number; // 0..7
  cpuDifficulty: CpuDifficulty;
  totalLaps: number; // 1..5 (used in circuit)
  itemsEnabled: boolean;
  timeOfDay: TimeOfDay;
}

export interface TrackPoint3D extends LatLng {
  x: number; // East meters from origin
  z: number; // South meters from origin (-North)
  tx: number; // Unit tangent X
  tz: number; // Unit tangent Z
  nx: number; // Unit right-normal X
  nz: number; // Unit right-normal Z
  distFromStartM: number;
}

export interface PlaceHint {
  name: string;
  x: number;
  z: number;
  kind: 'office' | 'shop' | 'tower' | 'park';
}

export interface TrackData3D {
  origin: LatLng;
  waypoints: LatLng[];
  points: TrackPoint3D[];
  totalLengthM: number;
  roadWidthM: number; // 10-12m real width
  mode: RaceMode;
  totalLaps: number;
  isClosed: boolean;
  placeHints: PlaceHint[];
  cityData?: CitySceneData;
}

export interface ItemBoxEntity {
  id: string;
  x: number;
  z: number;
  active: boolean;
  respawnAt: number;
}

export interface CoinEntity {
  id: string;
  x: number;
  z: number;
  active: boolean;
  respawnAt: number;
}

export interface ShellEntity {
  id: string;
  ownerId: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  bouncesLeft: number;
  expiresAt: number;
}

export interface BananaEntity {
  id: string;
  ownerId: string;
  x: number;
  z: number;
  placedAt: number;
}

export interface RacerState {
  id: string;
  name: string;
  isLocal: boolean;
  isCpu: boolean;
  kart: KartConfig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  speedMs: number;
  speedKmh: number;
  steerAngle: number;
  hopVelocityY: number;
  driftDir: -1 | 0 | 1;
  driftChargeSec: number;
  driftTier: 0 | 1 | 2 | 3; // 0: none, 1: blue MT, 2: orange SMT, 3: purple UMT
  boostUntil: number;
  starUntil: number;
  spinUntil: number;
  shrunkUntil: number;
  coins: number; // 0..10 (boosts top speed +1.0% per coin)
  isOffRoad: boolean;
  isWrongWay: boolean;
  segmentIndex: number;
  sectorMask: number; // bitmask of mid-lap checkpoints (bit0: >=0.3, bit1: >=0.65)
  lap: number;
  lapProgress: number;
  totalProgress: number;
  rank: number;
  heldItem: KartItemType | null;
  rouletteUntil: number;
  rouletteResult: KartItemType | null;
  finished: boolean;
  finishTimeMs: number | null;
  lastNetUpdateAt: number;
}

export interface LobbyParticipant {
  peerId: string;
  name: string;
  kart: KartConfig;
  ready: boolean;
  isHost: boolean;
  lastHeartbeatAt: number;
}

export type PeerNetStatus =
  | 'idle'
  | 'creating'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'error'
  | 'disconnected';

export type NetMessage =
  | { type: 'ping'; sentAt: number }
  | { type: 'pong'; sentAt: number }
  | { type: 'join_hello'; name: string; kart: KartConfig }
  | { type: 'player_update'; name: string; kart: KartConfig; ready: boolean }
  | { type: 'lobby_roster'; participants: LobbyParticipant[]; settings: RaceSettings; hasCourse: boolean }
  | { type: 'race_start'; track: TrackData3D; settings: RaceSettings; participants: LobbyParticipant[]; startEpochMs: number }
  | {
      type: 'racer_telemetry';
      racerId: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      speedKmh: number;
      driftDir: -1 | 0 | 1;
      driftTier: 0 | 1 | 2 | 3;
      boostUntil: number;
      starUntil?: number;
      spinUntil: number;
      shrunkUntil: number;
      coins?: number;
      lap: number;
      totalProgress: number;
      finished: boolean;
      finishTimeMs: number | null;
    }
  | { type: 'item_box_taken'; boxId: string; respawnAt: number }
  | { type: 'item_box_respawn'; boxId: string }
  | { type: 'coin_taken'; coinId: string; respawnAt: number }
  | { type: 'coin_respawn'; coinId: string }
  | { type: 'item_spawn_shell'; shell: ShellEntity }
  | { type: 'item_spawn_banana'; banana: BananaEntity }
  | { type: 'item_remove_hazard'; kind: 'shell' | 'banana'; id: string }
  | { type: 'item_thunder_strike'; attackerId: string }
  | { type: 'return_to_lobby' };

export interface ToastNotice {
  id: number;
  kind: 'info' | 'warning' | 'error' | 'success';
  text: string;
}
