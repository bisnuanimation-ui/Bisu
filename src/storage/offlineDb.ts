import { generateOfflineDemoClipData } from '../audio/synthEngine';
import type { AudioClipRecord, MixerTrack, VoiceFxSettings } from '../types/studio';
import { DEFAULT_FX_SETTINGS } from '../audio/voiceEffects';

const DB_NAME = 'chromatale-studio-db';
const DB_VERSION = 1;
const CLIPS_STORE = 'clips';

const STORAGE_KEYS = {
  FX: 'chromatale_fx_settings_v1',
  TRACKS: 'chromatale_mixer_tracks_v1',
  SEEDED: 'chromatale_demo_seeded_v1',
};

function openStudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CLIPS_STORE)) {
        const store = db.createObjectStore(CLIPS_STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadAllClips(): Promise<AudioClipRecord[]> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS_STORE, 'readonly');
    const store = tx.objectStore(CLIPS_STORE);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as AudioClipRecord[]) || [];
      items.sort((a, b) => b.createdAt - a.createdAt);
      resolve(items);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read clips'));
    tx.oncomplete = () => db.close();
  });
}

export async function saveClipRecord(clip: AudioClipRecord): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS_STORE, 'readwrite');
    const store = tx.objectStore(CLIPS_STORE);
    store.put(clip);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save clip'));
    };
  });
}

export async function deleteClipRecord(clipId: string): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS_STORE, 'readwrite');
    const store = tx.objectStore(CLIPS_STORE);
    store.delete(clipId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete clip'));
    };
  });
}

export async function seedDemoClipsIfFirstRun(): Promise<AudioClipRecord[]> {
  const existing = await loadAllClips();
  if (existing.length > 0) return existing;

  try {
    if (localStorage.getItem(STORAGE_KEYS.SEEDED) === '1') {
      return existing;
    }
  } catch {
    // ignore
  }

  const now = Date.now();
  const [chime, drone] = await Promise.all([
    generateOfflineDemoClipData('chime-bed'),
    generateOfflineDemoClipData('warm-drone'),
  ]);

  const demoClips: AudioClipRecord[] = [
    {
      id: 'clip-demo-chime',
      name: 'Story Intro Chimes',
      category: 'synth',
      durationSec: chime.durationSec,
      sampleRate: chime.sampleRate,
      channels: chime.channels,
      peaks: chime.peaks,
      createdAt: now,
      audioData: chime.audioData,
    },
    {
      id: 'clip-demo-drone',
      name: 'Warm Ambient Bed',
      category: 'foley',
      durationSec: drone.durationSec,
      sampleRate: drone.sampleRate,
      channels: drone.channels,
      peaks: drone.peaks,
      createdAt: now - 1000,
      audioData: drone.audioData,
    },
  ];

  for (const clip of demoClips) {
    await saveClipRecord(clip);
  }

  try {
    localStorage.setItem(STORAGE_KEYS.SEEDED, '1');
  } catch {
    // ignore
  }

  return demoClips;
}

export function loadSavedFxSettings(): VoiceFxSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.FX);
    if (!raw) return DEFAULT_FX_SETTINGS;
    return { ...DEFAULT_FX_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_FX_SETTINGS;
  }
}

export function persistFxSettings(settings: VoiceFxSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.FX, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export const DEFAULT_MIXER_TRACKS: MixerTrack[] = [
  {
    id: 'track-1',
    name: 'Lead Voice (FX Bus)',
    clipId: null,
    gainDb: 0,
    pan: 0,
    mute: false,
    solo: false,
    offsetSec: 0,
  },
  {
    id: 'track-2',
    name: 'Music / Synth Bed',
    clipId: 'clip-demo-chime',
    gainDb: -4,
    pan: -0.1,
    mute: false,
    solo: false,
    offsetSec: 0,
  },
  {
    id: 'track-3',
    name: 'Atmosphere / Foley',
    clipId: 'clip-demo-drone',
    gainDb: -7,
    pan: 0.1,
    mute: false,
    solo: false,
    offsetSec: 0,
  },
];

export function loadSavedMixerTracks(): MixerTrack[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TRACKS);
    if (!raw) return DEFAULT_MIXER_TRACKS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_MIXER_TRACKS;
  } catch {
    return DEFAULT_MIXER_TRACKS;
  }
}

export function persistMixerTracks(tracks: MixerTrack[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.TRACKS, JSON.stringify(tracks));
  } catch {
    // ignore
  }
}
