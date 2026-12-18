import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioControls } from './components/AudioControls';
import { CourseBuilder } from './components/CourseBuilder';
import { KartGaragePanel } from './components/KartGaragePanel';
import { LobbyScreen } from './components/LobbyScreen';
import { Race3DView } from './components/Race3DView';
import { RaceSettingsPanel } from './components/RaceSettingsPanel';
import { ResultModal3D } from './components/ResultModal3D';
import { TitleMenu3D } from './components/TitleMenu3D';
import { kartAudio } from './game/audio3d';
import { build3DTrackData, OFFLINE_CITIES, routeOnStreetGrid } from './game/geo3d';
import { loadKartConfig, loadPlayerName, saveKartConfig, savePlayerName } from './game/kartConfig';
import { generateProceduralCityData } from './game/overpassCity';
import { PeerRoomManager } from './game/peerManager';
import type {
  AppScreen,
  KartConfig,
  LobbyParticipant,
  NetMessage,
  PeerNetStatus,
  PlayMode,
  RaceSettings,
  RacerState,
  ToastNotice,
  TrackData3D,
} from './game/types';

const DEFAULT_SETTINGS: RaceSettings = {
  cpuCount: 3,
  cpuDifficulty: 'normal',
  totalLaps: 3,
  itemsEnabled: true,
  timeOfDay: 'day',
};

function makeAutostartTrack(): TrackData3D {
  const city = OFFLINE_CITIES[0];
  const waypoints = [
    { lat: 35.6818, lng: 139.7606 },
    { lat: 35.6852, lng: 139.7608 },
    { lat: 35.6852, lng: 139.7664 },
    { lat: 35.6792, lng: 139.7660 },
    { lat: 35.6792, lng: 139.7605 },
  ];
  const rawCoords = routeOnStreetGrid(waypoints, 'circuit');
  const built = build3DTrackData({
    waypoints,
    rawCoords,
    mode: 'circuit',
    totalLaps: 3,
    rawPlaces: city.landmarks,
  });
  return {
    ...built,
    cityData: generateProceduralCityData(built),
  };
}

