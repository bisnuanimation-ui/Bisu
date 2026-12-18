import React from 'react';
import { Download, Play, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import type { AudioClipRecord, MixerTrack, ReverbSpace, VoiceFxSettings } from '../types/studio';
import { DEFAULT_FX_SETTINGS } from '../audio/voiceEffects';

interface MixerFxViewProps {
  tracks: MixerTrack[];
  clips: AudioClipRecord[];
  fx: VoiceFxSettings;
  isPlayingMix: boolean;
  exportingMix: boolean;
  onUpdateTrack: (trackId: string, patch: Partial<MixerTrack>) => void;
  onUpdateFx: (next: VoiceFxSettings) => void;
  onPlayMix: () => void;
  onStopMix: () => void;
  onExportMix: () => void;
}

const REVERB_SPACES: Array<{ id: ReverbSpace; label: string }> = [
  { id: 'booth', label: 'Booth' },
  { id: 'room', label: 'Room' },
  { id: 'hall', label: 'Hall' },
  { id: 'plate', label: 'Plate' },
];

export const MixerFxView: React.FC<MixerFxViewProps> = ({
  tracks,
  clips,
  fx,
  isPlayingMix,
  exportingMix,
  onUpdateTrack,
  onUpdateFx,
  onPlayMix,
  onStopMix,
  onExportMix,
}) => {
  const hasAssignedTrack = tracks.some((t) => t.clipId !== null);

  return (
    <div className="space-y-5">
      {/* Multi-Track Mixer Lanes */}
      <section className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-bold text-white">
              Multi-Track Mixer
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Layer voice narration, synth beds, and foley offline · Track 1 feeds the Voice FX Bus
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isPlayingMix ? (
              <button
                type="button"
                onClick={onStopMix}
                className="h-10 px-4 rounded-lg bg-slate-800 border border-slate-700 text-xs font-semibold text-white hover:bg-slate-700 inline-flex items-center gap-2 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Stop Mix</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!hasAssignedTrack}
                onClick={onPlayMix}
                className="h-10 px-4 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40 inline-flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Play Full Mix</span>
              </button>
            )}

            <button
              type="button"
              disabled={!hasAssignedTrack || exportingMix}
              onClick={onExportMix}
              className="h-10 px-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{exportingMix ? 'Mastering...' : 'Master WAV'}</span>
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-800/80">
          {tracks.map((track) => {
            const assignedClip = clips.find((c) => c.id === track.clipId);
            return (
              <div
                key={track.id}
                className="px-5 py-4 grid grid-cols-1 lg:grid-cols-[1.2fr_1fr_1fr_auto] gap-4 items-center"
              >
                {/* Track Label & Clip Selector */}
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white truncate">
                      {track.name}
                    </span>
                    {assignedClip && (
                      <span className="font-mono tabular-nums text-[11px] text-slate-400">
                        {assignedClip.durationSec.toFixed(1)}s
                      </span>
                    )}
                  </div>
                  <select
                    value={track.clipId ?? ''}
                    aria-label={`Clip for ${track.name}`}
                    onChange={(e) =>
                      onUpdateTrack(track.id, {
                        clipId: e.target.value ? e.target.value : null,
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg bg-[#090D16] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="">— Empty Track —</option>
                    {clips.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.durationSec.toFixed(1)}s)
                      </option>
                    ))}
                  </select>
                </div>

                {/* Gain & Pan Faders */}
                <div className="space-y-2.5">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-400">Gain</span>
                      <span className="font-mono tabular-nums text-emerald-400">
                        {track.gainDb > 0 ? `+${track.gainDb}` : track.gainDb} dB
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-36}
                      max={6}
                      step={0.5}
                      value={track.gainDb}
                      onChange={(e) =>
                        onUpdateTrack(track.id, { gainDb: Number(e.target.value) })
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-400">Pan</span>
                      <span className="font-mono tabular-nums text-slate-300">
                        {track.pan === 0
                          ? 'Center'
                          : track.pan < 0
                            ? `${Math.round(Math.abs(track.pan) * 100)}L`
                            : `${Math.round(track.pan * 100)}R`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={track.pan}
                      onChange={(e) =>
                        onUpdateTrack(track.id, { pan: Number(e.target.value) })
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                </div>

                {/* Start Offset */}
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">Start Delay / Offset</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {track.offsetSec.toFixed(1)} s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    step={0.2}
                    value={track.offsetSec}
                    onChange={(e) =>
                      onUpdateTrack(track.id, { offsetSec: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>

                {/* Mute / Solo Buttons */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateTrack(track.id, { mute: !track.mute })}
                    aria-pressed={track.mute}
                    className={`min-h-[40px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      track.mute
                        ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                        : 'bg-[#090D16] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {track.mute ? (
                      <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>M</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateTrack(track.id, { solo: !track.solo })}
                    aria-pressed={track.solo}
                    className={`min-h-[40px] px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      track.solo
                        ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                        : 'bg-[#090D16] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    S
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Precision DSP FX Rack */}
      <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              DSP Voice Effects Rack
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Live Web Audio EQ, Tube Saturation, Dynamics, Delay, and Convolution Reverb
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdateFx({ ...DEFAULT_FX_SETTINGS })}
            className="h-9 px-3 rounded-md border border-slate-700 bg-[#090D16] text-xs font-medium text-slate-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset FX</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Column 1: 3-Band EQ */}
          <div className="p-4 rounded-lg bg-[#090D16] border border-slate-800 space-y-3.5">
            <h3 className="text-xs font-semibold text-slate-200">3-Band Vocal EQ</h3>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Low (120 Hz)</span>
                <span className="font-mono tabular-nums text-emerald-400">
                  {fx.eqLowDb > 0 ? `+${fx.eqLowDb}` : fx.eqLowDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={fx.eqLowDb}
                onChange={(e) => onUpdateFx({ ...fx, eqLowDb: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Mid (1.2 kHz)</span>
                <span className="font-mono tabular-nums text-emerald-400">
                  {fx.eqMidDb > 0 ? `+${fx.eqMidDb}` : fx.eqMidDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={fx.eqMidDb}
                onChange={(e) => onUpdateFx({ ...fx, eqMidDb: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">High Air (6.5 kHz)</span>
                <span className="font-mono tabular-nums text-emerald-400">
                  {fx.eqHighDb > 0 ? `+${fx.eqHighDb}` : fx.eqHighDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={fx.eqHighDb}
                onChange={(e) => onUpdateFx({ ...fx, eqHighDb: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>
          </div>

          {/* Column 2: Dynamics & Tube Warmth */}
          <div className="p-4 rounded-lg bg-[#090D16] border border-slate-800 space-y-3.5">
            <h3 className="text-xs font-semibold text-slate-200">Dynamics &amp; Warmth</h3>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Comp Threshold</span>
                <span className="font-mono tabular-nums text-emerald-400">
                  {fx.compThresholdDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-40}
                max={0}
                step={1}
                value={fx.compThresholdDb}
                onChange={(e) =>
                  onUpdateFx({ ...fx, compThresholdDb: Number(e.target.value) })
                }
                className="studio-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Comp Ratio</span>
                <span className="font-mono tabular-nums text-emerald-400">
                  {fx.compRatio.toFixed(1)}:1
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={12}
                step={0.5}
                value={fx.compRatio}
                onChange={(e) => onUpdateFx({ ...fx, compRatio: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Analog Drive</span>
                <span className="font-mono tabular-nums text-amber-400">
                  {fx.warmthDrive}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={fx.warmthDrive}
                onChange={(e) =>
                  onUpdateFx({ ...fx, warmthDrive: Number(e.target.value) })
                }
                className="studio-slider w-full"
              />
            </div>
          </div>

          {/* Column 3: Spatial Reverb & Echo */}
          <div className="p-4 rounded-lg bg-[#090D16] border border-slate-800 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-200">Space &amp; Delay</h3>
              <div className="inline-flex rounded-md bg-slate-900 p-0.5 border border-slate-800">
                {REVERB_SPACES.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => onUpdateFx({ ...fx, reverbSpace: sp.id })}
                    className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                      fx.reverbSpace === sp.id
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Reverb Mix</span>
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
                <span className="text-slate-400">Delay Time</span>
                <span className="font-mono tabular-nums text-emerald-400">
                  {fx.delayTimeMs} ms
                </span>
              </div>
              <input
                type="range"
                min={40}
                max={650}
                step={5}
                value={fx.delayTimeMs}
                onChange={(e) =>
                  onUpdateFx({ ...fx, delayTimeMs: Number(e.target.value) })
                }
                className="studio-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Delay Mix</span>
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
        </div>
      </section>
    </div>
  );
};
