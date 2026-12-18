export type StudioTab = 'booth' | 'mixer' | 'soundboard' | 'library';

export type ReverbSpace = 'booth' | 'room' | 'hall' | 'plate';

export type VoicePresetId =
  | 'clean'
  | 'podcast'
  | 'radio'
  | 'cathedral'
  | 'cyber'
  | 'narrator'
  | 'lofi';

export interface VoiceFxSettings {
  presetId: VoicePresetId;
  eqLowDb: number; // -12 to +12
  eqMidDb: number; // -12 to +12
  eqHighDb: number; // -12 to +12
  compThresholdDb: number; // -40 to 0
  compRatio: number; // 1 to 12
  warmthDrive: number; // 0 to 100
  delayTimeMs: number; // 40 to 650
  delayFeedback: number; // 0 to 0.72
  delayMix: number; // 0 to 0.65
  reverbSpace: ReverbSpace;
  reverbMix: number; // 0 to 0.85
  pitchRate: number; // 0.65 to 1.45
}

export type ClipCategory = 'voice' | 'synth' | 'foley' | 'import';

export interface AudioClipRecord {
  id: string;
  name: string;
  category: ClipCategory;
  durationSec: number;
  sampleRate: number;
  channels: number;
  peaks: number[];
  createdAt: number;
  audioData: ArrayBuffer;
}

export interface MixerTrack {
  id: string;
  name: string;
  clipId: string | null;
  gainDb: number; // -36 to +6
  pan: number; // -1 to +1
  mute: boolean;
  solo: boolean;
  offsetSec: number; // 0 to 30
}

export type SynthPatchId = 'analog' | 'bell' | 'fm' | 'sub' | 'pad';

export type FoleyPadId =
  | 'rain'
  | 'vinyl'
  | 'campfire'
  | 'wind'
  | 'impact'
  | 'chime'
  | 'typewriter'
  | 'heartbeat'
  | 'tapestop'
  | 'gong';
