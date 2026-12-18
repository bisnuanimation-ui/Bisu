import type { AudioClipRecord, MixerTrack, VoiceFxSettings } from '../types/studio';
import { createFxChain } from './voiceEffects';

/**
 * Downsamples an AudioBuffer into normalized 0..1 peak bars for canvas/SVG waveforms.
 */
export function computeWaveformPeaks(buffer: AudioBuffer, barCount = 72): number[] {
  const channel = buffer.getChannelData(0);
  const totalSamples = channel.length;
  if (totalSamples === 0) return Array(barCount).fill(0.05);

  const blockSize = Math.max(1, Math.floor(totalSamples / barCount));
  const peaks: number[] = [];

  for (let i = 0; i < barCount; i++) {
    const start = i * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    let maxAmp = 0;
    for (let j = start; j < end; j++) {
      const val = Math.abs(channel[j]);
      if (val > maxAmp) maxAmp = val;
    }
    peaks.push(Math.max(0.04, Math.min(1, maxAmp)));
  }

  return peaks;
}

/**
 * Encodes an AudioBuffer into a standard 16-bit PCM Stereo/Mono WAV Blob completely offline.
 */
export function encodeWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = numFrames * blockAlign;
  const totalLength = 44 + dataByteLength;

  const arrayBuffer = new ArrayBuffer(totalLength);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, totalLength - 8, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16 bits/sample
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export function dbToGain(db: number): number {
  if (db <= -36) return 0;
  return Math.pow(10, db / 20);
}

/**
 * Renders a single audio clip through the DSP effects chain offline and returns a mastered WAV Blob.
 */
export async function renderSingleClipWav(
  audioData: ArrayBuffer,
  fx: VoiceFxSettings
): Promise<Blob> {
  const tempCtx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await tempCtx.decodeAudioData(audioData.slice(0));
  } finally {
    await tempCtx.close();
  }

  const rate = Math.max(0.5, Math.min(2, fx.pitchRate || 1));
  const tailSec = fx.reverbMix > 0.02 || fx.delayMix > 0.02 ? 2.4 : 0.25;
  const totalSec = decoded.duration / rate + tailSec;
  const sampleRate = decoded.sampleRate || 44100;
  const length = Math.max(1, Math.ceil(totalSec * sampleRate));

  const offlineCtx = new OfflineAudioContext(2, length, sampleRate);
  const fxChain = createFxChain(offlineCtx, fx);

  const limiter = offlineCtx.createDynamicsCompressor();
  limiter.threshold.value = -1.2;
  limiter.ratio.value = 12;

  const src = offlineCtx.createBufferSource();
  src.buffer = decoded;
  src.playbackRate.value = rate;

  src.connect(fxChain.input);
  fxChain.output.connect(limiter);
  limiter.connect(offlineCtx.destination);
  src.start(0);

  const rendered = await offlineCtx.startRendering();
  return encodeWavBlob(rendered);
}

/**
 * Renders all active multi-track lanes with gain, pan, offset, mute/solo, and master FX into a stereo WAV Blob.
 */
export async function renderMultiTrackMixWav(
  tracks: MixerTrack[],
  clips: AudioClipRecord[],
  fx: VoiceFxSettings
): Promise<Blob> {
  const clipMap = new Map(clips.map((c) => [c.id, c]));
  const hasSolo = tracks.some((t) => t.solo && t.clipId);
  const audibleTracks = tracks.filter((t) => {
    if (!t.clipId || !clipMap.has(t.clipId)) return false;
    if (hasSolo) return t.solo;
    return !t.mute;
  });

  if (audibleTracks.length === 0) {
    throw new Error('No audible clips assigned to mixer tracks.');
  }

  const tempCtx = new AudioContext();
  const decodedBuffers = new Map<string, AudioBuffer>();
  try {
    for (const track of audibleTracks) {
      if (track.clipId && !decodedBuffers.has(track.clipId)) {
        const rec = clipMap.get(track.clipId);
        if (rec) {
          const buf = await tempCtx.decodeAudioData(rec.audioData.slice(0));
          decodedBuffers.set(track.clipId, buf);
        }
      }
    }
  } finally {
    await tempCtx.close();
  }

  const sampleRate = 44100;
  let maxEndSec = 1;
  for (const track of audibleTracks) {
    const buf = track.clipId ? decodedBuffers.get(track.clipId) : undefined;
    if (buf) {
      const rate = track.id === 'track-1' ? fx.pitchRate : 1;
      const end = track.offsetSec + buf.duration / rate;
      if (end > maxEndSec) maxEndSec = end;
    }
  }

  const tailSec = fx.reverbMix > 0.02 || fx.delayMix > 0.02 ? 2.6 : 0.4;
  const totalFrames = Math.ceil((maxEndSec + tailSec) * sampleRate);

  const offlineCtx = new OfflineAudioContext(2, totalFrames, sampleRate);
  const masterBus = offlineCtx.createGain();
  const fxChain = createFxChain(offlineCtx, fx);

  const limiter = offlineCtx.createDynamicsCompressor();
  limiter.threshold.value = -1;
  limiter.ratio.value = 14;

  masterBus.connect(fxChain.input);
  fxChain.output.connect(limiter);
  limiter.connect(offlineCtx.destination);

  for (const track of audibleTracks) {
    const buf = track.clipId ? decodedBuffers.get(track.clipId) : undefined;
    if (!buf) continue;

    const src = offlineCtx.createBufferSource();
    src.buffer = buf;
    if (track.id === 'track-1') {
      src.playbackRate.value = fx.pitchRate;
    }

    const gainNode = offlineCtx.createGain();
    gainNode.gain.value = dbToGain(track.gainDb);

    const panNode = offlineCtx.createStereoPanner();
    panNode.pan.value = Math.max(-1, Math.min(1, track.pan));

    src.connect(gainNode);
    gainNode.connect(panNode);
    panNode.connect(masterBus);

    src.start(Math.max(0, track.offsetSec));
  }

  const rendered = await offlineCtx.startRendering();
  return encodeWavBlob(rendered);
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
