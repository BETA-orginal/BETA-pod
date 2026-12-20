import {
  AppSettings,
  CustomTheme,
  DEFAULT_SETTINGS,
  PlaybackSnapshot,
  Playlist,
  Track,
  TrackOverride,
} from '../types/music';

const DB_NAME = 'glass_pod_library_v1';
const DB_VERSION = 4;
const STORE_TRACKS = 'tracks';
const STORE_BLOBS = 'blobs';
const STORE_COVER_IMAGES = 'cover_images';
const STORE_COVER_VIDEOS = 'cover_videos';
const STORE_HANDLES = 'handles';
const KEY_MUSIC_DIR_HANDLE = 'music_root_dir';

const KEY_SETTINGS = 'glass_pod_settings_v1';
const KEY_PLAYLISTS = 'glass_pod_playlists_v1';
const KEY_FAVORITES = 'glass_pod_favorites_v1';
const KEY_RECENT = 'glass_pod_recent_v1';
const KEY_PLAY_COUNTS = 'glass_pod_play_counts_v1';
const KEY_CUSTOM_THEMES = 'glass_pod_custom_themes_v1';
const KEY_TRACK_OVERRIDES = 'glass_pod_track_overrides_v1';
const KEY_PLAYBACK = 'glass_pod_playback_v1';
const KEY_PERMISSION_PROMPTED = 'beta_pod_music_permission_prompted_v1';
const KEY_PERMISSION_DENIED = 'beta_pod_music_permission_denied_v1';
const KEY_HIDDEN_STARTER_IDS = 'beta_pod_hidden_starter_ids_v1';

let dbPromise: Promise<IDBDatabase> | null = null;
const memoryAudioBlobs = new Map<string, Blob>();

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    let settled = false;
    const finish = (err: unknown, db?: IDBDatabase) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (err || !db) {
        dbPromise = null;
        reject(err ?? new Error('IndexedDB open failed'));
      } else {
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      }
    };

    const timer = window.setTimeout(() => {
      finish(new Error('IndexedDB open timed out'));
    }, 4000);

    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_TRACKS)) {
          db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
          db.createObjectStore(STORE_BLOBS);
        }
        if (!db.objectStoreNames.contains(STORE_COVER_IMAGES)) {
          db.createObjectStore(STORE_COVER_IMAGES);
        }
        if (!db.objectStoreNames.contains(STORE_COVER_VIDEOS)) {
          db.createObjectStore(STORE_COVER_VIDEOS);
        }
        if (!db.objectStoreNames.contains(STORE_HANDLES)) {
          db.createObjectStore(STORE_HANDLES);
        }
      };
      request.onsuccess = () => finish(null, request.result);
      request.onerror = () => finish(request.error);
      request.onblocked = () => finish(new Error('IndexedDB upgrade blocked by another tab'));
    } catch (err) {
      finish(err);
    }
  });
  return dbPromise;
}

let dbWriteFailures = 0;
let dbQuotaExceeded = false;

export function resetDbWriteBreaker(): void {
  dbWriteFailures = 0;
  dbQuotaExceeded = false;
}

function writeTrackAndBlob(db: IDBDatabase, track: Track, blob: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('IndexedDB write timed out'));
      }
    }, 2500);
    const done = (err?: unknown) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (err) reject(err);
      else resolve();
    };
    try {
      const tx = db.transaction([STORE_TRACKS, STORE_BLOBS], 'readwrite');
      tx.objectStore(STORE_TRACKS).put(track);
      tx.objectStore(STORE_BLOBS).put(blob, track.id);
      tx.oncomplete = () => done();
      tx.onerror = () => done(tx.error);
      tx.onabort = () => done(tx.error ?? new Error('IndexedDB transaction aborted'));
    } catch (err) {
      done(err);
    }
  });
}

