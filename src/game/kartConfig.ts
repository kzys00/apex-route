import type {
  KartBodyId,
  KartConfig,
  KartDerivedStats,
  KartGliderId,
  KartStatBars,
  KartTireId,
} from './types';

export const PLAYER_NAME_KEY = 'apex_route_3d_player_name_v1';
export const KART_CONFIG_KEY = 'apex_route_3d_kart_config_v1';

export interface KartBodySpec {
  id: KartBodyId;
  name: string;
  tag: string;
  desc: string;
  speedPts: number;
  accelPts: number;
  weightPts: number;
  handlingPts: number;
  gripPts: number;
}

export interface KartTireSpec {
  id: KartTireId;
  name: string;
  tag: string;
  desc: string;
  speedPts: number;
  accelPts: number;
  weightPts: number;
  handlingPts: number;
  gripPts: number;
}

export interface KartGliderSpec {
  id: KartGliderId;
  name: string;
  tag: string;
  desc: string;
  speedPts: number;
  accelPts: number;
  weightPts: number;
  handlingPts: number;
  gripPts: number;
}

export const KART_BODIES: KartBodySpec[] = [
  {
    id: 'standard',
    name: 'スタンダードカート',
    tag: 'BALANCE',
    desc: '癖のないオールラウンダー王道マシン',
    speedPts: 36,
    accelPts: 36,
    weightPts: 32,
    handlingPts: 38,
    gripPts: 36,
  },
  {
    id: 'coupe',
    name: 'スポーツクーペ',
    tag: 'GT AERO',
    desc: '高速域の伸びと直進安定性に優れたGTボディ',
    speedPts: 48,
    accelPts: 28,
    weightPts: 40,
    handlingPts: 30,
    gripPts: 32,
  },
  {
    id: 'buggy',
    name: 'オフロードバギー',
    tag: 'ALL-TERRAIN',
    desc: '段差や路肩でも減速しにくい頑丈シャーシ',
    speedPts: 30,
    accelPts: 40,
    weightPts: 44,
    handlingPts: 34,
    gripPts: 48,
  },
  {
    id: 'formula',
    name: 'フォーミュラF1',
    tag: 'TOP SPEED',
    desc: '最高速特化の空力ウィング＆低重心ノーズ',
    speedPts: 54,
    accelPts: 24,
    weightPts: 34,
    handlingPts: 36,
    gripPts: 28,
  },
  {
    id: 'pipe',
    name: 'パイプフレーム',
    tag: 'LIGHTWEIGHT',
    desc: '超軽量・ロケット加速＆鋭いコーナー性能',
    speedPts: 26,
    accelPts: 52,
    weightPts: 20,
    handlingPts: 50,
    gripPts: 36,
  },
];

export const KART_TIRES: KartTireSpec[] = [
  {
    id: 'normal',
    name: 'ノーマルタイヤ',
    tag: 'STANDARD',
    desc: 'あらゆる路面に対応できる万能トレッド',
    speedPts: 22,
    accelPts: 24,
    weightPts: 20,
    handlingPts: 24,
    gripPts: 24,
  },
  {
    id: 'slick',
    name: 'スリックタイヤ',
    tag: 'ASPHALT PRO',
    desc: '舗装路の最高速とミニターボ溜めが最速級',
    speedPts: 34,
    accelPts: 16,
    weightPts: 24,
    handlingPts: 18,
    gripPts: 14,
  },
  {
    id: 'wild',
    name: 'ワイルドタイヤ',
    tag: 'HEAVY GRIP',
    desc: 'ブロックパターンの巨体タイヤでダート無双',
    speedPts: 24,
    accelPts: 18,
    weightPts: 34,
    handlingPts: 16,
    gripPts: 36,
  },
  {
    id: 'roller',
    name: 'ローラータイヤ',
    tag: 'CORNERING',
    desc: '小径・超軽量でインを突く圧倒的ハンドリング',
    speedPts: 14,
    accelPts: 36,
    weightPts: 12,
    handlingPts: 36,
    gripPts: 26,
  },
  {
    id: 'offroad',
    name: 'オフロードタイヤ',
    tag: 'TOUGH',
    desc: '悪路での失速を抑えるタフな厚底ラジアル',
    speedPts: 20,
    accelPts: 22,
    weightPts: 28,
    handlingPts: 22,
    gripPts: 34,
  },
];

