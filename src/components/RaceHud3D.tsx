import { useEffect, useRef } from 'react';
import { AlertTriangle, Pause, RotateCcw } from 'lucide-react';
import { ITEM_META } from '../game/items';
import type { KartItemType, RacerState, TrackData3D } from '../game/types';
import { AudioControls } from './AudioControls';
import { ItemIcon } from './ItemIcon';

interface RaceHud3DProps {
  racers: RacerState[];
  localRacer: RacerState | null;
  track: TrackData3D;
  countdownText: string | null;
  raceElapsedMs: number;
  paused: boolean;
  rouletteDisplayItem: KartItemType | null;
  speedLinesActive: boolean;
  onTogglePause: () => void;
  onRespawn: () => void;
  onExitRace: () => void;
  onTouchControl: (key: 'left' | 'right' | 'throttle' | 'drift' | 'item', active: boolean) => void;
}

const RANK_SUFFIX = ['st', 'nd', 'rd', 'th', 'th', 'th', 'th', 'th'];

function getRankGradientClass(rank: number): string {
  if (rank === 1) return 'bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-500 bg-clip-text text-transparent drop-shadow-[0_4px_12px_rgba(251,191,36,0.5)]';
  if (rank === 2) return 'bg-gradient-to-b from-white via-slate-200 to-slate-400 bg-clip-text text-transparent drop-shadow-[0_4px_12px_rgba(226,232,240,0.4)]';
  if (rank === 3) return 'bg-gradient-to-b from-orange-200 via-orange-400 to-amber-700 bg-clip-text text-transparent drop-shadow-[0_4px_12px_rgba(249,115,22,0.4)]';
  return 'text-white drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)]';
}