export async function saveLocalTrackToDb(
  track: Track,
  blob: Blob,
): Promise<{ persisted: boolean }> {
  // Always keep a fast zero-copy reference in memory for immediate playback
  memoryAudioBlobs.set(track.id, blob);

  // If browser storage quota is already full or DB repeatedly hung, skip DB writes instantly
  if (dbQuotaExceeded || dbWriteFailures >= 2) {
    return { persisted: false };
  }

  try {
    const db = await openDb();
    try {
      await writeTrackAndBlob(db, track, blob);
      dbWriteFailures = 0;
      return { persisted: true };
    } catch (err) {
      const errName = (err as { name?: string })?.name || '';
      const errMsg = String((err as { message?: string })?.message || '');
      if (errName === 'QuotaExceededError' || /quota/i.test(errMsg)) {
        dbQuotaExceeded = true;
        return { persisted: false };
      }
      // Only retry as plain Blob on DataCloneError / NotReadableError for moderately sized files
      if (
        (errName === 'DataCloneError' || errName === 'NotReadableError') &&
        blob.size < 25 * 1024 * 1024
      ) {
        try {
          const buf = await blob.arrayBuffer();
          const plainBlob = new Blob([buf], { type: blob.type || 'audio/mpeg' });
          memoryAudioBlobs.set(track.id, plainBlob);
          await writeTrackAndBlob(db, track, plainBlob);
          dbWriteFailures = 0;
          return { persisted: true };
        } catch (retryErr) {
          const retryName = (retryErr as { name?: string })?.name || '';
          if (retryName === 'QuotaExceededError') dbQuotaExceeded = true;
          else dbWriteFailures += 1;
          return { persisted: false };
        }
      }
      dbWriteFailures += 1;
      return { persisted: false };
    }
  } catch {
    dbWriteFailures += 1;
    return { persisted: false };
  }
}

export async function loadLocalTracksFromDb(): Promise<Track[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_TRACKS, 'readonly');
      const req = tx.objectStore(STORE_TRACKS).getAll();
      req.onsuccess = () => resolve((req.result as Track[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function loadLocalAudioBlob(trackId: string): Promise<Blob | null> {
  const mem = memoryAudioBlobs.get(trackId);
  if (mem) return mem;
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(trackId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteLocalTrackFromDb(trackId: string): Promise<void> {
  memoryAudioBlobs.delete(trackId);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_TRACKS, STORE_BLOBS, STORE_COVER_IMAGES, STORE_COVER_VIDEOS],
        'readwrite',
      );
      tx.objectStore(STORE_TRACKS).delete(trackId);
      tx.objectStore(STORE_BLOBS).delete(trackId);
      tx.objectStore(STORE_COVER_IMAGES).delete(trackId);
      tx.objectStore(STORE_COVER_VIDEOS).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage delete errors
  }
}

export async function clearAllLocalTracksFromDb(): Promise<void> {
  memoryAudioBlobs.clear();
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_TRACKS, STORE_BLOBS], 'readwrite');
      tx.objectStore(STORE_TRACKS).clear();
      tx.objectStore(STORE_BLOBS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function saveCoverImageToDb(trackId: string, blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_COVER_IMAGES, 'readwrite');
    tx.objectStore(STORE_COVER_IMAGES).put(blob, trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAllCoverImagesFromDb(): Promise<Record<string, Blob>> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_COVER_IMAGES, 'readonly');
      const store = tx.objectStore(STORE_COVER_IMAGES);
      const result: Record<string, Blob> = {};
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          if (cursor.value instanceof Blob) {
            result[String(cursor.key)] = cursor.value;
          }
          cursor.continue();
        } else {
          resolve(result);
        }
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
  } catch {
    return {};
  }
}

