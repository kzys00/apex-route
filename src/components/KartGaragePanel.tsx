import { useState } from 'react';
import { ArrowLeft, ArrowRight, Palette, Sparkles, Wrench } from 'lucide-react';
import { kartAudio } from '../game/audio3d';
import {
  KART_BODIES,
  KART_COLORS,
  KART_GLIDERS,
  KART_TIRES,
  computeStatBars,
  normalizeKartConfig,
} from '../game/kartConfig';
import type { KartBodyId, KartConfig, KartGliderId, KartStatBars, KartTireId } from '../game/types';
import { KartPreview3D } from './KartPreview3D';

interface KartGaragePanelProps {
  kart: KartConfig;
  onChange: (next: KartConfig) => void;
  onBack?: () => void;
  onConfirm?: () => void;
  confirmLabel?: string;
  compact?: boolean;
}

const STAT_ROWS: Array<{ key: keyof KartStatBars; label: string }> = [
  { key: 'speed', label: 'スピード' },
  { key: 'accel', label: 'かそく' },
  { key: 'weight', label: 'おもさ' },
  { key: 'handling', label: 'まがりやすさ' },
  { key: 'grip', label: 'すべりにくさ' },
];

function PartBadgeSvg({
  kind,
  id,
  accent,
}: {
  kind: 'body' | 'tire' | 'glider';
  id: string;
  accent: string;
}) {
  if (kind === 'body') {
    return (
      <svg width="34" height="24" viewBox="0 0 40 28" className="shrink-0">
        {id === 'formula' ? (
          <path d="M3 19 L14 14 L32 15 L38 19 L34 22 L6 22 Z" fill={accent} stroke="#fff" strokeWidth="1.5" />
        ) : id === 'buggy' ? (
          <path d="M5 20 L10 10 L26 9 L35 17 L35 22 L5 22 Z" fill={accent} stroke="#fff" strokeWidth="1.5" />
        ) : id === 'pipe' ? (
          <path d="M5 18 H34 M10 18 L15 11 H27 L31 18" fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round" />
        ) : (
          <path d="M4 19 L10 13 L30 13 L36 19 L33 22 L7 22 Z" fill={accent} stroke="#fff" strokeWidth="1.5" />
        )}
      </svg>
    );
  }
  if (kind === 'tire') {
    const r = id === 'wild' ? 11 : id === 'roller' ? 6.5 : 9;
    return (
      <svg width="28" height="28" viewBox="0 0 28 28" className="shrink-0">
        <circle cx="14" cy="14" r={r} fill="#0f172a" stroke="#cbd5e1" strokeWidth="3" />
        <circle cx="14" cy="14" r={r * 0.45} fill={accent} />
      </svg>
    );
  }
  return (
    <svg width="34" height="24" viewBox="0 0 40 28" className="shrink-0">
      {id === 'parafoil' ? (
        <path d="M4 16 Q20 3 36 16" fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" />
      ) : id === 'stealth' ? (
        <polygon points="2,18 20,7 38,18 20,14" fill={accent} stroke="#38bdf8" strokeWidth="1.2" />
      ) : (
        <polygon points="4,17 20,6 36,17" fill={accent} stroke="#fff" strokeWidth="1.4" />
      )}
    </svg>
  );
}

