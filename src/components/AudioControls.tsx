import { useEffect, useState } from 'react';
import { Music, Volume2, VolumeX } from 'lucide-react';
import { kartAudio, type AudioSettings } from '../game/audio3d';

interface AudioControlsProps {
  compact?: boolean;
}

export function AudioControls({ compact = false }: AudioControlsProps) {
  const [audio, setAudio] = useState<AudioSettings>(() => kartAudio.getSettings());

  useEffect(() => {
    return kartAudio.subscribe(() => {
      setAudio(kartAudio.getSettings());
    });
  }, []);

  return (
    <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/14 bg-[#070b12]/90 px-2.5 py-1.5 shadow-xl">
      <button
        type="button"
        onClick={() => {
          kartAudio.unlock();
          kartAudio.setBgmMuted(!audio.bgmMuted);
        }}
        title={audio.bgmMuted ? 'BGMをONにする' : 'BGMをミュート'}
        aria-label={audio.bgmMuted ? 'BGMをON' : 'BGMをOFF'}
        className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
          audio.bgmMuted
            ? 'bg-slate-800 text-slate-400 hover:text-white'
            : 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
        }`}
      >
        <Music className="w-3.5 h-3.5" />
        <span>BGM</span>
      </button>

      <button
        type="button"
        onClick={() => {
          kartAudio.unlock();
          kartAudio.setSeMuted(!audio.seMuted);
        }}
        title={audio.seMuted ? 'SEをONにする' : 'SEをミュート'}
        aria-label={audio.seMuted ? 'SEをON' : 'SEをOFF'}
        className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
          audio.seMuted
            ? 'bg-slate-800 text-slate-400 hover:text-white'
            : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
        }`}
      >
        {audio.seMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
        <span>SE</span>
      </button>

      {!compact && (
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(audio.masterVolume * 100)}
          aria-label="マスター音量"
          onChange={(e) => {
            kartAudio.unlock();
            kartAudio.setMasterVolume(Number(e.target.value) / 100);
          }}
          className="w-16 sm:w-20 accent-amber-400 cursor-pointer"
        />
      )}
    </div>
  );
}
