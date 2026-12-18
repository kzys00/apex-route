import type { KartItemType } from './types';

export type BgmScene = 'none' | 'title' | 'race' | 'star' | 'result_win' | 'result_lose';

export interface AudioSettings {
  masterVolume: number; // 0..1
  bgmMuted: boolean;
  seMuted: boolean;
}

const AUDIO_STORAGE_KEY = 'apex_route_3d_audio_v1';

// MIDI to Hz helper
function midiHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 16-step patterns (MIDI notes, 0 = rest)
const TITLE_LEAD = [72, 0, 76, 79, 0, 76, 74, 0, 72, 74, 76, 0, 79, 81, 79, 74];
const TITLE_BASS = [48, 0, 48, 0, 45, 0, 45, 0, 41, 0, 41, 0, 43, 0, 43, 47];

const RACE_LEAD = [69, 0, 72, 74, 76, 0, 74, 72, 74, 0, 76, 79, 81, 0, 79, 76];
const RACE_BASS = [45, 45, 57, 45, 41, 41, 53, 41, 43, 43, 55, 43, 40, 40, 52, 43];
const RACE_ARP = [57, 60, 64, 60, 53, 57, 60, 57, 55, 59, 62, 59, 52, 55, 59, 55];

const STAR_LEAD = [72, 76, 79, 84, 79, 76, 74, 77, 81, 86, 81, 77, 79, 83, 86, 91];
const STAR_BASS = [48, 60, 48, 60, 50, 62, 50, 62, 55, 67, 55, 67, 48, 60, 55, 67];

const WIN_LEAD = [72, 0, 76, 79, 84, 0, 79, 76, 77, 0, 81, 79, 76, 74, 72, 0];
const WIN_BASS = [48, 0, 55, 0, 48, 0, 55, 0, 41, 0, 43, 0, 48, 0, 48, 0];

const LOSE_LEAD = [64, 0, 0, 67, 69, 0, 67, 0, 62, 0, 64, 0, 60, 0, 0, 0];
const LOSE_BASS = [45, 0, 45, 0, 41, 0, 41, 0, 43, 0, 43, 0, 40, 0, 40, 0];

function loadSavedAudioSettings(): AudioSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { masterVolume: 0.65, bgmMuted: false, seMuted: false };
  }
  try {
    const raw = window.localStorage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { masterVolume: 0.65, bgmMuted: false, seMuted: false };
    const p = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      masterVolume:
        typeof p.masterVolume === 'number' ? Math.max(0, Math.min(1, p.masterVolume)) : 0.65,
      bgmMuted: Boolean(p.bgmMuted),
      seMuted: Boolean(p.seMuted),
    };
  } catch {
    return { masterVolume: 0.65, bgmMuted: false, seMuted: false };
  }
}

class KartAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private seBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: AudioSettings = loadSavedAudioSettings();
  private listeners = new Set<() => void>();

  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private driftFilter: BiquadFilterNode | null = null;
  private driftGain: GainNode | null = null;

  private bgmScene: BgmScene = 'none';
  private finalLapMode = false;
  private seqTimer: number | null = null;
  private nextStepTime = 0;
  private stepIdx = 0;

  private notify(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(this.settings));
      } catch {
        // Ignore storage errors
      }
    }
    for (const cb of this.listeners) cb();
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public isMuted(): boolean {
    return this.settings.bgmMuted && this.settings.seMuted;
  }

  public setMuted(muted: boolean): void {
    this.settings = { ...this.settings, bgmMuted: muted, seMuted: muted };
    this.syncBusGains();
    if (muted) this.silenceLoops();
    this.notify();
  }

  public toggleMute(): boolean {
    const next = !this.isMuted();
    this.setMuted(next);
    return next;
  }

  public setBgmMuted(muted: boolean): void {
    this.settings = { ...this.settings, bgmMuted: muted };
    this.syncBusGains();
    this.notify();
  }

  public setSeMuted(muted: boolean): void {
    this.settings = { ...this.settings, seMuted: muted };
    this.syncBusGains();
    if (muted) this.silenceLoops();
    this.notify();
  }

  public setMasterVolume(vol: number): void {
    this.settings = { ...this.settings, masterVolume: Math.max(0, Math.min(1, vol)) };
    this.syncBusGains();
    this.notify();
  }

  private syncBusGains(): void {
    if (!this.ctx || !this.masterGain || !this.bgmBus || !this.seBus) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.masterVolume, now, 0.03);
    this.bgmBus.gain.setTargetAtTime(this.settings.bgmMuted ? 0 : 0.42, now, 0.04);
    this.seBus.gain.setTargetAtTime(this.settings.seMuted ? 0 : 0.9, now, 0.03);
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const ctx = this.ensureContext(true);
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  }

  private ensureContext(allowCreate = false): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx && !allowCreate) return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.bgmBus = this.ctx.createGain();
      this.seBus = this.ctx.createGain();
      this.bgmBus.connect(this.masterGain);
      this.seBus.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Shared white noise buffer for drums / tire squeal / crashes
      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      this.syncBusGains();
    }
    if (this.ctx.state === 'suspended' && allowCreate) {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  // =========================================================================
  // Multi-Track Procedural BGM Step Sequencer
  // =========================================================================
  public setBgmScene(scene: BgmScene, isFinalLap = false): void {
    const changed = this.bgmScene !== scene || this.finalLapMode !== isFinalLap;
    this.bgmScene = scene;
    this.finalLapMode = isFinalLap;
    if (!changed) return;

    if (scene === 'none') {
      this.stopSequencer();
      return;
    }

    if (changed) {
      this.stepIdx = 0;
      if (this.ctx) {
        this.nextStepTime = this.ctx.currentTime + 0.05;
      }
      this.startSequencer();
    }
  }

  public triggerFinalLap(): void {
    if (!this.finalLapMode && this.bgmScene === 'race') {
      this.finalLapMode = true;
      this.playFinalLapFanfare();
    }
  }

  private startSequencer(): void {
    if (typeof window === 'undefined') return;
    if (this.seqTimer !== null) return;
    this.seqTimer = window.setInterval(() => {
      this.scheduleLookahead();
    }, 45);
  }

  private stopSequencer(): void {
    if (this.seqTimer !== null) {
      window.clearInterval(this.seqTimer);
      this.seqTimer = null;
    }
  }

  private scheduleLookahead(): void {
    if (this.settings.bgmMuted || this.settings.masterVolume <= 0.01 || this.bgmScene === 'none') {
      return;
    }
    const ctx = this.ensureContext(false);
    if (!ctx || ctx.state !== 'running' || !this.bgmBus) return;

    if (this.nextStepTime < ctx.currentTime) {
      this.nextStepTime = ctx.currentTime + 0.04;
    }

    let bpm = 126;
    let transpose = 0;
    if (this.bgmScene === 'race') {
      bpm = this.finalLapMode ? 166 : 138;
      transpose = this.finalLapMode ? 1 : 0; // +1 semitone key lift on Final Lap!
    } else if (this.bgmScene === 'star') {
      bpm = 176;
    } else if (this.bgmScene === 'result_win') {
      bpm = 128;
    } else if (this.bgmScene === 'result_lose') {
      bpm = 104;
    }

    const stepDur = 60 / bpm / 2; // 8th-note steps

    while (this.nextStepTime < ctx.currentTime + 0.14) {
      this.scheduleStep(this.stepIdx, this.nextStepTime, stepDur, transpose);
      this.nextStepTime += stepDur;
      this.stepIdx = (this.stepIdx + 1) % 16;
    }
  }

  private scheduleStep(step: number, t: number, dur: number, transpose: number): void {
    const ctx = this.ctx;
    const bus = this.bgmBus;
    if (!ctx || !bus) return;

    let leadArr = TITLE_LEAD;
    let bassArr = TITLE_BASS;
    let arpArr: number[] | null = null;
    let leadType: OscillatorType = 'triangle';
    let hasDrums = true;

    if (this.bgmScene === 'race') {
      leadArr = RACE_LEAD;
      bassArr = RACE_BASS;
      arpArr = RACE_ARP;
      leadType = 'sawtooth';
    } else if (this.bgmScene === 'star') {
      leadArr = STAR_LEAD;
      bassArr = STAR_BASS;
      leadType = 'square';
    } else if (this.bgmScene === 'result_win') {
      leadArr = WIN_LEAD;
      bassArr = WIN_BASS;
      leadType = 'triangle';
    } else if (this.bgmScene === 'result_lose') {
      leadArr = LOSE_LEAD;
      bassArr = LOSE_BASS;
      leadType = 'sine';
      hasDrums = step % 4 === 0;
    }

    const leadNote = leadArr[step];
    if (leadNote > 0) {
      this.playBgmVoice(
        midiHz(leadNote + transpose),
        t,
        dur * 0.9,
        leadType,
        leadType === 'sawtooth' ? 0.08 : 0.11,
        leadType === 'sawtooth' ? 1900 : 3200
      );
    }

    const bassNote = bassArr[step];
    if (bassNote > 0) {
      this.playBgmVoice(midiHz(bassNote + transpose), t, dur * 0.85, 'triangle', 0.16, 700);
    }

    if (arpArr) {
      const arpNote = arpArr[step];
      if (arpNote > 0) {
        this.playBgmVoice(midiHz(arpNote + transpose), t, dur * 0.65, 'sine', 0.06, 2600);
      }
    }

    if (hasDrums) {
      // Kick on 0, 4, 8, 12
      if (step % 4 === 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(125, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.09);
        g.gain.setValueAtTime(0.22, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(g);
        g.connect(bus);
        osc.start(t);
        osc.stop(t + 0.12);
      }
      // Snare on 4, 12
      if ((step === 4 || step === 12) && this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filt = ctx.createBiquadFilter();
        filt.type = 'highpass';
        filt.frequency.value = 1100;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.11, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        src.connect(filt);
        filt.connect(g);
        g.connect(bus);
        src.start(t);
        src.stop(t + 0.09);
      }
      // Closed hi-hat on odd steps
      if (step % 2 === 1 && this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filt = ctx.createBiquadFilter();
        filt.type = 'highpass';
        filt.frequency.value = 5500;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.04, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
        src.connect(filt);
        filt.connect(g);
        g.connect(bus);
        src.start(t);
        src.stop(t + 0.04);
      }
    }
  }

  private playBgmVoice(
    freq: number,
    t: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    cutoffHz: number
  ): void {
    const ctx = this.ctx;
    const bus = this.bgmBus;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(bus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // =========================================================================
  // Continuous Kart Engine & Drift / Off-road Noise Loops
  // =========================================================================
  private ensureLoops(): void {
    const ctx = this.ensureContext(true);
    if (!ctx || !this.seBus) return;

    if (!this.engineOsc) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 52;
      filter.type = 'lowpass';
      filter.frequency.value = 310;
      gain.gain.value = 0;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.seBus);
      osc.start();
      this.engineOsc = osc;
      this.engineGain = gain;
    }

    if (!this.driftGain && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      filter.Q.value = 3.2;

      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.seBus);
      src.start();
      this.driftFilter = filter;
      this.driftGain = gain;
    }
  }

  public updateKartLoop(
    speedKmh: number,
    isDrifting: boolean,
    isBoosted: boolean,
    isOffRoad: boolean,
    active: boolean
  ): void {
    if (this.settings.seMuted || this.settings.masterVolume <= 0.01 || !active) {
      this.silenceLoops();
      return;
    }
    this.ensureLoops();
    if (!this.ctx || this.ctx.state !== 'running' || !this.engineOsc || !this.engineGain || !this.driftGain || !this.driftFilter) {
      return;
    }

    const now = this.ctx.currentTime;
    const norm = Math.min(1.4, Math.max(0, speedKmh / 115));
    const freq = 50 + norm * 125 + (isBoosted ? 36 : 0);
    const vol = 0.02 + norm * 0.028;
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.07);

    if (isDrifting) {
      this.driftFilter.frequency.setTargetAtTime(1620, now, 0.04);
      this.driftGain.gain.setTargetAtTime(0.032, now, 0.04);
    } else if (isOffRoad && speedKmh > 12) {
      this.driftFilter.frequency.setTargetAtTime(320, now, 0.05);
      this.driftGain.gain.setTargetAtTime(0.026, now, 0.05);
    } else {
      this.driftGain.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  public silenceLoops(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.driftGain) this.driftGain.gain.setTargetAtTime(0, now, 0.04);
  }

  // =========================================================================
  // One-Shot Sound Effects (SE)
  // =========================================================================
  private playTone(freq: number, dur: number, type: OscillatorType = 'triangle', vol = 0.09, delay = 0): void {
    if (this.settings.seMuted) return;
    const ctx = this.ensureContext(true);
    if (!ctx || !this.seBus || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.seBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  public playCrashHit(intensity = 1): void {
    if (this.settings.seMuted) return;
    const ctx = this.ensureContext(true);
    if (!ctx || !this.seBus || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const scale = Math.max(0.4, Math.min(1.2, intensity));

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.14);
    g.gain.setValueAtTime(0.14 * scale, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    g.connect(this.seBus);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  public playPartSnap(): void {
    this.playTone(220, 0.08, 'triangle', 0.09, 0);
    this.playTone(587.33, 0.12, 'sine', 0.08, 0.04);
    this.playTone(880, 0.14, 'triangle', 0.07, 0.08);
  }

  public playCoinPickup(): void {
    this.playTone(987.77, 0.08, 'triangle', 0.09, 0);
    this.playTone(1318.51, 0.18, 'sine', 0.09, 0.06);
  }

  public playCountdown(isGo: boolean): void {
    if (isGo) {
      this.playTone(587.33, 0.42, 'triangle', 0.11);
      this.playTone(880, 0.48, 'triangle', 0.1);
    } else {
      this.playTone(440, 0.2, 'sine', 0.1);
    }
  }

  public playHop(): void {
    if (this.settings.seMuted) return;
    const ctx = this.ensureContext(true);
    if (!ctx || !this.seBus || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.09);
    gain.gain.setValueAtTime(0.07, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(gain);
    gain.connect(this.seBus);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playMiniTurbo(tier: 1 | 2 | 3): void {
    const base = tier === 3 ? 784 : tier === 2 ? 640 : 510;
    this.playTone(base, 0.16, 'sawtooth', 0.08, 0);
    this.playTone(base * 1.45, 0.26, 'triangle', 0.09, 0.05);
    if (tier === 3) {
      this.playTone(base * 1.9, 0.3, 'sine', 0.085, 0.1);
    }
  }

  public playRouletteTick(): void {
    this.playTone(760, 0.04, 'square', 0.035);
  }

  public playItemLock(item: KartItemType): void {
    const notes =
      item === 'star'
        ? [523, 659, 784, 1046]
        : item === 'thunder'
          ? [523, 659, 987]
          : item === 'mushroom'
            ? [440, 554, 880]
            : [440, 659];
    notes.forEach((n, idx) => this.playTone(n, 0.12, 'triangle', 0.08, idx * 0.055));
  }

  public playItemUse(item: KartItemType): void {
    if (item === 'mushroom') {
      this.playTone(587, 0.18, 'sawtooth', 0.09, 0);
      this.playTone(880, 0.28, 'triangle', 0.1, 0.05);
    } else if (item === 'star') {
      [523, 659, 784, 1046].forEach((n, i) => this.playTone(n, 0.14, 'square', 0.075, i * 0.045));
    } else if (item === 'shell') {
      this.playTone(310, 0.12, 'square', 0.085, 0);
      this.playTone(190, 0.14, 'triangle', 0.075, 0.04);
    } else if (item === 'banana') {
      this.playTone(620, 0.09, 'sine', 0.065, 0);
      this.playTone(460, 0.1, 'sine', 0.065, 0.05);
    } else {
      this.playTone(980, 0.1, 'sawtooth', 0.095, 0);
      this.playTone(220, 0.35, 'sawtooth', 0.095, 0.06);
      this.playTone(140, 0.4, 'square', 0.075, 0.12);
    }
  }

  public playSpinHit(): void {
    this.playTone(360, 0.12, 'sawtooth', 0.09, 0);
    this.playTone(240, 0.15, 'sawtooth', 0.09, 0.08);
    this.playTone(150, 0.24, 'sawtooth', 0.08, 0.18);
  }

  public playLapComplete(): void {
    this.playTone(523.25, 0.14, 'triangle', 0.09, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.09, 0.08);
    this.playTone(783.99, 0.25, 'triangle', 0.1, 0.16);
  }

  public playFinalLapFanfare(): void {
    const seq = [587.33, 659.25, 783.99, 987.77, 1174.66];
    seq.forEach((f, i) => this.playTone(f, 0.16, 'sawtooth', 0.075, i * 0.07));
  }

  public playFinish(won: boolean): void {
    const seq = won ? [523.25, 659.25, 783.99, 1046.5] : [392, 493.88, 587.33];
    seq.forEach((f, i) => this.playTone(f, 0.32, 'triangle', 0.1, i * 0.09));
  }
}

export const kartAudio = new KartAudioEngine();
