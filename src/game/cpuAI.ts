import { closestPointOn3DTrack, normalizeYawDiff } from './geo3d';
import type { KartInput } from './kartPhysics';
import type { CpuDifficulty, RacerState, TrackData3D } from './types';

export const CPU_NAMES = [
  'ヒロ',
  'ユナ',
  'ケンジ',
  'サクラ',
  'タクミ',
  'ミオ',
  'リョウ',
];

const DIFFICULTY_SPEED_SCALE: Record<CpuDifficulty, number> = {
  normal: 0.78,
  hard: 0.91,
  master: 1.02,
};

/**
 * Compute steering, throttle, drift, and item trigger inputs for a CPU racer.
 */
export function computeCpuInput(params: {
  cpu: RacerState;
  cpuIndex: number;
  track: TrackData3D;
  difficulty: CpuDifficulty;
  nowMs: number;
}): KartInput {
  const { cpu, cpuIndex, track, difficulty, nowMs } = params;
  if (cpu.finished || track.points.length < 2) {
    return {
      throttle: false,
      brake: false,
      left: false,
      right: false,
      driftHeld: false,
      driftJustPressed: false,
      itemJustPressed: false,
    };
  }

  const match = closestPointOn3DTrack(cpu.x, cpu.z, track.points, cpu.segmentIndex, 45);
  const segCount = track.points.length;

  // Look ahead 22m along track (about 4-5 points ahead)
  const lookAheadIdx = track.isClosed
    ? (match.segmentIndex + 5) % segCount
    : Math.min(segCount - 1, match.segmentIndex + 5);
  const targetPt = track.points[lookAheadIdx];

  // Give each CPU a slightly distinct lateral lane offset (-2.5m..+2.5m)
  const laneOffset = ((cpuIndex % 5) - 2) * 1.1;
  const tx = targetPt.x + targetPt.nx * laneOffset;
  const tz = targetPt.z + targetPt.nz * laneOffset;

  const desiredYaw = Math.atan2(tx - cpu.x, tz - cpu.z);
  const diff = normalizeYawDiff(desiredYaw, cpu.yaw);

  const left = diff > 0.08;
  const right = diff < -0.08;

  // Speed throttling based on difficulty + corner tightness
  const cornerSharpness = Math.abs(diff);
  const targetMaxFrac = DIFFICULTY_SPEED_SCALE[difficulty] * (cornerSharpness > 0.65 ? 0.8 : 1.0);
  const throttle = cpu.speedKmh < 112 * targetMaxFrac;
  const driftHeld = difficulty !== 'normal' && cornerSharpness > 0.42 && cpu.speedMs > 12;

  // Use held item shortly after roulette resolves
  const itemJustPressed =
    cpu.heldItem !== null &&
    cpu.rouletteUntil <= nowMs &&
    ((cpuIndex * 137 + Math.floor(nowMs / 400)) % 7 === 0);

  return {
    throttle,
    brake: false,
    left,
    right,
    driftHeld,
    driftJustPressed: false,
    itemJustPressed,
  };
}
