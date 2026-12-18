import { useState } from 'react';
import { ArrowLeft, Check, Copy, Flag, Play, Users, Wrench } from 'lucide-react';
import { KART_BODIES, KART_TIRES } from '../game/kartConfig';
import type {
  KartConfig,
  LobbyParticipant,
  PeerNetStatus,
  PlayMode,
  RaceSettings,
  TrackData3D,
} from '../game/types';
import { KartGaragePanel } from './KartGaragePanel';

interface LobbyScreenProps {
  playMode: PlayMode;
  roomCode: string;
  netStatus: PeerNetStatus;
  netError?: string | null;
  participants: LobbyParticipant[];
  myPeerId: string;
  myKart: KartConfig;
  myReady: boolean;
  settings: RaceSettings;
  track: TrackData3D | null;
  onChangeKart: (next: KartConfig) => void;
  onToggleReady: () => void;
  onStartRace: () => void;
  onEditGarage?: () => void;
  onLeave: () => void;
}

export function LobbyScreen({
  playMode,
  roomCode,
  netStatus,
  netError,
  participants,
  myPeerId,
  myKart,
  myReady,
  settings,
  track,
  onChangeKart,
  onToggleReady,
  onStartRace,
  onEditGarage,
  onLeave,
}: LobbyScreenProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback ignored cleanly
    }
  };

  const isHost = playMode === 'host';
  const isGuest = playMode === 'guest';
  const statusLabel =
    netStatus === 'connected'
      ? 'オンライン接続中'
      : netStatus === 'waiting'
        ? '対戦相手の参加を待機中'
        : netStatus === 'creating'
          ? 'ルームを作成中...'
          : netStatus === 'connecting'
            ? 'ホストに接続中...'
            : netStatus === 'error'
              ? netError || '接続エラー'
              : netStatus === 'disconnected'
                ? '切断されました'
                : '待機中';

  const canGuestLaunch = isHost && participants.length >= 1;

  return (
    <div className="w-full h-full flex items-center justify-center bg-motorsport-stage text-slate-100 p-4 sm:p-8 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-2xl border border-white/12 bg-[#0a101d]/95 p-5 sm:p-8 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onLeave}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/12 bg-[#050811] hover:bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>退出</span>
            </button>
            <div>
              <h2 className="font-racing text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-amber-400" />
                <span>{isHost ? '対戦ロビー（ホスト）' : '対戦ロビー（ゲスト）'}</span>
              </h2>
              <p
                className={`text-xs font-bold mt-0.5 ${
                  netStatus === 'error' ? 'text-rose-400' : 'text-sky-300'
                }`}
              >
                {statusLabel}
              </p>
            </div>
          </div>

          {/* 6-char Room Code Box */}
          {roomCode && (
            <div className="flex items-center gap-3 rounded-xl border border-amber-400/45 bg-[#050811] px-4 py-2.5">
              <div>
                <div className="text-[10px] font-bold text-amber-400">ルームコード</div>
                <div className="font-mono-num text-2xl font-black tracking-[0.22em] text-white">
                  {roomCode}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/12 bg-[#0c1320] hover:bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'コピー済' : 'コピー'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Main Content Grid */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Participants & Rules Column */}
          <div className={`${isGuest ? 'lg:col-span-5' : 'lg:col-span-12'} space-y-4`}>
            <div className="rounded-xl border border-white/10 bg-[#050811] p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-black text-slate-200">
                  参加レーサー ({participants.length}人 · CPU {settings.cpuCount}体)
                </h3>
                {track && (
                  <span className="text-xs font-bold text-slate-400 font-mono-num">
                    {track.mode === 'circuit' ? `周回 ${settings.totalLaps}周` : '区間レース'} ·{' '}
                    {Math.round(track.totalLengthM)}m
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {participants.map((p) => {
                  const bodyName = KART_BODIES.find((b) => b.id === p.kart.bodyId)?.name ?? p.kart.bodyId;
                  const tireName = KART_TIRES.find((t) => t.id === p.kart.tireId)?.name ?? p.kart.tireId;
                  const isMe = p.peerId === myPeerId;
                  return (
                    <div
                      key={p.peerId}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                        isMe
                          ? 'border-amber-400/55 bg-amber-500/12'
                          : 'border-white/10 bg-[#0c1320]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-4 h-4 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: p.kart.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-black text-white truncate">
                            {p.name} {p.isHost ? ' (ホスト)' : ''} {isMe && !p.isHost ? ' (あなた)' : ''}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {bodyName} · {tireName}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-black shrink-0 ${
                          p.isHost || p.ready ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {p.isHost ? 'HOST' : p.ready ? '準備OK' : '準備中'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Clean unboxed Race Rule metadata */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300 px-1">
              <div className="flex items-center gap-2">
                <span>
                  CPU {settings.cpuCount}体 (
                  {settings.cpuDifficulty === 'master'
                    ? 'マスター'
                    : settings.cpuDifficulty === 'hard'
                      ? 'つよい'
                      : 'ふつう'}
                  )
                </span>
                <span aria-hidden="true">·</span>
                <span>アイテム {settings.itemsEnabled ? 'ON' : 'OFF'}</span>
              </div>
              {isHost && onEditGarage && (
                <button
                  type="button"
                  onClick={onEditGarage}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-[#050811] hover:bg-white/10 text-amber-300 font-bold cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>マシンを変更</span>
                </button>
              )}
            </div>
          </div>

          {/* Guest Inline 3D Kart Garage */}
          {isGuest && (
            <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#050811]/80 p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-black text-white">待機中にマシンをカスタマイズ</h3>
                <button
                  type="button"
                  onClick={onToggleReady}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                    myReady
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                  }`}
                >
                  {myReady ? '準備完了！（クリックで解除）' : '準備完了にする'}
                </button>
              </div>
              <KartGaragePanel kart={myKart} onChange={onChangeKart} compact />
            </div>
          )}
        </div>

        {/* Footer Launch Action */}
        <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
          {isHost ? (
            <>
              <p className="text-xs text-slate-400">
                フレンドにルームコード{' '}
                <span className="font-mono-num text-amber-400 font-bold">{roomCode}</span>{' '}
                を共有するか、このままCPUとすぐスタートできます。
              </p>
              <button
                type="button"
                disabled={!canGuestLaunch}
                onClick={onStartRace}
                className={`flex items-center gap-2.5 px-8 py-4 rounded-2xl font-black text-lg transition shrink-0 whitespace-nowrap ${
                  canGuestLaunch
                    ? 'bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 hover:brightness-110 text-slate-950 shadow-xl shadow-orange-500/20 cursor-pointer'
                    : 'bg-slate-700 text-slate-400 border border-white/10 shadow-none cursor-not-allowed'
                }`}
              >
                <Flag className="w-6 h-6" />
                <span>準備OK？ レース開始！</span>
                <Play className="w-5 h-5 fill-current" />
              </button>
            </>
          ) : (
            <div className="w-full text-center text-sm font-bold text-slate-300 py-2">
              ホストが「レース開始！」を押すと同時に3Dレースがスタートします…
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