function formatTimer(ms: number): string {
  const safe = Math.max(0, ms);
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const tenths = Math.floor((safe % 1000) / 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function RaceHud3D({
  racers,
  localRacer,
  track,
  countdownText,
  raceElapsedMs,
  paused,
  rouletteDisplayItem,
  speedLinesActive,
  onTogglePause,
  onRespawn,
  onExitRace,
  onTouchControl,
}: RaceHud3DProps) {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const sortedRacers = [...racers].sort((a, b) => a.rank - b.rank);

  // Seamless glowing neon-white route minimap with color-coded icons & player directional arrow
  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas || track.points.length < 2) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of track.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }

    const pad = 16;
    const spanX = Math.max(20, maxX - minX);
    const spanZ = Math.max(20, maxZ - minZ);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const offX = (w - spanX * scale) * 0.5 - minX * scale;
    const offY = (h - spanZ * scale) * 0.5 - minZ * scale;

    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.points.forEach((p, idx) => {
      const mx = p.x * scale + offX;
      const my = p.z * scale + offY;
      if (idx === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.stroke();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.restore();

    const p0 = track.points[0];
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(p0.x * scale + offX, p0.z * scale + offY, 4.2, 0, Math.PI * 2);
    ctx.fill();

    for (const r of racers) {
      if (r.isLocal) continue;
      const rx = r.x * scale + offX;
      const ry = r.z * scale + offY;
      ctx.fillStyle = r.kart.color;
      ctx.beginPath();
      ctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    const me = racers.find((r) => r.isLocal);
    if (me) {
      const px = me.x * scale + offX;
      const py = me.z * scale + offY;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.atan2(Math.cos(me.yaw), Math.sin(me.yaw)));
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }, [racers, track]);

  const rank = localRacer?.rank ?? 1;
  const speedKmh = Math.round(localRacer?.speedKmh ?? 0);
  const coins = Math.min(10, Math.max(0, localRacer?.coins ?? 0));
  const totalLaps = track.mode === 'circuit' ? track.totalLaps : 1;
  const displayLap = Math.min(totalLaps, localRacer?.lap ?? 1);
  const isFinalLap = track.mode === 'circuit' && totalLaps > 1 && displayLap === totalLaps;
  const progressPct = Math.round((localRacer?.totalProgress ?? 0) * 100);
  const activeItem = localRacer?.heldItem ?? rouletteDisplayItem;
  const isRouletting = Boolean(rouletteDisplayItem && !localRacer?.heldItem);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden">
      {speedLinesActive && (
        <svg
          className="pointer-events-none fixed inset-0 w-full h-full opacity-55"
          viewBox="0 0 1000 600"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {Array.from({ length: 28 }).map((_, idx) => {
            const ang = (idx / 28) * Math.PI * 2;
            const r1 = 360 + (idx % 3) * 30;
            const r2 = 640;
            const x1 = 500 + Math.cos(ang) * r1;
            const y1 = 300 + Math.sin(ang) * r1 * 0.65;
            const x2 = 500 + Math.cos(ang) * r2;
            const y2 = 300 + Math.sin(ang) * r2 * 0.65;
            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={idx % 2 === 0 ? '#ffffff' : '#38bdf8'}
                strokeWidth={idx % 3 === 0 ? 3.2 : 1.8}
                strokeLinecap="round"
              />
            );
          })}
        </svg>
      )}

      {/* Top-Left: Hexagonal Item Roulette Slot + Compact Rival Standings */}
      <div className="absolute top-3 left-3 flex items-start gap-3">
        <div className="flex flex-col items-center gap-1 shrink-0">
          <div
            className={`mk-hex-slot w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center shadow-[0_0_24px_rgba(34,211,238,0.3)] border-2 ${
              isRouletting
                ? 'bg-gradient-to-br from-cyan-500/40 via-amber-400/35 to-fuchsia-500/40 border-amber-300'
                : activeItem
                  ? 'bg-[#070b12]/90 border-amber-400'
                  : 'bg-[#070b12]/80 border-white/20'
            }`}
          >
            {activeItem ? (
              <div className={isRouletting ? 'opacity-85 scale-90' : 'scale-105 transition-transform'}>
                <ItemIcon item={activeItem} size={46} />
              </div>
            ) : (
              <span className="text-[10px] font-black tracking-wider text-slate-400">ITEM</span>
            )}
          </div>
          {localRacer?.heldItem && (
            <div className="px-2 py-0.5 rounded bg-[#070b12]/90 border border-amber-400/60 text-[10px] font-black text-amber-300 whitespace-nowrap">
              {ITEM_META[localRacer.heldItem].label}
            </div>
          )}
        </div>

        {racers.length > 1 && (
          <div className="hidden sm:flex flex-col gap-0.5 bg-[#070b12]/78 border border-white/12 rounded-xl p-1.5 min-w-[144px]">
            {sortedRacers.slice(0, 4).map((r) => (
              <div
                key={r.id}
                className={`flex items-center justify-between gap-2 px-2 py-0.5 rounded text-[11px] font-bold ${
                  r.isLocal ? 'bg-amber-400/22 text-white' : 'text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono-num w-3 text-right text-amber-300">{r.rank}</span>
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: r.kart.color }}
                  />
                  <span className="truncate max-w-[74px]">{r.name}</span>
                </div>
                <span className="font-mono-num text-[10px] text-slate-400">
                  {r.finished ? 'GOAL' : `${Math.round(r.totalProgress * 100)}%`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Top-Right: Timer + BGM/SE Audio Controls + Respawn + Pause */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5 sm:gap-2">
        <div className="px-3 py-1.5 rounded-xl bg-[#070b12]/84 border border-white/15 font-mono-num text-xs sm:text-sm font-black text-white shadow-lg">
          {formatTimer(raceElapsedMs)}
        </div>
        <AudioControls compact />
        <button
          type="button"
          onClick={onRespawn}
          title="コース復帰 (R)"
          className="pointer-events-auto p-2 rounded-xl bg-[#070b12]/86 border border-white/15 text-slate-200 hover:bg-slate-800 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onTogglePause}
          title="ポーズ (P / Esc)"
          className="pointer-events-auto p-2 rounded-xl bg-[#070b12]/86 border border-white/15 text-slate-200 hover:bg-slate-800 cursor-pointer"
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>

      {/* Right Edge: Seamless Glowing Neon-White Route Minimap */}
      <div className="hidden sm:flex flex-col items-center absolute right-3 top-1/2 -translate-y-1/2 rounded-2xl bg-[#070b12]/48 border border-white/10 p-1.5">
        <canvas ref={minimapRef} width={146} height={146} className="block" />
      </div>

      {/* Center Alerts: Countdown / Wrong Way / Off-Road */}
      {countdownText && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            key={countdownText}
            className="animate-rank-pop font-display text-7xl sm:text-8xl font-black italic tracking-tight text-amber-400 drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)]"
          >
            {countdownText}
          </div>
        </div>
      )}

      {!countdownText && localRacer?.isWrongWay && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600/95 text-white font-black text-base shadow-xl">
          <AlertTriangle className="w-5 h-5" />
          <span>逆走注意 / WRONG WAY</span>
        </div>
      )}

      {!countdownText && !localRacer?.isWrongWay && localRacer?.isOffRoad && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-lg bg-amber-500/90 text-slate-950 font-black text-xs shadow">
          OFF-ROAD（減速中）
        </div>
      )}

      {/* Bottom-Left: Large Dynamic Bold Italic Rank + Expanding Light Ring Burst */}
      <div className="absolute bottom-4 left-4 flex items-end gap-1.5">
        <div className="relative flex items-baseline gap-1 px-3 py-1">
          <span
            key={`ring-${rank}`}
            className="animate-rank-ring pointer-events-none absolute -inset-1 rounded-full border-2 border-amber-300/75"
          />
          <span
            key={rank}
            className={`animate-rank-pop font-racing text-6xl sm:text-7xl font-black leading-none ${getRankGradientClass(
              rank
            )}`}
          >
            {rank}
          </span>
          <span className="text-2xl font-black italic text-slate-200 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
            {RANK_SUFFIX[rank - 1] ?? 'th'}
          </span>
          <span className="ml-1.5 text-xs font-black text-slate-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
            / {racers.length}
          </span>
        </div>
      </div>

      {/* Bottom-Right: Angled Translucent Glass HUD Card (LAP / FINAL LAP, COINS 00/10, Speedometer) */}
      <div className="absolute bottom-4 right-4 mk-hud-angled bg-[#070b12]/88 border-l-4 border-cyan-400 pl-7 pr-5 py-3 min-w-[215px] shadow-[0_12px_32px_rgba(0,0,0,0.75)]">
        <div className="flex items-center justify-between gap-4 mb-1">
          {isFinalLap ? (
            <span className="animate-final-lap font-racing text-xs font-black text-rose-400 tracking-wider">
              FINAL LAP!
            </span>
          ) : (
            <span className="font-racing text-xs font-black text-cyan-300 tracking-wider">
              {track.mode === 'circuit' ? `LAP ${displayLap}/${totalLaps}` : 'SPRINT ROUTE'}
            </span>
          )}

          {/* Gold Coins 00/10 */}
          <div className="flex items-center gap-1.5 font-mono-num text-xs font-black text-amber-300">
            <span className="inline-block w-3 h-3 rounded-full bg-gradient-to-br from-yellow-200 to-amber-500 border border-amber-200 shadow-sm" />
            <span>
              COINS {String(coins).padStart(2, '0')}/10
            </span>
          </div>
        </div>

        <div className="flex items-baseline justify-end gap-1.5">
          <span className="font-mono-num text-4xl sm:text-5xl font-black text-white leading-none">
            {speedKmh}
          </span>
          <span className="text-xs font-black italic text-slate-400">km/h</span>
        </div>

        <div className="w-full h-1.5 rounded-full bg-slate-800 mt-2 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 via-amber-400 to-orange-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Mobile Touch Controls */}
      <div className="sm:hidden pointer-events-auto absolute bottom-24 left-3 right-3 flex justify-between items-end">
        <div className="flex gap-2">
          <button
            type="button"
            onPointerDown={() => onTouchControl('left', true)}
            onPointerUp={() => onTouchControl('left', false)}
            onPointerCancel={() => onTouchControl('left', false)}
            className="w-12 h-12 rounded-xl bg-slate-900/85 border border-slate-600 text-white font-black text-lg"
          >
            ◀
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchControl('right', true)}
            onPointerUp={() => onTouchControl('right', false)}
            onPointerCancel={() => onTouchControl('right', false)}
            className="w-12 h-12 rounded-xl bg-slate-900/85 border border-slate-600 text-white font-black text-lg"
          >
            ▶
          </button>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onPointerDown={() => onTouchControl('item', true)}
            onPointerUp={() => onTouchControl('item', false)}
            className="px-3 h-12 rounded-xl bg-sky-600/90 text-white font-black text-xs"
          >
            ITEM
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchControl('drift', true)}
            onPointerUp={() => onTouchControl('drift', false)}
            onPointerCancel={() => onTouchControl('drift', false)}
            className="px-3 h-12 rounded-xl bg-amber-500/90 text-slate-950 font-black text-xs"
          >
            DRIFT
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchControl('throttle', true)}
            onPointerUp={() => onTouchControl('throttle', false)}
            onPointerCancel={() => onTouchControl('throttle', false)}
            className="px-4 h-12 rounded-xl bg-emerald-500/90 text-slate-950 font-black text-xs"
          >
            GO
          </button>
        </div>
      </div>

      {/* Pause Modal Overlay */}
      {paused && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0a101d] p-6 text-center shadow-2xl">
            <h2 className="font-racing text-2xl font-black text-white">ポーズ</h2>
            <p className="mt-1 text-xs text-slate-400">Esc または P キーで再開できます</p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-black text-sm cursor-pointer"
              >
                レースに戻る
              </button>
              <button
                type="button"
                onClick={onRespawn}
                className="w-full py-3 rounded-xl border border-white/12 bg-[#050811] hover:bg-white/10 text-white font-bold text-sm cursor-pointer"
              >
                コース上に復帰する (R)
              </button>
              <button
                type="button"
                onClick={onExitRace}
                className="w-full py-3 rounded-xl border border-white/12 bg-[#050811] hover:bg-rose-950/50 text-slate-300 font-bold text-sm cursor-pointer"
              >
                レースを終了する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
