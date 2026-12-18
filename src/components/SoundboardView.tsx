import React, { useEffect, useRef, useState } from 'react';
import { Disc, Minus, Plus, Square, VolumeX } from 'lucide-react';
import {
  FOLEY_PADS,
  KEYBOARD_NOTES,
  SYNTH_PATCHES,
  synthEngine,
} from '../audio/synthEngine';
import type { AudioClipRecord, FoleyPadId, SynthPatchId } from '../types/studio';
import { computeWaveformPeaks, encodeWavBlob } from '../audio/wavExporter';

interface SoundboardViewProps {
  onClipCreated: (clip: AudioClipRecord) => Promise<void>;
}

export const SoundboardView: React.FC<SoundboardViewProps> = ({ onClipCreated }) => {
  const [patch, setPatch] = useState<SynthPatchId>('analog');
  const [octaveShift, setOctaveShift] = useState(0);
  const [pressedNotes, setPressedNotes] = useState<Set<string>>(() => new Set());
  const [activeLoops, setActiveLoops] = useState<Set<FoleyPadId>>(() => new Set());

  const [bpm, setBpm] = useState(110);
  const [metronomeOn, setMetronomeOn] = useState(false);

  const [isRecordingSynth, setIsRecordingSynth] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const metroBeatRef = useRef(0);

  // Clean up loops & metronome on unmount
  useEffect(() => {
    return () => {
      synthEngine.stopAllLoops();
    };
  }, []);

  // Metronome scheduler
  useEffect(() => {
    if (!metronomeOn) return;
    metroBeatRef.current = 0;
    synthEngine.playMetronomeClick(true);
    const intervalMs = Math.round((60 / bpm) * 1000);
    const id = window.setInterval(() => {
      metroBeatRef.current = (metroBeatRef.current + 1) % 4;
      synthEngine.playMetronomeClick(metroBeatRef.current === 0);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [metronomeOn, bpm]);

  // Computer keyboard shortcuts for playing synth notes
  useEffect(() => {
    const keyMap = new Map(
      KEYBOARD_NOTES.map((n) => [n.keyHint.toLowerCase(), n])
    );

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const match = keyMap.get(e.key.toLowerCase());
      if (match) {
        synthEngine.startNote(match.note, match.freq, octaveShift, patch);
        setPressedNotes((prev) => new Set(prev).add(match.note));
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const match = keyMap.get(e.key.toLowerCase());
      if (match) {
        synthEngine.stopNote(match.note);
        setPressedNotes((prev) => {
          const next = new Set(prev);
          next.delete(match.note);
          return next;
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [octaveShift, patch]);

  const handleNoteDown = (note: string, freq: number) => {
    synthEngine.startNote(note, freq, octaveShift, patch);
    setPressedNotes((prev) => new Set(prev).add(note));
  };

  const handleNoteUp = (note: string) => {
    synthEngine.stopNote(note);
    setPressedNotes((prev) => {
      const next = new Set(prev);
      next.delete(note);
      return next;
    });
  };

  const handlePadTrigger = (padId: FoleyPadId, mode: 'loop' | 'oneshot') => {
    if (mode === 'oneshot') {
      synthEngine.triggerOneShot(padId);
      return;
    }
    const isNowActive = synthEngine.toggleLoopPad(padId);
    setActiveLoops((prev) => {
      const next = new Set(prev);
      if (isNowActive) next.add(padId);
      else next.delete(padId);
      return next;
    });
  };

  const handleStopAllLoops = () => {
    synthEngine.stopAllLoops();
    setActiveLoops(new Set());
  };

  const toggleRecordSynth = () => {
    setRecError(null);
    if (isRecordingSynth) {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      setIsRecordingSynth(false);
      return;
    }

    try {
      const stream = synthEngine.getOutputStream();
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (evt) => {
        if (evt.data.size > 0) chunksRef.current.push(evt.data);
      };
      recorder.onstop = async () => {
        try {
          const rawBlob = new Blob(chunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          const buf = await rawBlob.arrayBuffer();
          const ctx = new AudioContext();
          let decoded: AudioBuffer;
          try {
            decoded = await ctx.decodeAudioData(buf.slice(0));
          } finally {
            await ctx.close();
          }

          const wavBlob = encodeWavBlob(decoded);
          const wavBuf = await wavBlob.arrayBuffer();
          const clip: AudioClipRecord = {
            id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: `Synth & Foley ${new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}`,
            category: 'synth',
            durationSec: decoded.duration,
            sampleRate: decoded.sampleRate,
            channels: decoded.numberOfChannels,
            peaks: computeWaveformPeaks(decoded, 72),
            createdAt: Date.now(),
            audioData: wavBuf,
          };
          await onClipCreated(clip);
        } catch {
          setRecError('Play at least one note or pad while recording synth audio.');
        }
      };

      recorderRef.current = recorder;
      recorder.start(100);
      setIsRecordingSynth(true);
    } catch (err) {
      setRecError(err instanceof Error ? err.message : 'Unable to capture synth output.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Polyphonic Web Audio Synthesizer */}
      <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-bold text-white">
              Offline Synth &amp; Soundboard
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              100% mathematical Web Audio synthesis · Play with touch or keyboard keys A–L
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Octave Switcher */}
            <div className="inline-flex items-center rounded-lg bg-[#090D16] border border-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setOctaveShift((o) => Math.max(-2, o - 1))}
                aria-label="Octave down"
                className="w-9 h-9 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="px-2.5 text-xs font-mono tabular-nums text-slate-200">
                Oct {octaveShift >= 0 ? `+${octaveShift}` : octaveShift}
              </span>
              <button
                type="button"
                onClick={() => setOctaveShift((o) => Math.min(2, o + 1))}
                aria-label="Octave up"
                className="w-9 h-9 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={toggleRecordSynth}
              className={`h-10 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                isRecordingSynth
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-emerald-600 text-white hover:bg-emerald-500'
              }`}
            >
              {isRecordingSynth ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Save Synth Recording</span>
                </>
              ) : (
                <>
                  <Disc className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Record Synth</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Patch Selector */}
        <div className="flex flex-wrap items-center gap-2">
          {SYNTH_PATCHES.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPatch(p.id)}
              className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                patch === p.id
                  ? 'bg-emerald-500/15 border-emerald-500/70 text-emerald-300'
                  : 'bg-[#090D16] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Chromatic Keyboard */}
        <div className="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-[repeat(15,minmax(0,1fr))] gap-1.5 pt-1">
          {KEYBOARD_NOTES.map((item) => {
            const active = pressedNotes.has(item.note);
            return (
              <button
                key={item.note}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleNoteDown(item.note, item.freq);
                }}
                onPointerUp={() => handleNoteUp(item.note)}
                onPointerLeave={() => {
                  if (pressedNotes.has(item.note)) handleNoteUp(item.note);
                }}
                onPointerCancel={() => handleNoteUp(item.note)}
                className={`h-24 rounded-lg border flex flex-col items-center justify-between py-2.5 px-1 select-none touch-none transition-transform cursor-pointer ${
                  active
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400 scale-[0.97]'
                    : item.isSharp
                      ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                      : 'bg-[#090D16] border-slate-800 text-white hover:border-slate-600'
                }`}
              >
                <span className="font-mono text-[10px] opacity-60">{item.keyHint}</span>
                <span className="text-xs font-bold">{item.note}</span>
              </button>
            );
          })}
        </div>

        {recError && (
          <p role="alert" className="text-xs text-amber-300">
            {recError}
          </p>
        )}
      </section>

      {/* Foley Pads & Tempo Metronome */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.8fr_1fr] gap-5 items-start">
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Procedural Foley &amp; Story Atmosphere Pads
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Tap ambient beds to toggle continuous loop · Tap SFX pads for instant cues
              </p>
            </div>
            {activeLoops.size > 0 && (
              <button
                type="button"
                onClick={handleStopAllLoops}
                className="h-9 px-3 rounded-md border border-amber-500/50 bg-amber-500/10 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Stop Loops</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {FOLEY_PADS.map((pad) => {
              const looping = activeLoops.has(pad.id);
              return (
                <button
                  key={pad.id}
                  type="button"
                  onClick={() => handlePadTrigger(pad.id, pad.mode)}
                  className={`min-h-[76px] p-3 rounded-lg border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                    looping
                      ? 'bg-emerald-500/15 border-emerald-500 text-white'
                      : 'bg-[#090D16] border-slate-800 text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold truncate">{pad.label}</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {pad.mode === 'loop' ? (looping ? 'ON' : 'LOOP') : 'HIT'}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 truncate">
                    {pad.hint}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Precision Studio Metronome */}
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Studio Metronome</h2>
            <span className="font-mono tabular-nums text-sm font-bold text-emerald-400">
              {bpm} BPM
            </span>
          </div>

          <input
            type="range"
            min={60}
            max={180}
            step={1}
            value={bpm}
            onChange={(e) => setBpm(Number(e.target.value))}
            aria-label="Metronome BPM"
            className="studio-slider w-full"
          />

          <button
            type="button"
            onClick={() => setMetronomeOn((m) => !m)}
            className={`w-full h-11 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              metronomeOn
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'bg-[#090D16] border border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            {metronomeOn ? 'Stop Metronome' : 'Start Metronome'}
          </button>
        </section>
      </div>
    </div>
  );
};
