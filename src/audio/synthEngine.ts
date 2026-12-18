import type { FoleyPadId, SynthPatchId } from '../types/studio';
import { computeWaveformPeaks, encodeWavBlob } from './wavExporter';

export interface SynthPatchInfo {
  id: SynthPatchId;
  label: string;
}

export const SYNTH_PATCHES: SynthPatchInfo[] = [
  { id: 'analog', label: 'Warm Analog' },
  { id: 'bell', label: 'Crystal Bell' },
  { id: 'fm', label: 'FM Electric' },
  { id: 'sub', label: 'Sub Bass' },
  { id: 'pad', label: 'Story Pad' },
];

export interface FoleyPadInfo {
  id: FoleyPadId;
  label: string;
  mode: 'loop' | 'oneshot';
  hint: string;
}

export const FOLEY_PADS: FoleyPadInfo[] = [
  { id: 'rain', label: 'Soft Rain', mode: 'loop', hint: 'Filtered pink rain bed' },
  { id: 'vinyl', label: 'Vinyl Dust', mode: 'loop', hint: 'Warm crackle texture' },
  { id: 'campfire', label: 'Campfire', mode: 'loop', hint: 'Organic ember pop' },
  { id: 'wind', label: 'Night Wind', mode: 'loop', hint: 'Sweeping air resonance' },
  { id: 'impact', label: 'Sub Drop', mode: 'oneshot', hint: 'Cinematic bass hit' },
  { id: 'chime', label: 'Story Chime', mode: 'oneshot', hint: 'Harmonic transition' },
  { id: 'typewriter', label: 'Type Key', mode: 'oneshot', hint: 'Crisp mechanical snap' },
  { id: 'heartbeat', label: 'Pulse Beat', mode: 'oneshot', hint: 'Double thump cue' },
  { id: 'tapestop', label: 'Tape Stop', mode: 'oneshot', hint: 'Pitch-down spin' },
  { id: 'gong', label: 'Studio Gong', mode: 'oneshot', hint: 'Metallic shimmer' },
];

export interface SynthNoteDef {
  note: string;
  freq: number;
  isSharp: boolean;
  keyHint: string;
}

export const KEYBOARD_NOTES: SynthNoteDef[] = [
  { note: 'C', freq: 261.63, isSharp: false, keyHint: 'A' },
  { note: 'C#', freq: 277.18, isSharp: true, keyHint: 'W' },
  { note: 'D', freq: 293.66, isSharp: false, keyHint: 'S' },
  { note: 'D#', freq: 311.13, isSharp: true, keyHint: 'E' },
  { note: 'E', freq: 329.63, isSharp: false, keyHint: 'D' },
  { note: 'F', freq: 349.23, isSharp: false, keyHint: 'F' },
  { note: 'F#', freq: 369.99, isSharp: true, keyHint: 'T' },
  { note: 'G', freq: 392.0, isSharp: false, keyHint: 'G' },
  { note: 'G#', freq: 415.3, isSharp: true, keyHint: 'Y' },
  { note: 'A', freq: 440.0, isSharp: false, keyHint: 'H' },
  { note: 'A#', freq: 466.16, isSharp: true, keyHint: 'U' },
  { note: 'B', freq: 493.88, isSharp: false, keyHint: 'J' },
  { note: 'C+', freq: 523.25, isSharp: false, keyHint: 'K' },
  { note: 'C#+', freq: 554.37, isSharp: true, keyHint: 'O' },
  { note: 'D+', freq: 587.33, isSharp: false, keyHint: 'L' },
];

/**
 * Generates white/pink-like noise AudioBuffer purely in memory.
 */
function createNoiseBuffer(ctx: BaseAudioContext, seconds: number, pink = true): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (!pink) {
      data[i] = white;
    } else {
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  }
  return buffer;
}