export default function App() {
  const isAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [screen, setScreen] = useState<AppScreen>(isAutostart ? 'race' : 'title');
  const [playMode, setPlayMode] = useState<PlayMode>('solo');
  const [playerName, setPlayerName] = useState<string>(() => loadPlayerName());
  const [kartConfig, setKartConfig] = useState<KartConfig>(() => loadKartConfig());

  const [track, setTrack] = useState<TrackData3D | null>(() =>
    isAutostart ? makeAutostartTrack() : null
  );
  const [raceSettings, setRaceSettings] = useState<RaceSettings>(DEFAULT_SETTINGS);
  const [raceSessionId, setRaceSessionId] = useState<number>(1);
  const [startEpochMs, setStartEpochMs] = useState<number>(() =>
    isAutostart ? Date.now() + 800 : 0
  );
  const [finalRacers, setFinalRacers] = useState<RacerState[]>([]);

  // PeerJS / Lobby state
  const peerManagerRef = useRef<PeerRoomManager | null>(null);
  const [roomCode, setRoomCode] = useState<string>('');
  const [myPeerId, setMyPeerId] = useState<string>('local-player');
  const [netStatus, setNetStatus] = useState<PeerNetStatus>('idle');
  const [netError, setNetError] = useState<string | null>(null);
  const [myReady, setMyReady] = useState<boolean>(false);
  const [participants, setParticipants] = useState<LobbyParticipant[]>([
    {
      peerId: 'local-player',
      name: loadPlayerName(),
      kart: loadKartConfig(),
      ready: true,
      isHost: true,
      lastHeartbeatAt: Date.now(),
    },
  ]);
  const [latestNetMessage, setLatestNetMessage] = useState<{
    seq: number;
    from: string;
    msg: NetMessage;
  } | null>(null);
  const msgSeqRef = useRef(0);

  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const toastIdRef = useRef(1);

  // Refs for fresh state inside PeerJS callbacks
  const playModeRef = useRef(playMode);
  playModeRef.current = playMode;
  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;
  const kartConfigRef = useRef(kartConfig);
  kartConfigRef.current = kartConfig;
  const raceSettingsRef = useRef(raceSettings);
  raceSettingsRef.current = raceSettings;
  const trackRef = useRef(track);
  trackRef.current = track;
  const participantsRef = useRef(participants);
  participantsRef.current = participants;

  const pushToast = useCallback((kind: ToastNotice['kind'], text: string) => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  // Unlock Web Audio Context cleanly on first user interaction
  useEffect(() => {
    const unlockAudio = () => kartAudio.unlock();
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Sync document.body.dataset.state and Web Audio BGM scene cleanly
  useEffect(() => {
    if (screen === 'title') {
      document.body.dataset.state = 'title';
      kartAudio.setBgmScene('title');
    } else if (screen === 'race') {
      document.body.dataset.state = 'playing';
    } else if (screen === 'result') {
      document.body.dataset.state = 'gameover';
      const localFin = finalRacers.find((r) => r.isLocal);
      kartAudio.setBgmScene(localFin && localFin.rank <= 3 ? 'result_win' : 'result_lose');
    } else {
      document.body.dataset.state = 'setup';
      kartAudio.setBgmScene('title');
    }
  }, [finalRacers, screen]);

  const destroyPeer = useCallback(() => {
    if (peerManagerRef.current) {
      peerManagerRef.current.destroy();
      peerManagerRef.current = null;
    }
    setRoomCode('');
    setNetStatus('idle');
    setNetError(null);
    setMyReady(false);
  }, []);

  useEffect(() => {
    return () => {
      peerManagerRef.current?.destroy();
    };
  }, []);

  const broadcastRoster = useCallback((nextRoster: LobbyParticipant[]) => {
    peerManagerRef.current?.broadcast({
      type: 'lobby_roster',
      participants: nextRoster,
      settings: raceSettingsRef.current,
      hasCourse: Boolean(trackRef.current),
    });
  }, []);

  const ensurePeerManager = useCallback(() => {
    if (peerManagerRef.current) {
      peerManagerRef.current.destroy();
    }
    const mgr = new PeerRoomManager({
      onStatusChange: (status, code, errText) => {
        setNetStatus(status);
        setRoomCode(code);
        setNetError(errText ?? null);
        const pid = mgr.getMyPeerId();
        if (pid) {
          setMyPeerId(pid);
          if (playModeRef.current === 'host') {
            setParticipants((prev) => {
              const others = prev.filter((p) => !p.isHost);
              const hostEntry: LobbyParticipant = {
                peerId: pid,
                name: playerNameRef.current,
                kart: kartConfigRef.current,
                ready: true,
                isHost: true,
                lastHeartbeatAt: Date.now(),
              };
              return [hostEntry, ...others];
            });
          }
        }
        if (errText && status === 'error') {
          pushToast('error', errText);
        }
      },
      onPeerConnected: () => {
        if (playModeRef.current === 'host') {
          pushToast('success', 'プレイヤーがルームに参加しました');
        }
      },
      onPeerDisconnected: (peerId) => {
        if (playModeRef.current === 'host') {
          setParticipants((prev) => {
            const next = prev.filter((p) => p.peerId !== peerId);
            broadcastRoster(next);
            return next;
          });
          pushToast('warning', '参加プレイヤーが切断しました');
        } else {
          pushToast('error', 'ホストとの接続が切れました');
        }
      },
      onMessage: (fromPeerId, msg) => {
        if (playModeRef.current === 'host') {
          if (msg.type === 'join_hello') {
            setParticipants((prev) => {
              const filtered = prev.filter((p) => p.peerId !== fromPeerId);
              const next: LobbyParticipant[] = [
                ...filtered,
                {
                  peerId: fromPeerId,
                  name: msg.name,
                  kart: msg.kart,
                  ready: false,
                  isHost: false,
                  lastHeartbeatAt: Date.now(),
                },
              ];
              broadcastRoster(next);
              return next;
            });
            return;
          }
          if (msg.type === 'player_update') {
            setParticipants((prev) => {
              const next = prev.map((p) =>
                p.peerId === fromPeerId
                  ? { ...p, name: msg.name, kart: msg.kart, ready: msg.ready }
                  : p
              );
              broadcastRoster(next);
              return next;
            });
            return;
          }
        } else {
          if (msg.type === 'lobby_roster') {
            setParticipants(msg.participants);
            setRaceSettings(msg.settings);
            return;
          }
          if (msg.type === 'race_start') {
            setTrack(msg.track);
            setRaceSettings(msg.settings);
            setParticipants(msg.participants);
            setStartEpochMs(msg.startEpochMs);
            setRaceSessionId((s) => s + 1);
            setFinalRacers([]);
            setScreen('race');
            return;
          }
          if (msg.type === 'return_to_lobby') {
            setFinalRacers([]);
            setScreen('lobby');
            return;
          }
        }

        // In-race telemetry & item messages
        msgSeqRef.current += 1;
        setLatestNetMessage({ seq: msgSeqRef.current, from: fromPeerId, msg });
      },
    });
    peerManagerRef.current = mgr;
    return mgr;
  }, [broadcastRoster, pushToast]);

  // Handlers
  const handleChangeName = (name: string) => {
    setPlayerName(name);
    savePlayerName(name);
  };

  const handleChangeKart = (next: KartConfig) => {
    setKartConfig(next);
    saveKartConfig(next);
    if (playMode === 'guest') {
      peerManagerRef.current?.broadcast({
        type: 'player_update',
        name: savePlayerName(playerName),
        kart: next,
        ready: myReady,
      });
    } else if (playMode === 'host') {
      setParticipants((prev) => {
        const updated = prev.map((p) => (p.isHost ? { ...p, kart: next, name: playerName } : p));
        broadcastRoster(updated);
        return updated;
      });
    }
  };

  const handleCreateRoom = () => {
    const clean = savePlayerName(playerName);
    setPlayerName(clean);
    setPlayMode('host');
    const mgr = ensurePeerManager();
    mgr.hostRoom();
    setScreen('course_builder');
  };

  const handleJoinRoom = (code: string) => {
    const clean = savePlayerName(playerName);
    setPlayerName(clean);
    setPlayMode('guest');
    setMyReady(false);
    setParticipants([]);
    const mgr = ensurePeerManager();
    mgr.joinRoom(code, clean, kartConfig);
    setScreen('lobby');
  };

  const handlePlaySolo = () => {
    destroyPeer();
    const clean = savePlayerName(playerName);
    setPlayerName(clean);
    setPlayMode('solo');
    setMyPeerId('local-player');
    setParticipants([
      {
        peerId: 'local-player',
        name: clean,
        kart: kartConfig,
        ready: true,
        isHost: true,
        lastHeartbeatAt: Date.now(),
      },
    ]);
    setScreen('course_builder');
  };

  const handleCourseConfirmed = (builtTrack: TrackData3D) => {
    setTrack(builtTrack);
    if (builtTrack.mode === 'circuit') {
      setRaceSettings((prev) => ({ ...prev, totalLaps: builtTrack.totalLaps }));
    }
    setScreen('race_settings');
  };

  const handleSettingsChange = (next: RaceSettings) => {
    setRaceSettings(next);
    if (track) {
      const updatedTrack: TrackData3D = {
        ...track,
        totalLaps: track.mode === 'circuit' ? next.totalLaps : 1,
      };
      setTrack(updatedTrack);
    }
    if (playMode === 'host') {
      peerManagerRef.current?.broadcast({
        type: 'lobby_roster',
        participants: participantsRef.current,
        settings: next,
        hasCourse: Boolean(track),
      });
    }
  };

  const launchRace = useCallback(
    (currentTrack: TrackData3D, currentParticipants: LobbyParticipant[]) => {
      const syncedTrack: TrackData3D = {
        ...currentTrack,
        totalLaps: currentTrack.mode === 'circuit' ? raceSettings.totalLaps : 1,
      };
      const epoch = Date.now() + 3400;
      setTrack(syncedTrack);
      setStartEpochMs(epoch);
      setRaceSessionId((s) => s + 1);
      setFinalRacers([]);
      setScreen('race');

      if (playMode === 'host') {
        peerManagerRef.current?.broadcast({
          type: 'race_start',
          track: syncedTrack,
          settings: raceSettings,
          participants: currentParticipants,
          startEpochMs: epoch,
        });
      }
    },
    [playMode, raceSettings]
  );

  const handleGarageConfirm = () => {
    if (!track) return;
    const clean = savePlayerName(playerName);
    const localParticipant: LobbyParticipant = {
      peerId: myPeerId,
      name: clean,
      kart: kartConfig,
      ready: true,
      isHost: true,
      lastHeartbeatAt: Date.now(),
    };

    if (playMode === 'solo') {
      const soloRoster = [localParticipant];
      setParticipants(soloRoster);
      launchRace(track, soloRoster);
    } else {
      setParticipants((prev) => {
        const others = prev.filter((p) => !p.isHost);
        const next = [localParticipant, ...others];
        broadcastRoster(next);
        return next;
      });
      setScreen('lobby');
    }
  };

  const handleToggleReady = () => {
    const nextReady = !myReady;
    setMyReady(nextReady);
    peerManagerRef.current?.broadcast({
      type: 'player_update',
      name: savePlayerName(playerName),
      kart: kartConfig,
      ready: nextReady,
    });
  };

  const handleReturnTitle = () => {
    destroyPeer();
    setTrack(null);
    setFinalRacers([]);
    setPlayMode('solo');
    setScreen('title');
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b0f17] text-slate-100">
      {/* Persistent Top-Right Audio Controls (Title, Settings, Garage, Lobby, Result) */}
      {screen !== 'race' && screen !== 'course_builder' && (
        <div className="fixed top-3 right-3 z-50">
          <AudioControls />
        </div>
      )}

      {/* Subtle Host Room Code Ribbon during Course/Rule Setup */}
      {playMode === 'host' &&
        roomCode &&
        (screen === 'course_builder' || screen === 'race_settings' || screen === 'kart_garage') && (
          <div
            className={`fixed right-4 z-40 rounded-xl border border-amber-500/40 bg-[#0a101d]/95 px-3.5 py-2 text-xs font-bold shadow-lg flex items-center gap-2 pointer-events-none ${
              screen === 'course_builder' ? 'bottom-24' : 'bottom-4'
            }`}
          >
            <span className="text-slate-400">ルームコード:</span>
            <span className="font-mono-num text-sm font-black tracking-widest text-amber-400">
              {roomCode}
            </span>
          </div>
        )}

      {/* Non-blocking Toasts */}
      {toasts.length > 0 && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-2 rounded-xl text-xs font-bold shadow-xl border ${
                t.kind === 'error'
                  ? 'bg-rose-950/95 border-rose-500/60 text-rose-200'
                  : t.kind === 'warning'
                    ? 'bg-amber-950/95 border-amber-500/60 text-amber-200'
                    : t.kind === 'success'
                      ? 'bg-emerald-950/95 border-emerald-500/60 text-emerald-200'
                      : 'bg-slate-900/95 border-slate-700 text-slate-100'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}

      {screen === 'title' && (
        <TitleMenu3D
          playerName={playerName}
          onChangeName={handleChangeName}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onPlaySolo={handlePlaySolo}
          joinError={netStatus === 'error' ? netError : null}
        />
      )}

      {screen === 'course_builder' && (
        <CourseBuilder
          initialMode={track?.mode ?? 'sprint'}
          initialLaps={raceSettings.totalLaps}
          onBack={handleReturnTitle}
          onCourseConfirmed={handleCourseConfirmed}
        />
      )}

      {screen === 'race_settings' && track && (
        <RaceSettingsPanel
          settings={raceSettings}
          trackMode={track.mode}
          trackLengthM={track.totalLengthM}
          onChange={handleSettingsChange}
          onBack={() => setScreen('course_builder')}
          onNext={() => setScreen('kart_garage')}
        />
      )}

      {screen === 'kart_garage' && (
        <KartGaragePanel
          kart={kartConfig}
          onChange={handleChangeKart}
          onBack={() => setScreen('race_settings')}
          onConfirm={handleGarageConfirm}
          confirmLabel={playMode === 'solo' ? 'レーススタート！' : '次へ：ロビー待機室 →'}
        />
      )}

      {screen === 'lobby' && (
        <LobbyScreen
          playMode={playMode}
          roomCode={roomCode}
          netStatus={netStatus}
          netError={netError}
          participants={participants}
          myPeerId={myPeerId}
          myKart={kartConfig}
          myReady={myReady}
          settings={raceSettings}
          track={track}
          onChangeKart={handleChangeKart}
          onToggleReady={handleToggleReady}
          onStartRace={() => {
            if (track) launchRace(track, participants);
          }}
          onEditGarage={playMode === 'host' ? () => setScreen('kart_garage') : undefined}
          onLeave={handleReturnTitle}
        />
      )}

      {(screen === 'race' || screen === 'result') && track && (
        <Race3DView
          key={raceSessionId}
          track={track}
          settings={raceSettings}
          playMode={playMode}
          participants={participants}
          myPeerId={myPeerId}
          startEpochMs={startEpochMs}
          peerManager={peerManagerRef.current}
          latestNetMessage={latestNetMessage}
          onFinishRace={(racers) => {
            setFinalRacers(racers);
            setScreen('result');
          }}
          onExitRace={() => {
            if (playMode === 'host') {
              peerManagerRef.current?.broadcast({ type: 'return_to_lobby' });
              setScreen('lobby');
            } else {
              handleReturnTitle();
            }
          }}
        />
      )}

      {screen === 'result' && (
        <ResultModal3D
          racers={finalRacers}
          playMode={playMode}
          onRematch={() => {
            if (track) launchRace(track, participants);
          }}
          onReturnLobby={
            playMode === 'host'
              ? () => {
                  peerManagerRef.current?.broadcast({ type: 'return_to_lobby' });
                  setFinalRacers([]);
                  setScreen('lobby');
                }
              : undefined
          }
          onReturnTitle={handleReturnTitle}
        />
      )}
    </div>
  );
}
