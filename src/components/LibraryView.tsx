import React, { useMemo, useState } from 'react';
import { Download, Play, Search, Square, Trash2 } from 'lucide-react';
import type { AudioClipRecord, ClipCategory } from '../types/studio';
import { renderSingleClipWav, triggerFileDownload } from '../audio/wavExporter';
import type { VoiceFxSettings } from '../types/studio';

interface LibraryViewProps {
  clips: AudioClipRecord[];
  activeClipId: string | null;
  isPlaying: boolean;
  fx: VoiceFxSettings;
  onPlayClip: (clip: AudioClipRecord) => void;
  onStopPlayback: () => void;
  onDeleteClip: (clipId: string) => void;
  onAssignClipToTrack: (clipId: string, trackIndex: 0 | 1 | 2) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  clips,
  activeClipId,
  isPlaying,
  fx,
  onPlayClip,
  onStopPlayback,
  onDeleteClip,
  onAssignClipToTrack,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | ClipCategory>('all');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clips.filter((clip) => {
      if (category !== 'all' && clip.category !== category) return false;
      if (q && !clip.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [clips, search, category]);

  const handleDownload = async (clip: AudioClipRecord) => {
    setDownloadingId(clip.id);
    try {
      const wav = await renderSingleClipWav(clip.audioData, fx);
      const slug = clip.name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
      triggerFileDownload(wav, `${slug || 'chromatale-clip'}.wav`);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <section className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-lg font-bold text-white">
            Offline Audio Vault
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {clips.length} local recordings &amp; beds stored in browser IndexedDB
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px]">
            <Search
              className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search local clips..."
              aria-label="Search local clips"
              className="w-full h-9 pl-8 pr-3 rounded-md bg-[#090D16] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="inline-flex rounded-md bg-[#090D16] border border-slate-800 p-0.5">
            {(['all', 'voice', 'synth', 'foley', 'import'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1.5 text-[11px] font-medium rounded capitalize transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-14 px-6 text-center space-y-1.5">
          <p className="text-sm font-semibold text-slate-200">No clips match your filter</p>
          <p className="text-xs text-slate-400">
            Record a voice take in Voice Booth, record synth notes, or import a local file.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-800/80">
          {filtered.map((clip) => {
            const playingThis = isPlaying && activeClipId === clip.id;
            return (
              <div
                key={clip.id}
                className="px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-900/40 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() =>
                      playingThis ? onStopPlayback() : onPlayClip(clip)
                    }
                    aria-label={playingThis ? `Stop ${clip.name}` : `Play ${clip.name}`}
                    className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      playingThis
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[#090D16] border border-slate-700 text-emerald-400 hover:border-emerald-500'
                    }`}
                  >
                    {playingThis ? (
                      <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {clip.name}
                    </div>
                    <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5 tabular-nums">
                      <span className="capitalize">{clip.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{clip.durationSec.toFixed(2)}s</span>
                      <span aria-hidden="true">·</span>
                      <span>{Math.round(clip.sampleRate / 1000)} kHz</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    defaultValue=""
                    aria-label={`Assign ${clip.name} to mixer track`}
                    onChange={(e) => {
                      const idx = Number(e.target.value);
                      if (idx === 0 || idx === 1 || idx === 2) {
                        onAssignClipToTrack(clip.id, idx);
                      }
                      e.target.value = '';
                    }}
                    className="h-9 px-2.5 rounded-md bg-[#090D16] border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="">Send to Track...</option>
                    <option value="0">Track 1 (Lead FX)</option>
                    <option value="1">Track 2 (Music Bed)</option>
                    <option value="2">Track 3 (Foley)</option>
                  </select>

                  <button
                    type="button"
                    disabled={downloadingId === clip.id}
                    onClick={() => void handleDownload(clip)}
                    className="h-9 px-3 rounded-md border border-slate-700 bg-[#090D16] text-xs font-medium text-slate-200 hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{downloadingId === clip.id ? 'Exporting...' : 'WAV'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteClip(clip.id)}
                    aria-label={`Delete ${clip.name}`}
                    className="w-9 h-9 rounded-md border border-slate-800 bg-[#090D16] text-slate-400 hover:text-red-400 hover:border-red-900/60 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
