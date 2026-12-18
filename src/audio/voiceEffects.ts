import type { VoiceFxSettings, VoicePresetId } from '../types/studio';
import { createImpulseResponse } from './impulseGenerator';

export interface VoicePresetDefinition {
  id: VoicePresetId;
  label: string;
  tagline: string;
  settings: VoiceFxSettings;
}

export const DEFAULT_FX_SETTINGS: VoiceFxSettings = {
  presetId: 'podcast',
  eqLowDb: 2.5,
  eqMidDb: 1.5,
  eqHighDb: 3,
  compThresholdDb: -20,
  compRatio: 4,
  warmthDrive: 18,
  delayTimeMs: 180,
  delayFeedback: 0.2,
  delayMix: 0,
  reverbSpace: 'booth',
  reverbMix: 0.12,
  pitchRate: 1,
};

export const VOICE_PRESETS: VoicePresetDefinition[] = [
  {
    id: 'clean',
    label: 'Clean Studio',
    tagline: 'Transparent flat capture',
    settings: {
      presetId: 'clean',
      eqLowDb: 0,
      eqMidDb: 0,
      eqHighDb: 1,
      compThresholdDb: -16,
      compRatio: 2.5,
      warmthDrive: 0,
      delayTimeMs: 180,
      delayFeedback: 0.15,
      delayMix: 0,
      reverbSpace: 'booth',
      reverbMix: 0.04,
      pitchRate: 1,
    },
  },
  {
    id: 'podcast',
    label: 'Warm Podcast',
    tagline: 'Broadcast chest & air presence',
    settings: DEFAULT_FX_SETTINGS,
  },
  {
    id: 'narrator',
    label: 'Deep Narrator',
    tagline: 'Rich low-end cinema voice',
    settings: {
      presetId: 'narrator',
      eqLowDb: 5.5,
      eqMidDb: -1.5,
      eqHighDb: 2,
      compThresholdDb: -24,
      compRatio: 5,
      warmthDrive: 32,
      delayTimeMs: 220,
      delayFeedback: 0.18,
      delayMix: 0.06,
      reverbSpace: 'room',
      reverbMix: 0.18,
      pitchRate: 0.91,
    },
  },
  {
    id: 'radio',
    label: 'Vintage Radio',
    tagline: 'Focused midrange analog grit',
    settings: {
      presetId: 'radio',
      eqLowDb: -9,
      eqMidDb: 6.5,
      eqHighDb: -6,
      compThresholdDb: -28,
      compRatio: 7.5,
      warmthDrive: 58,
      delayTimeMs: 120,
      delayFeedback: 0.12,
      delayMix: 0.04,
      reverbSpace: 'plate',
      reverbMix: 0.1,
      pitchRate: 1,
    },
  },
  {
    id: 'cathedral',
    label: 'Cathedral Tale',
    tagline: 'Lush storytelling hall tail',
    settings: {
      presetId: 'cathedral',
      eqLowDb: 1,
      eqMidDb: 1,
      eqHighDb: 3.5,
      compThresholdDb: -18,
      compRatio: 3.5,
      warmthDrive: 12,
      delayTimeMs: 310,
      delayFeedback: 0.34,
      delayMix: 0.24,
      reverbSpace: 'hall',
      reverbMix: 0.56,
      pitchRate: 1,
    },
  },
  {
    id: 'cyber',
    label: 'Cyber Vox',
    tagline: 'Tight slapback metallic character',
    settings: {
      presetId: 'cyber',
      eqLowDb: -3,
      eqMidDb: 5,
      eqHighDb: 7,
      compThresholdDb: -30,
      compRatio: 9,
      warmthDrive: 68,
      delayTimeMs: 62,
      delayFeedback: 0.48,
      delayMix: 0.38,
      reverbSpace: 'plate',
      reverbMix: 0.22,
      pitchRate: 1.12,
    },
  },
  {
    id: 'lofi',
    label: 'Lo-Fi Tape',
    tagline: 'Soft dusty cassette warmth',
    settings: {
      presetId: 'lofi',
      eqLowDb: 3,
      eqMidDb: 1.5,
      eqHighDb: -8,
      compThresholdDb: -22,
      compRatio: 4.5,
      warmthDrive: 44,
      delayTimeMs: 260,
      delayFeedback: 0.26,
      delayMix: 0.18,
      reverbSpace: 'room',
      reverbMix: 0.28,
      pitchRate: 0.96,
    },
  },
];