export async function deleteCoverImageFromDb(trackId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_COVER_IMAGES, 'readwrite');
      tx.objectStore(STORE_COVER_IMAGES).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function saveCoverVideoToDb(trackId: string, blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_COVER_VIDEOS, 'readwrite');
    tx.objectStore(STORE_COVER_VIDEOS).put(blob, trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadCoverVideoFromDb(trackId: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_COVER_VIDEOS, 'readonly');
      const req = tx.objectStore(STORE_COVER_VIDEOS).get(trackId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function loadAllCoverVideosFromDb(): Promise<Record<string, Blob>> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_COVER_VIDEOS, 'readonly');
      const store = tx.objectStore(STORE_COVER_VIDEOS);
      const result: Record<string, Blob> = {};
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          if (cursor.value instanceof Blob) {
            result[String(cursor.key)] = cursor.value;
          }
          cursor.continue();
        } else {
          resolve(result);
        }
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
  } catch {
    return {};
  }
}

export async function deleteCoverVideoFromDb(trackId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_COVER_VIDEOS, 'readwrite');
      tx.objectStore(STORE_COVER_VIDEOS).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota exceeded or private mode
  }
}

export function loadSettings(): AppSettings {
  const stored = readJson<Partial<AppSettings>>(KEY_SETTINGS, {});
  const merged: AppSettings = { ...DEFAULT_SETTINGS, ...stored };
  if (!stored.coverSticker && stored.showPinkBow) {
    merged.coverSticker = 'bow';
  }
  if (!Array.isArray(merged.eqBands) || merged.eqBands.length !== 5) {
    merged.eqBands = [0, 0, 0, 0, 0];
  } else {
    merged.eqBands = merged.eqBands.map((v) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(-12, Math.min(12, v)) : 0,
    ) as [number, number, number, number, number];
  }
  merged.reverbMix =
    typeof merged.reverbMix === 'number' && Number.isFinite(merged.reverbMix)
      ? Math.max(0, Math.min(100, merged.reverbMix))
      : 35;
  merged.lyricsBlur =
    typeof merged.lyricsBlur === 'number' && Number.isFinite(merged.lyricsBlur)
      ? Math.max(0, Math.min(8, merged.lyricsBlur))
      : 2;
  return merged;
}

export function saveSettings(settings: AppSettings): void {
  writeJson(KEY_SETTINGS, settings);
}

export function loadPlaylists(defaultPlaylists: Playlist[]): Playlist[] {
  const stored = readJson<Playlist[] | null>(KEY_PLAYLISTS, null);
  return stored ?? defaultPlaylists;
}

export function savePlaylists(playlists: Playlist[]): void {
  writeJson(KEY_PLAYLISTS, playlists);
}

export function loadFavorites(): string[] {
  return readJson<string[]>(KEY_FAVORITES, ['st-1', 'st-2', 'st-6']);
}

export function saveFavorites(ids: string[]): void {
  writeJson(KEY_FAVORITES, ids);
}

export function loadRecentIds(): string[] {
  return readJson<string[]>(KEY_RECENT, ['st-1', 'st-2', 'st-3']);
}

export function saveRecentIds(ids: string[]): void {
  writeJson(KEY_RECENT, ids.slice(0, 40));
}

export function loadPlayCounts(): Record<string, number> {
  return readJson<Record<string, number>>(KEY_PLAY_COUNTS, {});
}

export function savePlayCounts(counts: Record<string, number>): void {
  writeJson(KEY_PLAY_COUNTS, counts);
}

export function loadCustomThemes(): CustomTheme[] {
  return readJson<CustomTheme[]>(KEY_CUSTOM_THEMES, []);
}

export function saveCustomThemes(themes: CustomTheme[]): void {
  writeJson(KEY_CUSTOM_THEMES, themes);
}

export function loadTrackOverrides(): Record<string, TrackOverride> {
  return readJson<Record<string, TrackOverride>>(KEY_TRACK_OVERRIDES, {});
}

export function saveTrackOverrides(overrides: Record<string, TrackOverride>): void {
  writeJson(KEY_TRACK_OVERRIDES, overrides);
}

export function loadPlaybackSnapshot(): PlaybackSnapshot | null {
  return readJson<PlaybackSnapshot | null>(KEY_PLAYBACK, null);
}

export function savePlaybackSnapshot(snapshot: PlaybackSnapshot): void {
  writeJson(KEY_PLAYBACK, snapshot);
}

