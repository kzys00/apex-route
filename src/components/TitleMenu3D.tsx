import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Play, UserPlus, Users } from 'lucide-react';
import { isValidRoomCode, sanitizeRoomCode } from '../game/roomCode';

interface TitleMenu3DProps {
  playerName: string;
  onChangeName: (name: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onPlaySolo: () => void;
  joinError?: string | null;
}

/**
 * Render an atmospheric, procedural Tokyo-night motorsport backdrop onto a full-bleed canvas
 * with zero external fetch() dependencies.
 */
function drawNightCircuitBackdrop(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || window.innerWidth || 1440;
  const h = canvas.clientHeight || window.innerHeight || 900;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const horizonY = h * 0.56;

  // Midnight sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, '#04070e');
  sky.addColorStop(0.55, '#0b1426');
  sky.addColorStop(1, '#1a233a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY);

  // Warm amber + electric cyan city horizon glow
  const glowAmber = ctx.createRadialGradient(w * 0.36, horizonY, 10, w * 0.36, horizonY, w * 0.45);
  glowAmber.addColorStop(0, 'rgba(249, 115, 22, 0.24)');
  glowAmber.addColorStop(0.55, 'rgba(239, 68, 68, 0.08)');
  glowAmber.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glowAmber;
  ctx.fillRect(0, 0, w, h);

  const glowCyan = ctx.createRadialGradient(w * 0.72, horizonY * 0.9, 10, w * 0.72, horizonY * 0.9, w * 0.4);
  glowCyan.addColorStop(0, 'rgba(56, 189, 248, 0.20)');
  glowCyan.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glowCyan;
  ctx.fillRect(0, 0, w, h);

  // Procedural Tokyo Night Skyline silhouettes + lit window grids
  const buildings = [
    { x: 0.02, bw: 0.065, bh: 0.25 },
    { x: 0.09, bw: 0.075, bh: 0.34 },
    { x: 0.17, bw: 0.055, bh: 0.21 },
    { x: 0.23, bw: 0.08, bh: 0.39 },
    { x: 0.32, bw: 0.06, bh: 0.28 },
    { x: 0.58, bw: 0.07, bh: 0.31 },
    { x: 0.66, bw: 0.085, bh: 0.42 },
    { x: 0.75, bw: 0.06, bh: 0.26 },
    { x: 0.82, bw: 0.075, bh: 0.36 },
    { x: 0.9, bw: 0.08, bh: 0.29 },
  ];

  buildings.forEach((b, bi) => {
    const bx = b.x * w;
    const bw = b.bw * w;
    const bh = b.bh * h;
    const by = horizonY - bh;

    ctx.fillStyle = bi % 2 === 0 ? '#070c17' : '#0a1120';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, bh);

    // Subtle illuminated office windows
    const cols = Math.max(2, Math.floor(bw / 14));
    const rows = Math.max(4, Math.floor(bh / 16));
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 1; c < cols; c++) {
        const hash = Math.sin((bi + 1) * 31.7 + r * 17.3 + c * 43.1);
        if (hash < 0.25) continue;
        ctx.fillStyle =
          hash > 0.72
            ? 'rgba(253, 224, 71, 0.36)'
            : hash > 0.48
              ? 'rgba(56, 189, 248, 0.26)'
              : 'rgba(226, 232, 240, 0.14)';
        ctx.fillRect(bx + c * (bw / (cols + 0.5)), by + r * 14, 5, 6);
      }
    }
  });

  // Ground asphalt plane
  const ground = ctx.createLinearGradient(0, horizonY, 0, h);
  ground.addColorStop(0, '#0a101d');
  ground.addColorStop(1, '#04070d');
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // Sweeping perspective street corridor converging toward center-left hero vanish point
  const vx = w * 0.42;
  const vy = horizonY;

  ctx.fillStyle = '#0e1626';
  ctx.beginPath();
  ctx.moveTo(vx - 38, vy);
  ctx.lineTo(vx + 38, vy);
  ctx.lineTo(w * 0.96, h);
  ctx.lineTo(-w * 0.08, h);
  ctx.closePath();
  ctx.fill();

  // Perspective grid / asphalt shimmer lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 8; i++) {
    const t = Math.pow(i / 8, 1.8);
    const y = vy + t * (h - vy);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Sweeping Neon Racing Light Trails along Left & Right Curbs
  const drawTrail = (
    xTop: number,
    xBot: number,
    color: string,
    widthTop: number,
    widthBot: number
  ) => {
    const grad = ctx.createLinearGradient(xTop, vy, xBot, h);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.3, color);
    grad.addColorStop(1, color);
    ctx.strokeStyle = grad;
    ctx.lineWidth = (widthTop + widthBot) * 0.5;
    ctx.beginPath();
    ctx.moveTo(xTop, vy);
    ctx.quadraticCurveTo((xTop + xBot) * 0.5, vy + (h - vy) * 0.45, xBot, h);
    ctx.stroke();
  };

  drawTrail(vx - 38, -w * 0.04, 'rgba(239, 68, 68, 0.85)', 2, 6);
  drawTrail(vx - 26, w * 0.05, 'rgba(245, 158, 11, 0.55)', 1, 3);
  drawTrail(vx + 38, w * 0.92, 'rgba(56, 189, 248, 0.85)', 2, 6);
  drawTrail(vx + 24, w * 0.80, 'rgba(14, 165, 233, 0.45)', 1, 3);

  // Glowing center racing dashes
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 22]);
  ctx.beginPath();
  ctx.moveTo(vx, vy + 4);
  ctx.lineTo(w * 0.44, h);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function TitleMenu3D({
  playerName,
  onChangeName,
  onCreateRoom,
  onJoinRoom,
  onPlaySolo,
  joinError,
}: TitleMenu3DProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showJoinInput, setShowJoinInput] = useState(false);
  const [roomCodeInput, setRoomCodeInput] = useState('');

  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    drawNightCircuitBackdrop(canvas);
    const onResize = () => drawNightCircuitBackdrop(canvas);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const sanitized = sanitizeRoomCode(roomCodeInput);

  return (
    <div className="relative w-full h-full flex flex-col justify-between overflow-y-auto overflow-x-hidden bg-[#070b12] text-slate-100 select-none">
      {/* Full-bleed Procedural Night Circuit Backdrop */}
      <canvas
        ref={bgCanvasRef}
        className="fixed inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      />
      {/* Subtle Scrim for Text Contrast */}
      <div
        className="fixed inset-0 bg-gradient-to-r from-[#050811]/78 via-[#070b12]/42 to-[#050811]/82 pointer-events-none"
        aria-hidden="true"
      />

      {/* Top Navigation Bar */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-4 sm:px-10 py-4 sm:py-5 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-racing text-base sm:text-xl font-black tracking-tight text-white whitespace-nowrap shrink-0">
            APEX ROUTE <span className="text-amber-400">3D</span>
          </span>
          <span className="hidden sm:inline-block text-xs font-bold text-slate-400 whitespace-nowrap">
            OpenStreetMap · OSRM · PeerJS
          </span>
        </div>
      </header>

      {/* Main Split Motorsport Showcase Stage */}
      <main className="relative z-10 flex-1 flex items-center w-full max-w-6xl mx-auto px-6 sm:px-10 py-6">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Hero Column: Kinetic Motorsport Branding */}
          <div className="lg:col-span-7 flex flex-col justify-center">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-400 mb-3">
              <span>実寸3D市街地サーキット</span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-300">オンライン対戦 ＆ CPUバトル</span>
            </div>

            <h1 className="font-racing text-5xl sm:text-6xl xl:text-7xl font-black leading-[0.95] text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)]">
              APEX ROUTE{' '}
              <span className="bg-gradient-to-r from-amber-300 via-orange-400 to-rose-500 bg-clip-text text-transparent pr-2">
                3D
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-sm sm:text-base text-slate-300 leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
              地図から自在にコースを描き、実寸スケールのビル群を駆け抜ける本格3Dカートレース。
              ドリフト・ミニターボ・アイテムバトルで勝利を掴め。
            </p>
          </div>

          {/* Right Command Deck: Racer Name + 3 Primary Modes */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/12 bg-[#0a101d]/92 p-6 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
              <h2 className="font-racing text-xl font-black text-white">レースエントリー</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                レーサー名を設定して、プレイモードを選択してください
              </p>

              {/* Player Name */}
              <div className="mt-5">
                <label
                  htmlFor="player-name-input"
                  className="block text-xs font-bold text-slate-300 mb-1.5"
                >
                  プレイヤー名
                </label>
                <input
                  id="player-name-input"
                  type="text"
                  maxLength={14}
                  value={playerName}
                  onChange={(e) => onChangeName(e.target.value)}
                  placeholder="レーサー名を入力"
                  className="w-full rounded-xl border border-white/15 bg-[#050811] px-4 py-3 text-base font-bold text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none transition"
                />
              </div>

              {/* 3 Main Actions */}
              <div className="mt-5 grid grid-cols-1 gap-3">
                <button
                  type="button"
                  onClick={onCreateRoom}
                  className="group flex items-center justify-between px-5 py-4 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 hover:brightness-110 text-slate-950 font-black shadow-lg shadow-orange-500/20 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 text-left">
                    <Users className="w-6 h-6 shrink-0" />
                    <div>
                      <div className="text-lg leading-tight whitespace-nowrap">ルームを作る</div>
                      <div className="text-[11px] font-bold text-slate-900/80">
                        コースを作ってフレンドを招待
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowJoinInput((prev) => !prev)}
                  className="group flex items-center justify-between px-5 py-4 rounded-xl border border-sky-400/45 bg-sky-500/15 hover:bg-sky-500/25 text-white font-black transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 text-left">
                    <UserPlus className="w-6 h-6 text-sky-300 shrink-0" />
                    <div>
                      <div className="text-lg leading-tight whitespace-nowrap">ルームに入る</div>
                      <div className="text-[11px] font-medium text-sky-200/80">
                        6桁のルームコードで参加
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-sky-300 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </button>

                {showJoinInput && (
                  <div className="rounded-xl border border-sky-400/40 bg-[#050811] p-4 flex flex-col gap-2.5">
                    <label
                      htmlFor="room-code-input"
                      className="text-xs font-bold text-sky-300"
                    >
                      ホストから共有された6桁のコード
                    </label>
                    <div className="flex items-stretch gap-2 min-w-0">
                      <input
                        id="room-code-input"
                        type="text"
                        maxLength={6}
                        value={sanitized}
                        onChange={(e) => setRoomCodeInput(sanitizeRoomCode(e.target.value))}
                        placeholder="K8M4X2"
                        className="min-w-0 flex-1 w-full rounded-lg border border-white/15 bg-[#0c1320] px-3 py-2.5 text-center font-mono-num text-lg sm:text-xl font-black tracking-[0.2em] text-white uppercase focus:border-sky-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!isValidRoomCode(sanitized)}
                        onClick={() => onJoinRoom(sanitized)}
                        className="px-4 sm:px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-sm whitespace-nowrap shrink-0 transition cursor-pointer disabled:cursor-not-allowed"
                      >
                        参加する
                      </button>
                    </div>
                    {joinError && (
                      <p className="text-xs font-semibold text-rose-400">{joinError}</p>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={onPlaySolo}
                  className="group flex items-center justify-between px-5 py-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white font-black transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 text-left">
                    <Play className="w-6 h-6 text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-lg leading-tight whitespace-nowrap">一人で遊ぶ</div>
                      <div className="text-[11px] font-medium text-slate-400">
                        CPU対戦 / タイムアタック
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Clean Footer Controls Guide */}
      <footer className="relative z-10 px-6 sm:px-10 py-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="whitespace-nowrap">
            <strong className="text-slate-200">W A S D / 矢印</strong> 運転
          </span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">
            <strong className="text-slate-200">Space</strong> ドリフト＆ミニターボ
          </span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">
            <strong className="text-slate-200">E / Shift</strong> アイテム使用
          </span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">
            <strong className="text-slate-200">R</strong> コース復帰
          </span>
        </div>
        <span className="text-slate-500">Real-Road Street Circuit Builder</span>
      </footer>
    </div>
  );
}