function makeSaturationCurve(driveAmount: number): Float32Array<ArrayBuffer> {
  const samples = 2048;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const k = Math.max(0.01, (driveAmount / 100) * 35);
  const deg = Math.PI / 180;

  if (driveAmount <= 0.5) {
    for (let i = 0; i < samples; i++) {
      curve[i] = (i * 2) / samples - 1;
    }
    return curve;
  }

  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

export interface FxChainHandle {
  input: AudioNode;
  output: AudioNode;
  update: (next: VoiceFxSettings) => void;
  disconnect: () => void;
}

/**
 * Builds the complete real-time or offline Web Audio DSP chain:
 * Input -> 3-Band EQ -> Tube Warmth -> Dynamics Compressor -> Dry + Echo/Delay + Convolution Reverb -> Output.
 */
export function createFxChain(
  ctx: BaseAudioContext,
  initial: VoiceFxSettings
): FxChainHandle {
  const input = ctx.createGain();
  const output = ctx.createGain();

  const eqLow = ctx.createBiquadFilter();
  eqLow.type = 'lowshelf';
  eqLow.frequency.value = 120;

  const eqMid = ctx.createBiquadFilter();
  eqMid.type = 'peaking';
  eqMid.frequency.value = 1200;
  eqMid.Q.value = 1.1;

  const eqHigh = ctx.createBiquadFilter();
  eqHigh.type = 'highshelf';
  eqHigh.frequency.value = 6500;

  const shaper = ctx.createWaveShaper();
  shaper.oversample = '2x';

  const compressor = ctx.createDynamicsCompressor();
  compressor.knee.value = 18;
  compressor.attack.value = 0.005;
  compressor.release.value = 0.14;

  const dryGain = ctx.createGain();

  const delayNode = ctx.createDelay(1.0);
  const delayFeedback = ctx.createGain();
  const delayTone = ctx.createBiquadFilter();
  delayTone.type = 'lowpass';
  delayTone.frequency.value = 3600;
  const delayWet = ctx.createGain();

  const convolver = ctx.createConvolver();
  const reverbWet = ctx.createGain();

  let currentSpace = initial.reverbSpace;
  convolver.buffer = createImpulseResponse(ctx, currentSpace);

  // Serial tone & dynamics core
  input.connect(eqLow);
  eqLow.connect(eqMid);
  eqMid.connect(eqHigh);
  eqHigh.connect(shaper);
  shaper.connect(compressor);

  // Parallel Dry / Delay / Reverb routing
  compressor.connect(dryGain);
  dryGain.connect(output);

  compressor.connect(delayNode);
  delayNode.connect(delayTone);
  delayTone.connect(delayFeedback);
  delayFeedback.connect(delayNode);
  delayTone.connect(delayWet);
  delayWet.connect(output);

  compressor.connect(convolver);
  convolver.connect(reverbWet);
  reverbWet.connect(output);

  const applySettings = (fx: VoiceFxSettings) => {
    const now = ctx.currentTime;
    eqLow.gain.setTargetAtTime(fx.eqLowDb, now, 0.015);
    eqMid.gain.setTargetAtTime(fx.eqMidDb, now, 0.015);
    eqHigh.gain.setTargetAtTime(fx.eqHighDb, now, 0.015);

    shaper.curve = makeSaturationCurve(fx.warmthDrive);

    compressor.threshold.setTargetAtTime(fx.compThresholdDb, now, 0.015);
    compressor.ratio.setTargetAtTime(fx.compRatio, now, 0.015);

    delayNode.delayTime.setTargetAtTime(
      Math.min(0.95, Math.max(0.02, fx.delayTimeMs / 1000)),
      now,
      0.02
    );
    delayFeedback.gain.setTargetAtTime(
      Math.min(0.75, Math.max(0, fx.delayFeedback)),
      now,
      0.02
    );
    delayWet.gain.setTargetAtTime(fx.delayMix, now, 0.02);

    if (fx.reverbSpace !== currentSpace) {
      currentSpace = fx.reverbSpace;
      convolver.buffer = createImpulseResponse(ctx, currentSpace);
    }
    reverbWet.gain.setTargetAtTime(fx.reverbMix, now, 0.02);

    const dryLevel = Math.max(0.35, 1 - fx.reverbMix * 0.35);
    dryGain.gain.setTargetAtTime(dryLevel, now, 0.02);
  };

  applySettings(initial);

  return {
    input,
    output,
    update: applySettings,
    disconnect: () => {
      try {
        input.disconnect();
        eqLow.disconnect();
        eqMid.disconnect();
        eqHigh.disconnect();
        shaper.disconnect();
        compressor.disconnect();
        dryGain.disconnect();
        delayNode.disconnect();
        delayTone.disconnect();
        delayFeedback.disconnect();
        delayWet.disconnect();
        convolver.disconnect();
        reverbWet.disconnect();
        output.disconnect();
      } catch {
        // Ignore already disconnected nodes
      }
    },
  };
}
