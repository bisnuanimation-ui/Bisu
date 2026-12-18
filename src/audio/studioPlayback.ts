import type { AudioClipRecord, MixerTrack, VoiceFxSettings } from '../types/studio';
import { createFxChain, type FxChainHandle } from './voiceEffects';
import { dbToGain } from './wavExporter';

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const centis = Math.floor((safe % 1) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export class StudioTransportEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private fxChain: FxChainHandle | null = null;
  private activeSources: AudioBufferSourceNode[] = [];
  private isPlaying = false;
  private playStartCtxTime = 0;
  private playDuration = 0;
  private onEndedCallback: (() => void) | null = null;
  private endTimer: number | null = null;

  public ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioContext();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.82;
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getPlayingState(): boolean {
    return this.isPlaying;
  }

  public getElapsedSec(): number {
    if (!this.isPlaying || !this.ctx) return 0;
    return Math.min(this.playDuration, Math.max(0, this.ctx.currentTime - this.playStartCtxTime));
  }

  public getTotalDurationSec(): number {
    return this.playDuration;
  }

  public updateLiveFx(fx: VoiceFxSettings): void {
    if (this.fxChain) {
      this.fxChain.update(fx);
    }
    // Live pitchRate update on primary voice source if playing
    if (this.activeSources[0] && this.ctx) {
      try {
        this.activeSources[0].playbackRate.setTargetAtTime(
          Math.max(0.5, Math.min(2, fx.pitchRate)),
          this.ctx.currentTime,
          0.02
        );
      } catch {
        // ignore
      }
    }
  }

  public stop(): void {
    if (this.endTimer !== null) {
      window.clearTimeout(this.endTimer);
      this.endTimer = null;
    }
    this.activeSources.forEach((src) => {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    });
    this.activeSources = [];
    if (this.fxChain) {
      this.fxChain.disconnect();
      this.fxChain = null;
    }
    this.isPlaying = false;
    this.playDuration = 0;
  }

  public async playSingleClip(
    clip: AudioClipRecord,
    fx: VoiceFxSettings,
    onEnded?: () => void
  ): Promise<void> {
    this.stop();
    const ctx = this.ensureContext();
    const decoded = await ctx.decodeAudioData(clip.audioData.slice(0));

    this.fxChain = createFxChain(ctx, fx);
    this.fxChain.output.connect(this.analyser!);

    const src = ctx.createBufferSource();
    src.buffer = decoded;
    src.playbackRate.value = Math.max(0.5, Math.min(2, fx.pitchRate || 1));
    src.connect(this.fxChain.input);

    const effectiveDur = decoded.duration / src.playbackRate.value;
    this.playStartCtxTime = ctx.currentTime;
    this.playDuration = effectiveDur;
    this.isPlaying = true;
    this.onEndedCallback = onEnded ?? null;

    src.start(0);
    this.activeSources.push(src);

    this.endTimer = window.setTimeout(() => {
      this.stop();
      this.onEndedCallback?.();
    }, Math.ceil((effectiveDur + 0.15) * 1000));
  }

  public async playMultiTrackMix(
    tracks: MixerTrack[],
    clips: AudioClipRecord[],
    fx: VoiceFxSettings,
    onEnded?: () => void
  ): Promise<void> {
    this.stop();
    const ctx = this.ensureContext();
    const clipMap = new Map(clips.map((c) => [c.id, c]));
    const hasSolo = tracks.some((t) => t.solo && t.clipId);
    const audible = tracks.filter((t) => {
      if (!t.clipId || !clipMap.has(t.clipId)) return false;
      if (hasSolo) return t.solo;
      return !t.mute;
    });

    if (audible.length === 0) {
      throw new Error('Assign at least one unmuted clip to a mixer track.');
    }

    const decodedMap = new Map<string, AudioBuffer>();
    for (const track of audible) {
      if (track.clipId && !decodedMap.has(track.clipId)) {
        const rec = clipMap.get(track.clipId)!;
        const buf = await ctx.decodeAudioData(rec.audioData.slice(0));
        decodedMap.set(track.clipId, buf);
      }
    }

    this.fxChain = createFxChain(ctx, fx);
    this.fxChain.output.connect(this.analyser!);

    const masterDryBus = ctx.createGain();
    masterDryBus.connect(this.analyser!);

    let maxEnd = 0;
    const now = ctx.currentTime + 0.03;

    for (const track of audible) {
      const buf = track.clipId ? decodedMap.get(track.clipId) : undefined;
      if (!buf) continue;

      const src = ctx.createBufferSource();
      src.buffer = buf;
      const rate = track.id === 'track-1' ? Math.max(0.5, Math.min(2, fx.pitchRate || 1)) : 1;
      src.playbackRate.value = rate;

      const gain = ctx.createGain();
      gain.gain.value = dbToGain(track.gainDb);

      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-1, Math.min(1, track.pan));

      src.connect(gain);
      gain.connect(pan);

      // Primary voice track routes through full Voice FX chain; backing tracks route cleanly
      if (track.id === 'track-1') {
        pan.connect(this.fxChain.input);
      } else {
        pan.connect(masterDryBus);
      }

      const startAt = now + Math.max(0, track.offsetSec);
      src.start(startAt);
      this.activeSources.push(src);

      const trackEnd = track.offsetSec + buf.duration / rate;
      if (trackEnd > maxEnd) maxEnd = trackEnd;
    }

    this.playStartCtxTime = now;
    this.playDuration = maxEnd;
    this.isPlaying = true;
    this.onEndedCallback = onEnded ?? null;

    this.endTimer = window.setTimeout(() => {
      this.stop();
      this.onEndedCallback?.();
    }, Math.ceil((maxEnd + 0.35) * 1000));
  }
}

export const studioTransport = new StudioTransportEngine();