export const KART_GLIDERS: KartGliderSpec[] = [
  {
    id: 'super',
    name: 'スーパーグライダー',
    tag: 'CLASSIC WING',
    desc: '均整の取れたスタンダードな空力バランス',
    speedPts: 12,
    accelPts: 12,
    weightPts: 12,
    handlingPts: 12,
    gripPts: 12,
  },
  {
    id: 'parafoil',
    name: 'パラフォイル',
    tag: 'FEATHER',
    desc: '軽量ファブリックで加速とコーナリング向上',
    speedPts: 8,
    accelPts: 18,
    weightPts: 6,
    handlingPts: 18,
    gripPts: 16,
  },
  {
    id: 'kite',
    name: 'トライアングルカイト',
    tag: 'HIGH DOWNFORCE',
    desc: '路面吸い付きとドリフト安定性を高めるデルタ翼',
    speedPts: 14,
    accelPts: 10,
    weightPts: 14,
    handlingPts: 12,
    gripPts: 20,
  },
  {
    id: 'stealth',
    name: 'ステルスウイング',
    tag: 'CARBON AERO',
    desc: '最高速を極限まで伸ばすカーボン製シャーク翼',
    speedPts: 20,
    accelPts: 8,
    weightPts: 18,
    handlingPts: 8,
    gripPts: 10,
  },
];

export const KART_COLORS: Array<{ id: string; label: string; color: string; accentColor: string }> = [
  { id: 'red', label: 'レーシングレッド', color: '#ef4444', accentColor: '#fef08a' },
  { id: 'blue', label: 'コバルトブルー', color: '#2563eb', accentColor: '#38bdf8' },
  { id: 'emerald', label: 'エメラルド', color: '#10b981', accentColor: '#fde047' },
  { id: 'amber', label: 'サンバースト', color: '#f59e0b', accentColor: '#1e293b' },
  { id: 'violet', label: 'プラズマバイオレット', color: '#8b5cf6', accentColor: '#f472b6' },
  { id: 'white', label: 'パールホワイト', color: '#f8fafc', accentColor: '#ef4444' },
  { id: 'pink', label: 'チェリーピンク', color: '#ec4899', accentColor: '#fef08a' },
  { id: 'cyan', label: 'スカイシアン', color: '#06b6d4', accentColor: '#0f172a' },
];

export const DEFAULT_KART_CONFIG: KartConfig = {
  bodyId: 'standard',
  tireId: 'normal',
  gliderId: 'super',
  color: KART_COLORS[0].color,
  accentColor: KART_COLORS[0].accentColor,
};

function clampStat(val: number): number {
  return Math.max(15, Math.min(100, Math.round(val)));
}

export function normalizeKartConfig(kart: KartConfig): Required<KartConfig> {
  const body = KART_BODIES.some((b) => b.id === kart.bodyId) ? kart.bodyId : 'standard';
  const tire = KART_TIRES.some((t) => t.id === kart.tireId) ? kart.tireId : 'normal';
  const glider = KART_GLIDERS.some((g) => g.id === kart.gliderId) ? (kart.gliderId as KartGliderId) : 'super';
  return {
    bodyId: body,
    tireId: tire,
    gliderId: glider,
    color: kart.color || DEFAULT_KART_CONFIG.color,
    accentColor: kart.accentColor || DEFAULT_KART_CONFIG.accentColor,
  };
}

