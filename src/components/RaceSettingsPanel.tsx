import { ArrowLeft, ArrowRight, Bot, Flame, Gift, Moon, Repeat, Sun, Sunset } from 'lucide-react';
import type { CpuDifficulty, RaceMode, RaceSettings, TimeOfDay } from '../game/types';

interface RaceSettingsPanelProps {
  settings: RaceSettings;
  trackMode: RaceMode;
  trackLengthM: number;
  onChange: (next: RaceSettings) => void;
  onBack: () => void;
  onNext: () => void;
}

const DIFFICULTIES: Array<{ id: CpuDifficulty; label: string; desc: string }> = [
  { id: 'normal', label: 'ふつう', desc: '初めてでも戦いやすいペース' },
  { id: 'hard', label: 'つよい', desc: 'ドリフトも使う本格バトル' },
  { id: 'master', label: 'マスター', desc: '最速ラインを攻める手強いCPU' },
];

const TIMES_OF_DAY: Array<{
  id: TimeOfDay;
  label: string;
  desc: string;
  accent: string;
  Icon: typeof Sun;
}> = [
  {
    id: 'day',
    label: '晴天のデイタイム',
    desc: '澄み切った青空とクッキリとした街並み',
    accent: 'text-sky-300',
    Icon: Sun,
  },
  {
    id: 'sunset',
    label: '夕暮れのサンセット',
    desc: '茜色の空とドラマチックな夕陽ライティング',
    accent: 'text-orange-300',
    Icon: Sunset,
  },
  {
    id: 'night',
    label: 'ネオン輝くナイトモード',
    desc: '星空とビルの窓明かり・ネオンガードレール',
    accent: 'text-cyan-300',
    Icon: Moon,
  },
];

export function RaceSettingsPanel({
  settings,
  trackMode,
  trackLengthM,
  onChange,
  onBack,
  onNext,
}: RaceSettingsPanelProps) {
  return (
    <div className="w-full h-full flex items-center justify-center bg-motorsport-stage text-slate-100 p-4 sm:p-8 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl border border-white/12 bg-[#0a101d]/95 p-6 sm:p-8 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
              <span>ステップ 02</span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-300">レースルール設定</span>
            </div>
            <h2 className="font-racing text-2xl sm:text-3xl font-black text-white mt-0.5">
              レースルール設定
            </h2>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{trackMode === 'circuit' ? '周回レース' : '区間レース'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-amber-300 font-bold">
              全長 {Math.round(trackLengthM)}m
            </span>
          </div>
        </div>

        <div className="mt-6 space-y-5">
          {/* Time of Day (Day / Sunset / Night) */}
          <div>
            <label className="text-sm font-bold text-slate-200 flex items-center gap-2 mb-2">
              <Sun className="w-4 h-4 text-amber-400" />
              <span>コース時間帯・ライティング</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {TIMES_OF_DAY.map(({ id, label, desc, accent, Icon }) => {
                const selected = (settings.timeOfDay ?? 'day') === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChange({ ...settings, timeOfDay: id })}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      selected
                        ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-[0_0_14px_rgba(34,211,238,0.2)]'
                        : 'bg-[#050811] border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-black text-xs sm:text-sm">
                      <Icon className={`w-4 h-4 ${accent}`} />
                      <span>{label}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 leading-snug">{desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CPU Count (0..7) */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-bold text-slate-200 flex items-center gap-2">
                <Bot className="w-4 h-4 text-sky-400" />
                <span>CPU対戦人数</span>
              </label>
              <span className="font-mono-num text-lg font-black text-amber-400">
                {settings.cpuCount === 0 ? 'CPUなし（0体）' : `${settings.cpuCount} 体`}
              </span>
            </div>
            <div className="grid grid-cols-8 gap-1.5">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onChange({ ...settings, cpuCount: n })}
                  className={`py-2.5 rounded-lg font-mono-num text-sm font-black border transition cursor-pointer ${
                    settings.cpuCount === n
                      ? 'bg-gradient-to-r from-amber-400 to-orange-500 border-amber-300 text-slate-950'
                      : 'bg-[#050811] border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* CPU Difficulty */}
          {settings.cpuCount > 0 && (
            <div>
              <label className="text-sm font-bold text-slate-200 flex items-center gap-2 mb-2">
                <Flame className="w-4 h-4 text-orange-400" />
                <span>CPUの強さ</span>
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onChange({ ...settings, cpuDifficulty: d.id })}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      settings.cpuDifficulty === d.id
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-[#050811] border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="font-black text-sm">{d.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{d.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Lap Count (Circuit only) */}
          {trackMode === 'circuit' && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-bold text-slate-200 flex items-center gap-2">
                  <Repeat className="w-4 h-4 text-emerald-400" />
                  <span>周回数</span>
                </label>
                <span className="font-mono-num text-base font-black text-emerald-400">
                  {settings.totalLaps} 周
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((lap) => (
                  <button
                    key={lap}
                    type="button"
                    onClick={() => onChange({ ...settings, totalLaps: lap })}
                    className={`py-2.5 rounded-lg font-mono-num text-sm font-black border transition cursor-pointer ${
                      settings.totalLaps === lap
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                        : 'bg-[#050811] border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {lap}周
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Items Toggle */}
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#050811] p-4">
            <div className="flex items-center gap-3">
              <Gift className="w-5 h-5 text-pink-400" />
              <div>
                <div className="text-sm font-black text-white">アイテムボックス</div>
                <div className="text-xs text-slate-400">
                  ダッシュキノコ・ミドリこうら・バナナ・サンダー・スーパースターの出現
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onChange({ ...settings, itemsEnabled: !settings.itemsEnabled })}
              className={`px-4 py-2 rounded-lg font-black text-xs transition cursor-pointer whitespace-nowrap ${
                settings.itemsEnabled
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {settings.itemsEnabled ? 'ON（あり）' : 'OFF（なし）'}
            </button>
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="mt-7 flex items-center justify-between pt-4 border-t border-white/10">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-white/12 bg-[#050811] hover:bg-white/10 text-xs font-bold text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>コースに戻る</span>
          </button>

          <button
            type="button"
            onClick={onNext}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 hover:brightness-110 text-slate-950 font-black text-sm shadow-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>次へ：マシンカスタマイズ</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
