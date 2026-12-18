import { Flag, Home, RotateCcw, Trophy } from 'lucide-react';
import type { PlayMode, RacerState } from '../game/types';

interface ResultModal3DProps {
  racers: RacerState[];
  playMode: PlayMode;
  onRematch: () => void;
  onReturnLobby?: () => void;
  onReturnTitle: () => void;
}

function formatFinish(ms: number | null, progress: number): string {
  if (ms === null) return `${Math.round(progress * 100)}%`;
  const mins = Math.floor(ms / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(
    hundredths
  ).padStart(2, '0')}`;
}

export function ResultModal3D({
  racers,
  playMode,
  onRematch,
  onReturnLobby,
  onReturnTitle,
}: ResultModal3DProps) {
  const sorted = [...racers].sort((a, b) => a.rank - b.rank);
  const local = racers.find((r) => r.isLocal);
  const localRank = local?.rank ?? 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#0a101d]/95 p-6 sm:p-8 shadow-[0_24px_64px_rgba(0,0,0,0.8)]">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center">
              <Trophy className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <div className="text-xs font-bold text-amber-400">RACE RESULT</div>
              <h2 className="font-racing text-2xl sm:text-3xl font-black text-white">
                {localRank === 1 ? '1位 優勝！' : `${localRank}位 フィニッシュ！`}
              </h2>
            </div>
          </div>
          <Flag className="w-7 h-7 text-slate-400" />
        </div>

        {/* Standings Table */}
        <div className="mt-5 space-y-2 max-h-72 overflow-y-auto pr-1">
          {sorted.map((r) => (
            <div
              key={r.id}
              className={`flex items-center justify-between rounded-xl border px-4 py-2.5 ${
                r.isLocal
                  ? 'border-amber-400/60 bg-amber-500/15'
                  : 'border-white/10 bg-[#050811]'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="font-mono-num text-lg font-black w-6 text-amber-300">
                  {r.rank}
                </span>
                <span
                  className="w-3.5 h-3.5 rounded-full border border-white/40"
                  style={{ backgroundColor: r.kart.color }}
                />
                <span className="font-black text-sm text-white">{r.name}</span>
                <span className="text-[11px] font-bold text-slate-400">
                  {r.isLocal ? 'あなた' : r.isCpu ? 'CPU' : 'オンライン'}
                </span>
              </div>
              <span className="font-mono-num text-xs font-bold text-slate-200">
                {formatFinish(r.finishTimeMs, r.totalProgress)}
              </span>
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
          <button
            type="button"
            onClick={onReturnTitle}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-white/12 bg-[#050811] hover:bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>タイトルへ</span>
          </button>

          <div className="flex items-center gap-2.5">
            {onReturnLobby && playMode !== 'solo' && (
              <button
                type="button"
                onClick={onReturnLobby}
                className="px-4 py-2.5 rounded-xl border border-sky-400/45 bg-sky-500/20 hover:bg-sky-500/30 text-white text-xs font-black cursor-pointer"
              >
                ロビーに戻る
              </button>
            )}
            {playMode !== 'guest' && (
              <button
                type="button"
                onClick={onRematch}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 hover:brightness-110 text-slate-950 font-black text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>もう一回レース</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