export class OfflineSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private activeLoops = new Map<FoleyPadId, () => void>();
  private activeNotes = new Map<string, () => void>();

  public ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.streamDest = this.ctx.createMediaStreamDestination();

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.masterGain.connect(this.streamDest);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getOutputStream(): MediaStream {
    this.ensureContext();
    return this.streamDest!.stream;
  }

  public startNote(noteId: string, baseFreq: number, octaveShift: number, patch: SynthPatchId): void {
    this.stopNote(noteId);
    const ctx = this.ensureContext();
    const out = this.masterGain!;
    const now = ctx.currentTime;
    const freq = baseFreq * Math.pow(2, octaveShift);

    const voiceGain = ctx.createGain();
    voiceGain.connect(out);

    const stopCallbacks: Array<() => void> = [];

    if (patch === 'analog') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now);
      osc2.frequency.setValueAtTime(freq * 1.004, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(9000, freq * 5), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 2.2), now + 0.35);

      voiceGain.gain.setValueAtTime(0.001, now);
      voiceGain.gain.linearRampToValueAtTime(0.24, now + 0.018);
      voiceGain.gain.exponentialRampToValueAtTime(0.16, now + 0.2);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(voiceGain);
      osc1.start(now);
      osc2.start(now);

      stopCallbacks.push(() => {
        const rel = ctx.currentTime;
        voiceGain.gain.cancelScheduledValues(rel);
        voiceGain.gain.setValueAtTime(Math.max(0.001, voiceGain.gain.value), rel);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, rel + 0.22);
        osc1.stop(rel + 0.24);
        osc2.stop(rel + 0.24);
      });
    } else if (patch === 'bell') {
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      carrier.type = 'sine';
      mod.type = 'sine';
      carrier.frequency.setValueAtTime(freq, now);
      mod.frequency.setValueAtTime(freq * 3.5, now);
      modGain.gain.setValueAtTime(freq * 1.8, now);
      modGain.gain.exponentialRampToValueAtTime(1, now + 0.8);

      voiceGain.gain.setValueAtTime(0.001, now);
      voiceGain.gain.linearRampToValueAtTime(0.3, now + 0.006);
      voiceGain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(voiceGain);
      carrier.start(now);
      mod.start(now);

      stopCallbacks.push(() => {
        const rel = ctx.currentTime;
        voiceGain.gain.cancelScheduledValues(rel);
        voiceGain.gain.setValueAtTime(Math.max(0.001, voiceGain.gain.value), rel);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, rel + 0.35);
        carrier.stop(rel + 0.38);
        mod.stop(rel + 0.38);
      });
    } else if (patch === 'fm') {
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      carrier.type = 'sine';
      mod.type = 'triangle';
      carrier.frequency.setValueAtTime(freq, now);
      mod.frequency.setValueAtTime(freq * 2, now);
      modGain.gain.setValueAtTime(freq * 1.2, now);
      modGain.gain.exponentialRampToValueAtTime(freq * 0.2, now + 0.35);

      voiceGain.gain.setValueAtTime(0.001, now);
      voiceGain.gain.linearRampToValueAtTime(0.26, now + 0.01);
      voiceGain.gain.exponentialRampToValueAtTime(0.11, now + 0.4);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(voiceGain);
      carrier.start(now);
      mod.start(now);

      stopCallbacks.push(() => {
        const rel = ctx.currentTime;
        voiceGain.gain.cancelScheduledValues(rel);
        voiceGain.gain.setValueAtTime(Math.max(0.001, voiceGain.gain.value), rel);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, rel + 0.25);
        carrier.stop(rel + 0.28);
        mod.stop(rel + 0.28);
      });
    } else if (patch === 'sub') {
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      osc.type = 'triangle';
      sub.type = 'sine';
      osc.frequency.setValueAtTime(freq * 0.5, now);
      sub.frequency.setValueAtTime(freq * 0.25, now);

      voiceGain.gain.setValueAtTime(0.001, now);
      voiceGain.gain.linearRampToValueAtTime(0.32, now + 0.015);
      voiceGain.gain.exponentialRampToValueAtTime(0.22, now + 0.2);

      osc.connect(voiceGain);
      sub.connect(voiceGain);
      osc.start(now);
      sub.start(now);

      stopCallbacks.push(() => {
        const rel = ctx.currentTime;
        voiceGain.gain.cancelScheduledValues(rel);
        voiceGain.gain.setValueAtTime(Math.max(0.001, voiceGain.gain.value), rel);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, rel + 0.2);
        osc.stop(rel + 0.22);
        sub.stop(rel + 0.22);
      });
    } else {
      // Soft atmospheric pad
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now);
      osc2.frequency.setValueAtTime(freq * 1.5, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, now);

      voiceGain.gain.setValueAtTime(0.001, now);
      voiceGain.gain.linearRampToValueAtTime(0.22, now + 0.22);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(voiceGain);
      osc1.start(now);
      osc2.start(now);

      stopCallbacks.push(() => {
        const rel = ctx.currentTime;
        voiceGain.gain.cancelScheduledValues(rel);
        voiceGain.gain.setValueAtTime(Math.max(0.001, voiceGain.gain.value), rel);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, rel + 0.55);
        osc1.stop(rel + 0.58);
        osc2.stop(rel + 0.58);
      });
    }

    this.activeNotes.set(noteId, () => {
      stopCallbacks.forEach((fn) => fn());
    });
  }

  public stopNote(noteId: string): void {
    const stopper = this.activeNotes.get(noteId);
    if (stopper) {
      stopper();
      this.activeNotes.delete(noteId);
    }
  }

  public triggerOneShot(padId: FoleyPadId): void {
    const ctx = this.ensureContext();
    const out = this.masterGain!;
    const now = ctx.currentTime;

    if (padId === 'impact') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.65);
      gain.gain.setValueAtTime(0.75, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.95);
      return;
    }

    if (padId === 'chime') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const start = now + idx * 0.065;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.18, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.3);
        osc.connect(gain);
        gain.connect(out);
        osc.start(start);
        osc.stop(start + 1.35);
      });
      return;
    }

    if (padId === 'typewriter') {
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.06, false);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400, now);
      bp.Q.value = 3.5;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.55, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      noise.connect(bp);
      bp.connect(gain);
      gain.connect(out);
      noise.start(now);
      noise.stop(now + 0.05);
      return;
    }

    if (padId === 'heartbeat') {
      [0, 0.24].forEach((offset, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + offset;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(i === 0 ? 78 : 66, start);
        osc.frequency.exponentialRampToValueAtTime(34, start + 0.14);
        gain.gain.setValueAtTime(i === 0 ? 0.55 : 0.42, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
        osc.connect(gain);
        gain.connect(out);
        osc.start(start);
        osc.stop(start + 0.2);
      });
      return;
    }

    if (padId === 'tapestop') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.55);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, now);
      lp.frequency.exponentialRampToValueAtTime(180, now + 0.55);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.62);
      return;
    }

    if (padId === 'gong') {
      [110, 165, 224, 338, 467].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.22 / (idx + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 2.65);
      });
    }
  }

  public toggleLoopPad(padId: FoleyPadId): boolean {
    if (this.activeLoops.has(padId)) {
      const stop = this.activeLoops.get(padId);
      stop?.();
      this.activeLoops.delete(padId);
      return false;
    }

    const ctx = this.ensureContext();
    const out = this.masterGain!;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.loop = true;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);

    let extraCleanup: (() => void) | null = null;

    if (padId === 'rain') {
      src.buffer = createNoiseBuffer(ctx, 4, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850;
      bp.Q.value = 0.65;
      gain.gain.linearRampToValueAtTime(0.32, now + 0.4);
      src.connect(bp);
      bp.connect(gain);
    } else if (padId === 'vinyl') {
      const buf = createNoiseBuffer(ctx, 3, false);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        d[i] = Math.random() > 0.996 ? (Math.random() * 2 - 1) * 0.75 : d[i] * 0.035;
      }
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1100;
      gain.gain.linearRampToValueAtTime(0.28, now + 0.25);
      src.connect(hp);
      hp.connect(gain);
    } else if (padId === 'campfire') {
      const buf = createNoiseBuffer(ctx, 3, true);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        if (Math.random() > 0.9975) {
          d[i] = (Math.random() * 2 - 1) * 0.9;
        }
      }
      src.buffer = buf;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1200;
      gain.gain.linearRampToValueAtTime(0.36, now + 0.35);
      src.connect(lp);
      lp.connect(gain);
    } else {
      // wind
      src.buffer = createNoiseBuffer(ctx, 4, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 420;
      bp.Q.value = 2.8;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.18;
      lfoGain.gain.value = 240;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);
      lfo.start(now);
      gain.gain.linearRampToValueAtTime(0.42, now + 0.5);
      src.connect(bp);
      bp.connect(gain);
      extraCleanup = () => {
        try {
          lfo.stop();
        } catch {
          // ignore
        }
      };
    }

    gain.connect(out);
    src.start(now);

    this.activeLoops.set(padId, () => {
      const rel = ctx.currentTime;
      gain.gain.cancelScheduledValues(rel);
      gain.gain.setValueAtTime(Math.max(0.001, gain.gain.value), rel);
      gain.gain.exponentialRampToValueAtTime(0.0001, rel + 0.25);
      setTimeout(() => {
        try {
          src.stop();
          extraCleanup?.();
          gain.disconnect();
        } catch {
          // ignore
        }
      }, 280);
    });

    return true;
  }

  public stopAllLoops(): void {
    this.activeLoops.forEach((stop) => stop());
    this.activeLoops.clear();
  }

  public playMetronomeClick(accent: boolean): void {
    const ctx = this.ensureContext();
    const out = this.masterGain!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1320 : 880, now);
    gain.gain.setValueAtTime(accent ? 0.28 : 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.06);
  }
}