export function loadPermissionPrompted(): boolean {
  try {
    return localStorage.getItem(KEY_PERMISSION_PROMPTED) === '1';
  } catch {
    return false;
  }
}

export function savePermissionPrompted(): void {
  try {
    localStorage.setItem(KEY_PERMISSION_PROMPTED, '1');
  } catch {
    // Ignore
  }
}

export async function saveMusicDirHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_HANDLES, 'readwrite');
      tx.objectStore(STORE_HANDLES).put(handle, KEY_MUSIC_DIR_HANDLE);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore if browser cannot clone FileSystemDirectoryHandle
  }
}

export async function loadMusicDirHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_HANDLES, 'readonly');
      const req = tx.objectStore(STORE_HANDLES).get(KEY_MUSIC_DIR_HANDLE);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearMusicDirHandle(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_HANDLES, 'readwrite');
      tx.objectStore(STORE_HANDLES).delete(KEY_MUSIC_DIR_HANDLE);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export function loadPermissionDenied(): boolean {
  try {
    return localStorage.getItem(KEY_PERMISSION_DENIED) === '1';
  } catch {
    return false;
  }
}

export function savePermissionDenied(denied: boolean): void {
  try {
    if (denied) {
      localStorage.setItem(KEY_PERMISSION_DENIED, '1');
    } else {
      localStorage.removeItem(KEY_PERMISSION_DENIED);
    }
  } catch {
    // Ignore
  }
}

export async function saveTrackParentHandle(
  trackId: string,
  handle: FileSystemDirectoryHandle,
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_HANDLES, 'readwrite');
      tx.objectStore(STORE_HANDLES).put(handle, `parent:${trackId}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore if browser cannot clone FileSystemDirectoryHandle
  }
}

export async function loadTrackParentHandle(
  trackId: string,
): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_HANDLES, 'readonly');
      const req = tx.objectStore(STORE_HANDLES).get(`parent:${trackId}`);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export function deleteTrackParentHandle(trackId: string): Promise<void> {
  return openDb()
    .then(
      (db) =>
        new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_HANDLES, 'readwrite');
          tx.objectStore(STORE_HANDLES).delete(`parent:${trackId}`);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        }),
    )
    .catch(() => {
      // Ignore
    });
}

export function loadHiddenStarterIds(): string[] {
  return readJson<string[]>(KEY_HIDDEN_STARTER_IDS, []);
}

export function saveHiddenStarterIds(ids: string[]): void {
  writeJson(KEY_HIDDEN_STARTER_IDS, ids);
}

export interface BetaPodBackupData {
  app: 'BETA_POD';
  version: 1;
  exportedAt: string;
  settings: Partial<AppSettings>;
  customThemes?: CustomTheme[];
  playlists?: Playlist[];
  favorites?: string[];
  recentIds?: string[];
  playCounts?: Record<string, number>;
  hiddenStarterIds?: string[];
}

export function parseAndValidateBackup(rawJson: string): BetaPodBackupData | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<BetaPodBackupData>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.app !== 'BETA_POD' || typeof parsed.settings !== 'object' || !parsed.settings) {
      return null;
    }
    return {
      app: 'BETA_POD',
      version: 1,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      settings: parsed.settings,
      customThemes: Array.isArray(parsed.customThemes) ? parsed.customThemes : undefined,
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : undefined,
      favorites: Array.isArray(parsed.favorites)
        ? parsed.favorites.filter((id): id is string => typeof id === 'string')
        : undefined,
      recentIds: Array.isArray(parsed.recentIds)
        ? parsed.recentIds.filter((id): id is string => typeof id === 'string')
        : undefined,
      playCounts:
        parsed.playCounts && typeof parsed.playCounts === 'object'
          ? parsed.playCounts
          : undefined,
      hiddenStarterIds: Array.isArray(parsed.hiddenStarterIds)
        ? parsed.hiddenStarterIds.filter((id): id is string => typeof id === 'string')
        : undefined,
    };
  } catch {
    return null;
  }
}