export function KartGaragePanel({
  kart: rawKart,
  onChange,
  onBack,
  onConfirm,
  confirmLabel = '確定して進む',
  compact = false,
}: KartGaragePanelProps) {
  const kart = normalizeKartConfig(rawKart);
  const [hoveredPart, setHoveredPart] = useState<Partial<KartConfig> | null>(null);

  const currentBars = computeStatBars(kart);
  const previewBars = hoveredPart ? computeStatBars({ ...kart, ...hoveredPart }) : currentBars;

  const selectBody = (bodyId: KartBodyId) => {
    kartAudio.playPartSnap();
    onChange({ ...kart, bodyId });
  };

  const selectTire = (tireId: KartTireId) => {
    kartAudio.playPartSnap();
    onChange({ ...kart, tireId });
  };

  const selectGlider = (gliderId: KartGliderId) => {
    kartAudio.playPartSnap();
    onChange({ ...kart, gliderId });
  };

  const currentBody = KART_BODIES.find((b) => b.id === kart.bodyId) ?? KART_BODIES[0];
  const currentTire = KART_TIRES.find((t) => t.id === kart.tireId) ?? KART_TIRES[0];
  const currentGlider = KART_GLIDERS.find((g) => g.id === kart.gliderId) ?? KART_GLIDERS[0];

  const innerContent = (
    <div className={`grid grid-cols-1 ${compact ? 'lg:grid-cols-12 gap-4' : 'lg:grid-cols-12 gap-6'} items-stretch`}>
      {/* Left Pane: Dark 3D Studio Turntable + 5-Axis Diff Stat Bars */}
      <div className="lg:col-span-5 flex flex-col gap-3">
        <div
          className={`relative ${compact ? 'h-48 sm:h-52' : 'h-60 sm:h-72'} rounded-2xl border border-cyan-400/25 bg-[radial-gradient(circle_at_50%_20%,rgba(34,211,238,0.16),rgba(5,8,17,0.98)_72%)] overflow-hidden shadow-[inset_0_0_40px_rgba(0,0,0,0.85)]`}
        >
          <KartPreview3D kart={kart} />
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 pointer-events-none">
            <span className="px-2 py-0.5 rounded bg-black/75 border border-cyan-400/35 text-[10px] font-black text-cyan-300">
              {currentBody.name}
            </span>
            <span className="px-2 py-0.5 rounded bg-black/75 border border-amber-400/35 text-[10px] font-black text-amber-300">
              {currentTire.name}
            </span>
            <span className="px-2 py-0.5 rounded bg-black/75 border border-white/20 text-[10px] font-black text-slate-200">
              {currentGlider.name}
            </span>
          </div>
          <div className="absolute bottom-2.5 right-3 px-2.5 py-0.5 rounded bg-black/75 border border-white/10 text-[10px] font-bold text-slate-300 pointer-events-none">
            ドラッグで360°回転
          </div>
        </div>

        {/* 5-Axis Segmented Stat Bars with Animated Hover Diffs */}
        <div className="rounded-2xl border border-white/12 bg-[#070b14]/92 p-4 space-y-2.5 shadow-xl">
          <div className="flex items-center justify-between text-[11px] font-black text-slate-400 mb-1">
            <span>マシン性能パラメータ</span>
            {hoveredPart && (
              <span className="text-cyan-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                プレビュー比較中
              </span>
            )}
          </div>
          {STAT_ROWS.map((row) => {
            const cur = currentBars[row.key];
            const prev = previewBars[row.key];
            const diff = prev - cur;
            const baseWidth = diff < 0 ? prev : cur;
            const deltaWidth = Math.abs(diff);

            return (
              <div key={row.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-200">{row.label}</span>
                  <div className="flex items-center gap-1.5 font-mono-num">
                    {diff !== 0 && (
                      <span
                        className={`text-[11px] font-black ${
                          diff > 0 ? 'text-cyan-300' : 'text-rose-400 animate-diff-blink'
                        }`}
                      >
                        {diff > 0 ? `+${diff}` : diff}
                      </span>
                    )}
                    <span className="text-white font-black">{prev}</span>
                  </div>
                </div>

                {/* Segmented Bar Track */}
                <div className="relative h-2.5 rounded-full bg-slate-900 border border-white/10 overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-300 transition-all duration-200"
                    style={{ width: `${baseWidth}%` }}
                  />
                  {diff > 0 && (
                    <div
                      className="absolute inset-y-0 bg-cyan-400 shadow-[0_0_8px_#22d3ee] transition-all duration-200"
                      style={{ left: `${baseWidth}%`, width: `${deltaWidth}%` }}
                    />
                  )}
                  {diff < 0 && (
                    <div
                      className="absolute inset-y-0 bg-rose-500 animate-diff-blink transition-all duration-200"
                      style={{ left: `${baseWidth}%`, width: `${deltaWidth}%` }}
                    />
                  )}
                  {/* 10-segment crisp tick overlay */}
                  <div className="absolute inset-0 grid grid-cols-10 pointer-events-none">
                    {Array.from({ length: 10 }).map((_, idx) => (
                      <div key={idx} className="border-r border-black/45 last:border-r-0" />
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Pane: 3 Horizontally Scrollable Angled Card Rows + Color Swatches */}
      <div className="lg:col-span-7 flex flex-col justify-between gap-4 min-w-0">
        {/* Row 1: Frame / Chassis (5 types) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-black tracking-wide text-amber-300">
              1. フレーム（ボディ骨格）
            </span>
            <span className="text-[11px] font-bold text-slate-400">横スクロールで選択</span>
          </div>
          <div className="garage-scroll flex gap-2.5 overflow-x-auto pb-2 px-1">
            {KART_BODIES.map((b) => {
              const selected = kart.bodyId === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => selectBody(b.id)}
                  onMouseEnter={() => setHoveredPart({ bodyId: b.id })}
                  onMouseLeave={() => setHoveredPart(null)}
                  className={`mk-card-angled shrink-0 w-44 p-3 border-2 text-left transition-all duration-150 cursor-pointer ${
                    selected
                      ? 'bg-gradient-to-br from-cyan-500/25 via-[#0f1c30] to-amber-500/25 border-amber-400 shadow-[0_0_18px_rgba(34,211,238,0.35)] scale-[1.03] -translate-y-0.5 text-white'
                      : 'bg-[#080d18] border-white/12 text-slate-300 hover:border-cyan-400/60 hover:bg-[#0e1628]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <PartBadgeSvg kind="body" id={b.id} accent={selected ? '#fbbf24' : '#38bdf8'} />
                    <span className="text-[9px] font-black tracking-wider px-1.5 py-0.5 rounded bg-black/50 text-cyan-300">
                      {b.tag}
                    </span>
                  </div>
                  <div className="text-xs font-black text-white truncate">{b.name}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-2 leading-tight">
                    {b.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 2: Tires (5 types) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-black tracking-wide text-cyan-300">
              2. タイヤ（ホイール＆トレッド）
            </span>
          </div>
          <div className="garage-scroll flex gap-2.5 overflow-x-auto pb-2 px-1">
            {KART_TIRES.map((t) => {
              const selected = kart.tireId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTire(t.id)}
                  onMouseEnter={() => setHoveredPart({ tireId: t.id })}
                  onMouseLeave={() => setHoveredPart(null)}
                  className={`mk-card-angled shrink-0 w-44 p-3 border-2 text-left transition-all duration-150 cursor-pointer ${
                    selected
                      ? 'bg-gradient-to-br from-cyan-500/25 via-[#0f1c30] to-amber-500/25 border-amber-400 shadow-[0_0_18px_rgba(34,211,238,0.35)] scale-[1.03] -translate-y-0.5 text-white'
                      : 'bg-[#080d18] border-white/12 text-slate-300 hover:border-cyan-400/60 hover:bg-[#0e1628]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <PartBadgeSvg kind="tire" id={t.id} accent={selected ? '#fbbf24' : '#38bdf8'} />
                    <span className="text-[9px] font-black tracking-wider px-1.5 py-0.5 rounded bg-black/50 text-amber-300">
                      {t.tag}
                    </span>
                  </div>
                  <div className="text-xs font-black text-white truncate">{t.name}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-2 leading-tight">
                    {t.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 3: Gliders / Aero Wings (4 types) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-black tracking-wide text-emerald-300">
              3. グライダー（エアロパーツ）
            </span>
          </div>
          <div className="garage-scroll flex gap-2.5 overflow-x-auto pb-2 px-1">
            {KART_GLIDERS.map((g) => {
              const selected = kart.gliderId === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => selectGlider(g.id)}
                  onMouseEnter={() => setHoveredPart({ gliderId: g.id })}
                  onMouseLeave={() => setHoveredPart(null)}
                  className={`mk-card-angled shrink-0 w-44 p-3 border-2 text-left transition-all duration-150 cursor-pointer ${
                    selected
                      ? 'bg-gradient-to-br from-cyan-500/25 via-[#0f1c30] to-amber-500/25 border-amber-400 shadow-[0_0_18px_rgba(34,211,238,0.35)] scale-[1.03] -translate-y-0.5 text-white'
                      : 'bg-[#080d18] border-white/12 text-slate-300 hover:border-cyan-400/60 hover:bg-[#0e1628]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <PartBadgeSvg kind="glider" id={g.id} accent={selected ? '#fbbf24' : '#38bdf8'} />
                    <span className="text-[9px] font-black tracking-wider px-1.5 py-0.5 rounded bg-black/50 text-emerald-300">
                      {g.tag}
                    </span>
                  </div>
                  <div className="text-xs font-black text-white truncate">{g.name}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-2 leading-tight">
                    {g.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Color Swatches */}
        <div>
          <div className="text-xs font-black text-slate-300 mb-1.5 flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-amber-400" />
            <span>マシンカラーリング</span>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
            {KART_COLORS.map((c) => {
              const selected = kart.color === c.color;
              return (
                <button
                  key={c.id}
                  type="button"
                  title={c.label}
                  aria-label={c.label}
                  onClick={() => {
                    kartAudio.playPartSnap();
                    onChange({ ...kart, color: c.color, accentColor: c.accentColor });
                  }}
                  className={`h-9 rounded-xl border-2 flex items-center justify-center transition cursor-pointer ${
                    selected
                      ? 'border-white scale-105 shadow-[0_0_12px_rgba(255,255,255,0.45)]'
                      : 'border-white/20 hover:border-white/60'
                  }`}
                  style={{ backgroundColor: c.color }}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/30"
                    style={{ backgroundColor: c.accentColor }}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  if (compact) {
    return <div>{innerContent}</div>;
  }

  return (
    <div className="w-full h-full flex items-center justify-center bg-motorsport-stage text-slate-100 p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-6xl rounded-2xl border border-cyan-400/20 bg-[#080d18]/96 p-5 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.8)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5 mb-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
              <span>ステップ 03</span>
              <span aria-hidden="true">·</span>
              <span className="text-cyan-300">STUDIO 3D GARAGE</span>
            </div>
            <h2 className="font-racing text-2xl sm:text-3xl font-black text-white flex items-center gap-2.5 mt-0.5">
              <Wrench className="w-6 h-6 text-amber-400" />
              <span>マシンカスタマイズガレージ</span>
            </h2>
          </div>
          <div className="text-xs text-slate-400">
            フレーム・タイヤ・グライダーにカーソルを合わせると性能差を比較できます
          </div>
        </div>

        {innerContent}

        <div className="mt-5 flex items-center justify-between pt-4 border-t border-white/10">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-white/12 bg-[#050811] hover:bg-white/10 text-xs font-bold text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>戻る</span>
            </button>
          ) : (
            <div />
          )}

          {onConfirm && (
            <button
              type="button"
              onClick={onConfirm}
              className="flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 hover:brightness-110 text-slate-950 font-black text-sm shadow-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{confirmLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