export const synthEngine = new OfflineSynthEngine();

/**
 * Generates clean offline demo audio beds mathematically via OfflineAudioContext
 * so the studio has ready-to-mix tracks even on first offline launch.
 */
export async function generateOfflineDemoClipData(
  kind: 'chime-bed' | 'warm-drone'
): Promise<{
  audioData: ArrayBuffer;
  durationSec: number;
  sampleRate: number;
  channels: number;
  peaks: number[];
}> {
  const sampleRate = 44100;
  const durationSec = kind === 'chime-bed' ? 4.0 : 5.0;
  const offline = new OfflineAudioContext(2, Math.floor(sampleRate * durationSec), sampleRate);

  if (kind === 'chime-bed') {
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25];
    notes.forEach((freq, idx) => {
      const start = idx * 0.55;
      const osc = offline.createOscillator();
      const gain = offline.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.2, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, Math.min(durationSec - 0.05, start + 1.8));
      osc.connect(gain);
      gain.connect(offline.destination);
      osc.start(start);
      osc.stop(durationSec);
    });
  } else {
    [130.81, 196.0, 261.63].forEach((freq, idx) => {
      const osc = offline.createOscillator();
      const filter = offline.createBiquadFilter();
      const gain = offline.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, 0);
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      gain.gain.setValueAtTime(0.001, 0);
      gain.gain.linearRampToValueAtTime(0.16 / (idx + 1), 0.7);
      gain.gain.setValueAtTime(0.16 / (idx + 1), 3.6);
      gain.gain.exponentialRampToValueAtTime(0.001, durationSec - 0.05);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(offline.destination);
      osc.start(0);
      osc.stop(durationSec);
    });
  }

  const buffer = await offline.startRendering();
  const wavBlob = encodeWavBlob(buffer);
  const audioData = await wavBlob.arrayBuffer();
  const peaks = computeWaveformPeaks(buffer, 72);

  return {
    audioData,
    durationSec: buffer.duration,
    sampleRate: buffer.sampleRate,
    channels: buffer.numberOfChannels,
    peaks,
  };
}
