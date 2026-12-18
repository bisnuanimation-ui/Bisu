import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Mic,
  Play,
  Sliders,
  Square,
  Upload,
} from 'lucide-react';
import type { AudioClipRecord, VoiceFxSettings } from '../types/studio';
import { VOICE_PRESETS } from '../audio/voiceEffects';
import { formatTimecode } from '../audio/studioPlayback';
import {
  computeWaveformPeaks,
  encodeWavBlob,
  renderSingleClipWav,
  triggerFileDownload,
} from '../audio/wavExporter';
import { WaveformVisualizer } from './WaveformVisualizer';

interface VoiceBoothViewProps {
  selectedClip: AudioClipRecord | null;
  clips: AudioClipRecord[];
  fx: VoiceFxSettings;
  isPlaying: boolean;
  playProgressRatio: number;
  playElapsedSec: number;
  analyser: AnalyserNode | null;
  onSelectClip: (clipId: string) => void;
  onPlayClip: (clip: AudioClipRecord) => void;
  onStopPlayback: () => void;
  onUpdateFx: (next: VoiceFxSettings) => void;
  onClipCreated: (clip: AudioClipRecord) => Promise<void>;
  onAssignToLeadTrack: (clipId: string) => void;
}

export const VoiceBoothView: React.FC<VoiceBoothViewProps> = ({
  selectedClip,
  clips,
  fx,
  isPlaying,
  playProgressRatio,
  playElapsedSec,
  analyser,
  onSelectClip,
  onPlayClip,
  onStopPlayback,
  onUpdateFx,
  onClipCreated,
  onAssignToLeadTrack,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [monitorInput, setMonitorInput] = useState(false);
  const [exportingClip, setExportingClip] = useState(false);
  const [takeName, setTakeName] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recCtxRef = useRef<AudioContext | null>(null);
  const recAnalyserRef = useRef<AnalyserNode | null>(null);
  const monitorGainRef = useRef<GainNode | null>(null);
  const recChunksRef = useRef<BlobPart[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (monitorGainRef.current && recCtxRef.current) {
      monitorGainRef.current.gain.setTargetAtTime(
        monitorInput ? 0.7 : 0,
        recCtxRef.current.currentTime,
        0.02
      );
    }
  }, [monitorInput]);

  useEffect(() => {
    return () => {
      if (recTimerRef.current !== null) window.clearInterval(recTimerRef.current);
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (recCtxRef.current && recCtxRef.current.state !== 'closed') {
        void recCtxRef.current.close();
      }
    };
  }, []);

  const startRecording = async () => {
    setMicError(null);
    onStopPlayback();

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone API is unavailable in this browser context.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
      });
      mediaStreamRef.current = stream;

      const recCtx = new AudioContext();
      recCtxRef.current = recCtx;
      const source = recCtx.createMediaStreamSource(stream);
      const recAnalyser = recCtx.createAnalyser();
      recAnalyser.fftSize = 1024;
      recAnalyserRef.current = recAnalyser;

      const monGain = recCtx.createGain();
      monGain.gain.value = monitorInput ? 0.7 : 0;
      monitorGainRef.current = monGain;

      source.connect(recAnalyser);
      source.connect(monGain);
      monGain.connect(recCtx.destination);

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recChunksRef.current = [];
      recorder.ondataavailable = (evt) => {
        if (evt.data.size > 0) {
          recChunksRef.current.push(evt.data);
        }
      };

      recorder.onstop = async () => {
        const rawBlob = new Blob(recChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });

        try {
          const arrayBuf = await rawBlob.arrayBuffer();
          const decodeCtx = new AudioContext();
          let decoded: AudioBuffer;
          try {
            decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
          } finally {
            await decodeCtx.close();
          }

          // Convert recording immediately to lossless PCM WAV for 100% offline DSP compatibility
          const wavBlob = encodeWavBlob(decoded);
          const wavBuffer = await wavBlob.arrayBuffer();
          const peaks = computeWaveformPeaks(decoded, 72);

          const label =
            takeName.trim() ||
            `Voice Take ${new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}`;

          const record: AudioClipRecord = {
            id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: label,
            category: 'voice',
            durationSec: decoded.duration,
            sampleRate: decoded.sampleRate,
            channels: decoded.numberOfChannels,
            peaks,
            createdAt: Date.now(),
            audioData: wavBuffer,
          };

          await onClipCreated(record);
          onAssignToLeadTrack(record.id);
          setTakeName('');
        } catch (err) {
          setMicError(
            err instanceof Error ? err.message : 'Failed to decode recorded audio.'
          );
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(100);
      setIsRecording(true);
      setRecordSeconds(0);

      const startedAt = Date.now();
      recTimerRef.current = window.setInterval(() => {
        setRecordSeconds((Date.now() - startedAt) / 1000);
      }, 60);
    } catch (err) {
      setMicError(
        err instanceof Error
          ? err.message
          : 'Microphone permission denied or device unavailable.'
      );
    }
  };

  const stopRecording = () => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;

    if (recCtxRef.current && recCtxRef.current.state !== 'closed') {
      void recCtxRef.current.close();
      recCtxRef.current = null;
    }
    recAnalyserRef.current = null;
    setIsRecording(false);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMicError(null);

    try {
      const buf = await file.arrayBuffer();
      const ctx = new AudioContext();
      let decoded: AudioBuffer;
      try {
        decoded = await ctx.decodeAudioData(buf.slice(0));
      } finally {
        await ctx.close();
      }

      const wavBlob = encodeWavBlob(decoded);
      const wavBuffer = await wavBlob.arrayBuffer();
      const peaks = computeWaveformPeaks(decoded, 72);

      const clip: AudioClipRecord = {
        id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Imported Audio',
        category: 'import',
        durationSec: decoded.duration,
        sampleRate: decoded.sampleRate,
        channels: decoded.numberOfChannels,
        peaks,
        createdAt: Date.now(),
        audioData: wavBuffer,
      };

      await onClipCreated(clip);
    } catch {
      setMicError('Could not decode audio file. Please choose WAV, MP3, OGG, or M4A.');
    }
  };

  const handleExportActiveClip = async () => {
    if (!selectedClip) return;
    setExportingClip(true);
    try {
      const wav = await renderSingleClipWav(selectedClip.audioData, fx);
      const slug = selectedClip.name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
      triggerFileDownload(wav, `${slug || 'chromatale-take'}-${fx.presetId}.wav`);
    } finally {
      setExportingClip(false);
    }
  };

  const displayTime = isRecording
    ? formatTimecode(recordSeconds)
    : isPlaying
      ? formatTimecode(playElapsedSec)
      : formatTimecode(selectedClip?.durationSec ?? 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5 items-start">
      {/* Left: Hardware Booth Console & Waveform Display */}
      <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-bold text-white tracking-tight">
              Voice Capture &amp; Booth
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Offline PCM capture · Live DSP preview · Instant WAV bounce
            </p>
          </div>

          <div className="px-3.5 py-2 rounded-lg bg-[#060911] border border-slate-800 font-mono tabular-nums text-lg font-bold text-emerald-400 tracking-wider">
            {displayTime}
          </div>
        </div>

        {/* Live Waveform / Oscilloscope */}
        <WaveformVisualizer
          analyser={isRecording ? recAnalyserRef.current : analyser}
          active={isRecording || isPlaying}
          mode={isRecording ? 'record' : isPlaying ? 'play' : 'idle'}
          staticPeaks={selectedClip?.peaks}
          progressRatio={isPlaying ? playProgressRatio : 0}
        />

        {/* Take Name & Primary Transport Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <input
            type="text"
            value={takeName}
            onChange={(e) => setTakeName(e.target.value)}
            placeholder="Next take name (optional)..."
            aria-label="Take name"
            className="flex-1 h-11 px-3.5 rounded-lg bg-[#090D16] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />

          <div className="flex items-center gap-2 shrink-0">
            {isRecording ? (
              <button
                type="button"
                onClick={stopRecording}
                className="h-11 px-5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>Stop Recording</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startRecording()}
                className="h-11 px-5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
                <span>Record Voice</span>
              </button>
            )}

            {isPlaying ? (
              <button
                type="button"
                onClick={onStopPlayback}
                className="h-11 px-4 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs font-semibold hover:bg-slate-700 transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!selectedClip || isRecording}
                onClick={() => selectedClip && onPlayClip(selectedClip)}
                className="h-11 px-4 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 disabled:opacity-40 transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Play FX</span>
              </button>
            )}
          </div>
        </div>

        {/* Secondary Booth Utilities */}
        <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={monitorInput}
                onChange={(e) => setMonitorInput(e.target.checked)}
                className="w-4 h-4 rounded border-slate-700 bg-slate-900 accent-emerald-500 cursor-pointer"
              />
              <span>Headphone Monitor</span>
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-3 rounded-md border border-slate-700 bg-[#090D16] text-xs font-medium text-slate-200 hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Import Audio</span>
            </button>
          </div>

          <button
            type="button"
            disabled={!selectedClip || exportingClip}
            onClick={() => void handleExportActiveClip()}
            className="h-9 px-3.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{exportingClip ? 'Rendering...' : 'Download Processed WAV'}</span>
          </button>
        </div>

        {micError && (
          <p role="alert" className="text-xs text-amber-300 bg-amber-950/50 border border-amber-800/60 rounded-lg px-3 py-2">
            {micError}
          </p>
        )}

        {/* Active Take Selector Strip */}
        <div className="pt-3 border-t border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-400">Active Booth Take</span>
            <span className="font-mono tabular-nums text-slate-500">
              {clips.length} local clips in IndexedDB
            </span>
          </div>
          {clips.length === 0 ? (
            <p className="text-xs text-slate-500">
              No clips saved yet. Hit Record Voice or Import Audio above.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
              {clips.slice(0, 8).map((clip) => {
                const active = selectedClip?.id === clip.id;
                return (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={() => onSelectClip(clip.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      active
                        ? 'bg-emerald-500/10 border-emerald-500/60 text-white'
                        : 'bg-[#090D16] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="text-xs font-medium truncate">{clip.name}</span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                      {clip.durationSec.toFixed(1)}s
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Right: Instant Voice Character Presets & Pitch/Space Quick Panel */}
      <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-white">Voice Character Presets</h2>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {fx.pitchRate.toFixed(2)}x
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {VOICE_PRESETS.map((preset) => {
            const active = fx.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onUpdateFx({ ...preset.settings })}
                className={`min-h-[46px] px-3.5 py-2 rounded-lg border text-left transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                  active
                    ? 'bg-emerald-500/12 border-emerald-500/70 text-white'
                    : 'bg-[#090D16] border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{preset.label}</div>
                  <div className="text-[11px] text-slate-400 truncate">{preset.tagline}</div>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                  {preset.settings.reverbSpace}
                </span>
              </button>
            );
          })}
        </div>

        {/* Quick Live Tone Controls */}
        <div className="pt-3 border-t border-slate-800 space-y-3">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-300">Voice Pitch / Speed</span>
              <span className="font-mono tabular-nums text-emerald-400">
                {fx.pitchRate.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.65}
              max={1.45}
              step={0.01}
              value={fx.pitchRate}
              onChange={(e) => onUpdateFx({ ...fx, pitchRate: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-300">Reverb Mix</span>
              <span className="font-mono tabular-nums text-emerald-400">
                {Math.round(fx.reverbMix * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.85}
              step={0.01}
              value={fx.reverbMix}
              onChange={(e) => onUpdateFx({ ...fx, reverbMix: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-300">Echo Mix</span>
              <span className="font-mono tabular-nums text-emerald-400">
                {Math.round(fx.delayMix * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.65}
              step={0.01}
              value={fx.delayMix}
              onChange={(e) => onUpdateFx({ ...fx, delayMix: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>
        </div>
      </section>
    </div>
  );
};
