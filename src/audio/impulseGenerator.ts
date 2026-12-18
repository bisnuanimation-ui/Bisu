import type { ReverbSpace } from '../types/studio';

interface SpaceSpec {
  durationSec: number;
  decayRate: number;
  preDelaySec: number;
  highDampFreq: number;
}

const SPACE_SPECS: Record<ReverbSpace, SpaceSpec> = {
  booth: {
    durationSec: 0.42,
    decayRate: 5.2,
    preDelaySec: 0.004,
    highDampFreq: 4200,
  },
  room: {
    durationSec: 1.15,
    decayRate: 3.1,
    preDelaySec: 0.012,
    highDampFreq: 5600,
  },
  hall: {
    durationSec: 2.65,
    decayRate: 1.85,
    preDelaySec: 0.028,
    highDampFreq: 3800,
  },
  plate: {
    durationSec: 1.75,
    decayRate: 2.3,
    preDelaySec: 0.006,
    highDampFreq: 7200,
  },
};

/**
 * Generates a realistic stereo convolution impulse response mathematically
 * inside memory so reverb works 100% offline with zero external audio fetches.
 */
export function createImpulseResponse(
  ctx: BaseAudioContext,
  space: ReverbSpace
): AudioBuffer {
  const spec = SPACE_SPECS[space];
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * spec.durationSec));
  const preDelaySamples = Math.floor(sampleRate * spec.preDelaySec);
  const buffer = ctx.createBuffer(2, length, sampleRate);

  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  // Deterministic pseudo-random generator for reproducible acoustic tails
  let seedL = 1337;
  let seedR = 7331;
  const nextRand = (seed: number) => {
    const x = Math.sin(seed) * 10000;
    return (x - Math.floor(x)) * 2 - 1;
  };

  let lpL = 0;
  let lpR = 0;
  const rcAlpha = Math.min(0.95, (2 * Math.PI * spec.highDampFreq) / sampleRate);

  for (let i = preDelaySamples; i < length; i++) {
    const t = (i - preDelaySamples) / Math.max(1, length - preDelaySamples);
    const envelope = Math.pow(1 - t, spec.decayRate);

    seedL += 1.17;
    seedR += 1.31;
    const rawL = nextRand(seedL) * envelope;
    const rawR = nextRand(seedR) * envelope;

    lpL = lpL + rcAlpha * (rawL - lpL);
    lpR = lpR + rcAlpha * (rawR - lpR);

    left[i] = lpL * 0.65;
    right[i] = lpR * 0.65;
  }

  // Add subtle early reflections for spatial realism
  const earlyTaps = [0.009, 0.017, 0.029, 0.043];
  earlyTaps.forEach((sec, idx) => {
    const pos = Math.floor(sec * sampleRate) + preDelaySamples;
    if (pos < length) {
      const amp = 0.25 / (idx + 1);
      left[pos] += amp;
      right[Math.min(length - 1, pos + 14)] += amp * 0.9;
    }
  });

  return buffer;
}