export function computeStatBars(kart: KartConfig): KartStatBars {
  const norm = normalizeKartConfig(kart);
  const body = KART_BODIES.find((b) => b.id === norm.bodyId) ?? KART_BODIES[0];
  const tire = KART_TIRES.find((t) => t.id === norm.tireId) ?? KART_TIRES[0];
  const glider = KART_GLIDERS.find((g) => g.id === norm.gliderId) ?? KART_GLIDERS[0];

  return {
    speed: clampStat(body.speedPts + tire.speedPts + glider.speedPts),
    accel: clampStat(body.accelPts + tire.accelPts + glider.accelPts),
    weight: clampStat(body.weightPts + tire.weightPts + glider.weightPts),
    handling: clampStat(body.handlingPts + tire.handlingPts + glider.handlingPts),
    grip: clampStat(body.gripPts + tire.gripPts + glider.gripPts),
  };
}

export function computeKartStats(kart: KartConfig): KartDerivedStats {
  const bars = computeStatBars(kart);

  // Realistic 1m = 1.0 unit scale: 92 .. 116 km/h base top speed before coins/boosts
  const maxSpeedKmh = 90 + (bars.speed / 100) * 26;
  const accelScale = 0.82 + (bars.accel / 100) * 0.42; // 0.88 .. 1.24x
  const weightScale = 0.78 + (bars.weight / 100) * 0.5; // 0.85 .. 1.28x
  const turnRateScale = 0.86 + (bars.handling / 100) * 0.28; // 0.90 .. 1.14x
  const driftChargeScale = 0.9 + ((bars.grip * 0.55 + bars.handling * 0.45) / 100) * 0.35;
  const offRoadPenaltyFactor = 0.52 + (bars.grip / 100) * 0.38; // 0.58 .. 0.90

  return {
    maxSpeedKmh,
    accelScale,
    weightScale,
    turnRateScale,
    driftChargeScale,
    offRoadPenaltyFactor,
    bars,
  };
}

export function loadPlayerName(): string {
  if (typeof window === 'undefined' || !window.localStorage) return 'プレイヤー1';
  try {
    const val = window.localStorage.getItem(PLAYER_NAME_KEY);
    return val && val.trim() ? val.trim().slice(0, 14) : 'プレイヤー1';
  } catch {
    return 'プレイヤー1';
  }
}

export function savePlayerName(name: string): string {
  const clean = name.trim().slice(0, 14) || 'プレイヤー1';
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(PLAYER_NAME_KEY, clean);
    } catch {
      // Ignore
    }
  }
  return clean;
}

export function loadKartConfig(): KartConfig {
  if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_KART_CONFIG };
  try {
    const raw = window.localStorage.getItem(KART_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_KART_CONFIG };
    const parsed = JSON.parse(raw) as Partial<KartConfig>;
    return normalizeKartConfig({
      bodyId: (parsed.bodyId as KartBodyId) ?? DEFAULT_KART_CONFIG.bodyId,
      tireId: (parsed.tireId as KartTireId) ?? DEFAULT_KART_CONFIG.tireId,
      gliderId: (parsed.gliderId as KartGliderId) ?? DEFAULT_KART_CONFIG.gliderId,
      color: typeof parsed.color === 'string' ? parsed.color : DEFAULT_KART_CONFIG.color,
      accentColor:
        typeof parsed.accentColor === 'string' ? parsed.accentColor : DEFAULT_KART_CONFIG.accentColor,
    });
  } catch {
    return { ...DEFAULT_KART_CONFIG };
  }
}

export function saveKartConfig(config: KartConfig): KartConfig {
  const normalized = normalizeKartConfig(config);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(KART_CONFIG_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore
    }
  }
  return normalized;
}

export function makeCpuKart(index: number): KartConfig {
  const body = KART_BODIES[index % KART_BODIES.length].id;
  const tire = KART_TIRES[(index + 1) % KART_TIRES.length].id;
  const glider = KART_GLIDERS[(index + 2) % KART_GLIDERS.length].id;
  const palette = KART_COLORS[(index + 1) % KART_COLORS.length];
  return {
    bodyId: body,
    tireId: tire,
    gliderId: glider,
    color: palette.color,
    accentColor: palette.accentColor,
  };
}
