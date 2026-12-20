import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Clock,
  Disc3,
  Heart,
  Menu,
  Pause,
  Play,
  Settings,
  SkipForward,
  Upload,
  X,
} from 'lucide-react';
import {
  ACCENT_COLORS,
  AppRoute,
  AppSettings,
  CustomTheme,
  LibraryCategory,
  Playlist,
  RepeatMode,
  Track,
  TrackOverride,
  VisualizerMode,
} from './types/music';
import { DEFAULT_PLAYLISTS, STARTER_TRACKS } from './data/starterTracks';
import {
  clearAllLocalTracksFromDb,
  clearMusicDirHandle,
  deleteCoverImageFromDb,
  deleteCoverVideoFromDb,
  deleteLocalTrackFromDb,
  deleteTrackParentHandle,
  loadAllCoverImagesFromDb,
  loadAllCoverVideosFromDb,
  loadFavorites,
  loadHiddenStarterIds,
  loadLocalTracksFromDb,
  loadMusicDirHandle,
  loadPermissionDenied,
  loadPermissionPrompted,
  loadPlaybackSnapshot,
  loadPlaylists,
  loadCustomThemes,
  loadPlayCounts,
  loadRecentIds,
  loadSettings,
  loadTrackOverrides,
  loadTrackParentHandle,
  parseAndValidateBackup,
  resetDbWriteBreaker,
  saveCoverImageToDb,
  saveCoverVideoToDb,
  saveCustomThemes,
  saveFavorites,
  saveHiddenStarterIds,
  saveLocalTrackToDb,
  saveMusicDirHandle,
  savePermissionDenied,
  savePermissionPrompted,
  savePlaybackSnapshot,
  savePlayCounts,
  savePlaylists,
  saveRecentIds,
  saveSettings,
  saveTrackOverrides,
  saveTrackParentHandle,
} from './services/storage';
import { GlassPodAudioEngine } from './services/audioEngine';
import { parseAudioFileMetadata } from './utils/id3Parser';
import {
  localizeLocalPlaceholder,
  localizePlaylist,
  localizeStarterTrack,
} from './utils/i18n';
import { compareTracksByTitle } from './utils/text';
import { AlbumArt } from './components/AlbumArt';
import { ForYouView } from './components/ForYouView';
import { HomeView } from './components/HomeView';
import { LibraryView } from './components/LibraryView';
import { MusicPermissionModal, MusicScanProgress } from './components/MusicPermissionModal';
import { NowPlayingView } from './components/NowPlayingView';
import { CoverStickerBadge } from './components/PinkBow';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PlaylistsView } from './components/PlaylistsView';
import { HomeMenuItem, PodHardwareDeck } from './components/PodHardwareDeck';
import { SettingsView } from './components/SettingsView';
import { TrackEditorModal } from './components/TrackEditorModal';
import { TrackOptionsSheet } from './components/TrackOptionsSheet';
import { VideoRecorderModal } from './components/VideoRecorderModal';

const HOME_MENU_ROUTES: Array<HomeMenuItem & { faLabel: string }> = [
  { id: 'now-playing', label: 'Now Playing', faLabel: 'در حال پخش' },
  { id: 'music', label: 'Music', faLabel: 'موزیک‌ها' },
  { id: 'artists', label: 'Artists', faLabel: 'خوانندگان' },
  { id: 'albums', label: 'Albums', faLabel: 'آلبوم‌ها' },
  { id: 'playlists', label: 'Playlists', faLabel: 'پلی‌لیست‌ها' },
  { id: 'recent', label: 'Recently Played', faLabel: 'پخش‌های اخیر' },
  { id: 'favorites', label: 'Favorites', faLabel: 'علاقه‌مندی‌ها' },
  { id: 'settings', label: 'Settings', faLabel: 'تنظیمات' },
];

const SUPPORTED_EXT_RE = /\.(mp3|wav|flac|aac|m4a|ogg|opus|webm|wma|amr|alac|aiff|aif|3gp|mpga|oga)$/i;
function isAudioFile(file: { name: string; type?: string }): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('audio/') || mime === 'application/ogg') return true;
  return SUPPORTED_EXT_RE.test(file.name || '');
}
function isRunningInIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}
const SKIP_DIR_NAMES = new Set([
  'data',
  'obb',
  '.thumbnails',
  '.cache',
  '.trash',
  '.trashes',
  '.git',
  'node_modules',
  'lost.dir',
  '$recycle.bin',
  'system volume information',
]);
const IDLE_SCAN_PROGRESS: MusicScanProgress = {
  active: false,
  phase: 'walking',
  foldersScanned: 0,
  filesFound: 0,
  imported: 0,
  totalToImport: 0,
};

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const isFa = settings.language === 'fa';
  const isFaRef = useRef(isFa);
  isFaRef.current = isFa;
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    loadPlaylists(DEFAULT_PLAYLISTS),
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavorites());
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentIds());
  const [playCounts, setPlayCounts] = useState<Record<string, number>>(() =>
    loadPlayCounts(),
  );
  const [customThemes, setCustomThemes] = useState<CustomTheme[]>(() =>
    loadCustomThemes(),
  );
  const [trackOverrides, setTrackOverrides] = useState<Record<string, TrackOverride>>(() =>
    loadTrackOverrides(),
  );
  const [coverImageUrls, setCoverImageUrls] = useState<Record<string, string>>({});
  const coverImageUrlsRef = useRef<Record<string, string>>({});
  const [coverVideoUrls, setCoverVideoUrls] = useState<Record<string, string>>({});
  const coverVideoUrlsRef = useRef<Record<string, string>>({});
  const [permissionModalOpen, setPermissionModalOpen] = useState(
    () => !loadPermissionPrompted(),
  );
  const [permissionDenied, setPermissionDenied] = useState(
    () => loadPermissionDenied(),
  );
  const [deniedBannerDismissed, setDeniedBannerDismissed] = useState(false);
  const [hiddenStarterIds, setHiddenStarterIds] = useState<string[]>(() =>
    loadHiddenStarterIds(),
  );
  useEffect(() => {
    saveHiddenStarterIds(hiddenStarterIds);
  }, [hiddenStarterIds]);

  const [route, setRoute] = useState<AppRoute>('home');
  const [selectedMenuIndex, setSelectedMenuIndex] = useState(0);
  const [highlightedTrackIndex, setHighlightedTrackIndex] = useState(-1);

  const initialSnapshot = useMemo(() => loadPlaybackSnapshot(), []);
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(
    initialSnapshot?.currentTrackId ?? STARTER_TRACKS[0].id,
  );
  const [queueIds, setQueueIds] = useState<string[]>(
    initialSnapshot?.queueIds?.length
      ? initialSnapshot.queueIds
      : STARTER_TRACKS.map((t) => t.id),
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialSnapshot?.currentTime ?? 0);
  const [duration, setDuration] = useState(STARTER_TRACKS[0].duration);
  const [volume, setVolume] = useState(initialSnapshot?.volume ?? 0.78);
  const [shuffle, setShuffle] = useState(
    initialSnapshot?.shuffle ?? settings.defaultShuffle,
  );
  const [repeat, setRepeat] = useState<RepeatMode>(
    initialSnapshot?.repeat ?? settings.defaultRepeat,
  );
  const [visualizerMode, setVisualizerMode] = useState<VisualizerMode>(
    initialSnapshot?.visualizerMode ?? 'bars',
  );

  const [optionsTrack, setOptionsTrack] = useState<Track | null>(null);
  const [editingState, setEditingState] = useState<{
    trackId: string;
    tab: 'details' | 'lyrics';
  } | null>(null);
  const [recorderOpen, setRecorderOpen] = useState(false);
  const recorderOpenRef = useRef(false);
  useEffect(() => {
    recorderOpenRef.current = recorderOpen;
  }, [recorderOpen]);
  const [mobileWheelOpen, setMobileWheelOpen] = useState(false);
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [scanProgress, setScanProgress] = useState<MusicScanProgress>(IDLE_SCAN_PROGRESS);
  const localTracksRef = useRef<Track[]>([]);
  useEffect(() => {
    localTracksRef.current = localTracks;
  }, [localTracks]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const cancelScanRef = useRef(false);
  useEffect(() => {
    const el = folderInputRef.current;
    if (!el) return;
    el.setAttribute('webkitdirectory', '');
    el.setAttribute('directory', '');
  }, []);
  const engineRef = useRef<GlassPodAudioEngine | null>(null);
  const lastVolumeRef = useRef(0.78);
  const handleEndedRef = useRef<() => void>(() => {});

  const localizedMenuItems: HomeMenuItem[] = useMemo(
    () =>
      HOME_MENU_ROUTES.map((item) => ({
        id: item.id,
        label: isFa ? item.faLabel : item.label,
      })),
    [isFa],
  );

  const displayPlaylists = useMemo(
    () => playlists.map((pl) => localizePlaylist(pl, settings.language)),
    [playlists, settings.language],
  );

  const allTracks = useMemo(() => {
    const hiddenSet = new Set(hiddenStarterIds);
    const visibleStarters = STARTER_TRACKS.filter((t) => !hiddenSet.has(t.id));
    const base = [...localTracks, ...visibleStarters];
    return base.map((track) => {
      const ov = trackOverrides[track.id];
      const customCoverUrl = coverImageUrls[track.id];
      const videoUrl = coverVideoUrls[track.id];
      const effectiveArtwork =
        customCoverUrl ??
        (ov?.artworkRemoved ? undefined : ov?.artwork !== undefined ? ov.artwork : track.artwork);
      const merged: Track = {
        ...track,
        ...(ov?.title !== undefined ? { title: ov.title } : {}),
        ...(ov?.artist !== undefined ? { artist: ov.artist } : {}),
        ...(ov?.album !== undefined ? { album: ov.album } : {}),
        ...(ov?.genre !== undefined ? { genre: ov.genre } : {}),
        ...(ov?.year !== undefined ? { year: ov.year } : {}),
        ...(ov?.lyrics !== undefined ? { lyrics: ov.lyrics } : {}),
        artwork: effectiveArtwork,
        hasVideoCover: Boolean(videoUrl || ov?.hasVideoCover),
        videoUrl,
      };
      if (track.sourceType === 'local') {
        return {
          ...merged,
          artist: ov?.artist ? merged.artist : localizeLocalPlaceholder(merged.artist, settings.language),
          album: ov?.album ? merged.album : localizeLocalPlaceholder(merged.album, settings.language),
          genre: ov?.genre ? merged.genre : localizeLocalPlaceholder(merged.genre, settings.language),
        };
      }
      return localizeStarterTrack(merged, settings.language, ov);
    });
  }, [localTracks, hiddenStarterIds, trackOverrides, coverImageUrls, coverVideoUrls, settings.language]);

  const tracksById = useMemo(
    () => new Map(allTracks.map((t) => [t.id, t])),
    [allTracks],
  );

  const currentTrack = useMemo(
    () => (currentTrackId ? tracksById.get(currentTrackId) ?? null : null),
    [currentTrackId, tracksById],
  );

  const favoritesSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const queueTracks = useMemo(
    () =>
      queueIds
        .map((id) => tracksById.get(id))
        .filter((t): t is Track => Boolean(t)),
    [queueIds, tracksById],
  );

  const activeCustomTheme = useMemo(
    () =>
      settings.activeCustomThemeId
        ? customThemes.find((t) => t.id === settings.activeCustomThemeId) ?? null
        : null,
    [settings.activeCustomThemeId, customThemes],
  );

  const accentHex = useMemo(() => {
    if (activeCustomTheme) return activeCustomTheme.accentColor;
    const preset = ACCENT_COLORS[settings.accentColor] ?? ACCENT_COLORS.glacier;
    return settings.theme === 'dark' ? preset.dark : preset.light;
  }, [activeCustomTheme, settings.accentColor, settings.theme]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  // Load persisted local tracks and muted cover videos from IndexedDB on mount
  useEffect(() => {
    let active = true;
    loadLocalTracksFromDb().then((stored) => {
      if (!active || stored.length === 0) return;
      setLocalTracks(stored);
      setQueueIds((prev) => {
        const merged = [...prev];
        for (const t of stored) {
          if (!merged.includes(t.id)) merged.push(t.id);
        }
        return merged;
      });
    });

    loadAllCoverImagesFromDb().then((images) => {
      if (!active) return;
      const urls: Record<string, string> = {};
      for (const [id, blob] of Object.entries(images)) {
        urls[id] = URL.createObjectURL(blob);
      }
      coverImageUrlsRef.current = urls;
      setCoverImageUrls(urls);
    });

    loadAllCoverVideosFromDb().then((videos) => {
      if (!active) return;
      const urls: Record<string, string> = {};
      for (const [id, blob] of Object.entries(videos)) {
        urls[id] = URL.createObjectURL(blob);
      }
      coverVideoUrlsRef.current = urls;
      setCoverVideoUrls(urls);
    });

    return () => {
      active = false;
      Object.values(coverImageUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
      coverImageUrlsRef.current = {};
      Object.values(coverVideoUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
      coverVideoUrlsRef.current = {};
    };
  }, []);

  // Sync theme, accent CSS vars, blur intensity, and animation preference
  useEffect(() => {
    const root = document.documentElement;
    root.lang = settings.language;
    const effectiveMode = activeCustomTheme ? activeCustomTheme.mode : settings.theme;
    if (effectiveMode === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');

    root.style.setProperty('--gp-accent', accentHex);
    root.style.setProperty('--gp-accent-soft', `color-mix(in srgb, ${accentHex} 16%, transparent)`);
    root.style.setProperty('--gp-accent-glow', `color-mix(in srgb, ${accentHex} 38%, transparent)`);

    if (activeCustomTheme) {
      const ratio = Math.max(0.1, Math.min(1, activeCustomTheme.glassOpacity / 100));
      const alphaPct = Math.round(
        activeCustomTheme.mode === 'dark'
          ? 4 + ratio * 22
          : 34 + ratio * 55,
      );
      root.style.setProperty('--gp-bg', activeCustomTheme.bgColor);
      root.style.setProperty('--gp-bg-secondary', `color-mix(in srgb, ${activeCustomTheme.bgColor} 82%, ${activeCustomTheme.shellColor})`);
      root.style.setProperty('--gp-text', activeCustomTheme.textColor);
      root.style.setProperty('--gp-text-secondary', `color-mix(in srgb, ${activeCustomTheme.textColor} 68%, transparent)`);
      root.style.setProperty('--gp-text-muted', `color-mix(in srgb, ${activeCustomTheme.textColor} 48%, transparent)`);
      root.style.setProperty('--gp-glass-blur', `${activeCustomTheme.glassBlur}px`);
      root.style.setProperty(
        '--gp-surface',
        `color-mix(in srgb, ${activeCustomTheme.glassColor} ${alphaPct}%, transparent)`,
      );
      root.style.setProperty(
        '--gp-surface-hover',
        `color-mix(in srgb, ${activeCustomTheme.glassColor} ${Math.min(95, alphaPct + 10)}%, transparent)`,
      );
      root.style.setProperty(
        '--gp-device-shell',
        `linear-gradient(165deg, color-mix(in srgb, ${activeCustomTheme.shellColor} 92%, white) 0%, ${activeCustomTheme.shellColor} 58%, color-mix(in srgb, ${activeCustomTheme.shellColor} 82%, black) 100%)`,
      );
      root.style.setProperty(
        '--gp-wheel-surface',
        `radial-gradient(circle at 50% 35%, color-mix(in srgb, ${activeCustomTheme.wheelColor} 92%, white), ${activeCustomTheme.wheelColor} 70%, color-mix(in srgb, ${activeCustomTheme.wheelColor} 84%, black) 100%)`,
      );
      root.style.setProperty(
        '--gp-wheel-center',
        `linear-gradient(180deg, color-mix(in srgb, ${activeCustomTheme.shellColor} 85%, black) 0%, ${activeCustomTheme.shellColor} 68%, color-mix(in srgb, ${activeCustomTheme.shellColor} 90%, white) 100%)`,
      );
      const cleanHex = activeCustomTheme.wheelColor.replace('#', '');
      const fullHex =
        cleanHex.length === 3
          ? cleanHex
              .split('')
              .map((c) => c + c)
              .join('')
          : cleanHex;
      const r = parseInt(fullHex.slice(0, 2), 16) || 0;
      const g = parseInt(fullHex.slice(2, 4), 16) || 0;
      const b = parseInt(fullHex.slice(4, 6), 16) || 0;
      const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      root.style.setProperty(
        '--gp-wheel-glyph',
        luminance > 0.58 ? '#4b5563' : 'rgba(255, 255, 255, 0.88)',
      );
      root.removeAttribute('data-shell');
    } else {
      root.style.removeProperty('--gp-bg');
      root.style.removeProperty('--gp-bg-secondary');
      root.style.removeProperty('--gp-text');
      root.style.removeProperty('--gp-text-secondary');
      root.style.removeProperty('--gp-text-muted');
      root.style.removeProperty('--gp-device-shell');
      root.style.removeProperty('--gp-wheel-surface');
      root.style.removeProperty('--gp-wheel-center');
      root.style.removeProperty('--gp-wheel-glyph');

      root.style.setProperty('--gp-glass-blur', `${settings.glassBlur}px`);

      const opacityRatio = Math.max(0.1, Math.min(1, settings.glassOpacity / 100));
      if (settings.theme === 'dark') {
        const alpha = (0.02 + opacityRatio * 0.14).toFixed(3);
        const hoverAlpha = (0.05 + opacityRatio * 0.16).toFixed(3);
        root.style.setProperty('--gp-surface', `rgba(255, 255, 255, ${alpha})`);
        root.style.setProperty('--gp-surface-hover', `rgba(255, 255, 255, ${hoverAlpha})`);
      } else {
        const alpha = (0.35 + opacityRatio * 0.56).toFixed(3);
        const hoverAlpha = (0.5 + opacityRatio * 0.45).toFixed(3);
        root.style.setProperty('--gp-surface', `rgba(255, 255, 255, ${alpha})`);
        root.style.setProperty('--gp-surface-hover', `rgba(255, 255, 255, ${hoverAlpha})`);
      }

      root.removeAttribute('data-shell');
    }

    if (!settings.animationsEnabled) root.classList.add('reduce-motion');
    else root.classList.remove('reduce-motion');

    root.setAttribute('data-font', settings.fontFamily || 'modern');

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        activeCustomTheme
          ? activeCustomTheme.bgColor
          : settings.theme === 'dark'
            ? '#08090D'
            : '#EEF1F6',
      );
    }

    saveSettings(settings);
  }, [settings, accentHex, activeCustomTheme]);

  useEffect(() => {
    saveCustomThemes(customThemes);
  }, [customThemes]);

  useEffect(() => {
    saveTrackOverrides(trackOverrides);
  }, [trackOverrides]);

  // Persist playlists, favorites, recent history
  useEffect(() => {
    savePlaylists(playlists);
  }, [playlists]);

  useEffect(() => {
    saveFavorites(favoriteIds);
  }, [favoriteIds]);

  useEffect(() => {
    saveRecentIds(recentIds);
  }, [recentIds]);

  useEffect(() => {
    savePlayCounts(playCounts);
  }, [playCounts]);

  // Persist playback snapshot (throttled cleanly)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      savePlaybackSnapshot({
        currentTrackId,
        queueIds,
        currentTime,
        volume,
        shuffle,
        repeat,
        visualizerMode,
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [currentTrackId, queueIds, currentTime, volume, shuffle, repeat, visualizerMode]);

  // Initialize audio engine once
  useEffect(() => {
    const engine = new GlassPodAudioEngine({
      onTimeUpdate: (time, dur) => {
        setCurrentTime(time);
        if (dur > 0) setDuration(dur);
      },
      onEnded: () => {
        handleEndedRef.current();
      },
      onError: (msg) => {
        setIsPlaying(false);
        showToast(msg);
      },
    });
    engine.setVolume(volume);
    engine.setPlaybackRate(settings.playbackSpeed, settings.preservePitch);
    engine.setBassBoost(settings.bassBoostDb);
    engine.setEqBands(settings.eqBands);
    engine.setReverb(settings.reverbPreset, settings.reverbMix);
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep engine volume synced
  useEffect(() => {
    engineRef.current?.setVolume(volume);
  }, [volume]);

  // Keep engine playback speed, pitch mode, bass booster, EQ, and reverb synced
  useEffect(() => {
    engineRef.current?.setPlaybackRate(settings.playbackSpeed, settings.preservePitch);
  }, [settings.playbackSpeed, settings.preservePitch]);

  useEffect(() => {
    engineRef.current?.setBassBoost(settings.bassBoostDb);
  }, [settings.bassBoostDb]);

  useEffect(() => {
    engineRef.current?.setEqBands(settings.eqBands);
  }, [settings.eqBands]);

  useEffect(() => {
    engineRef.current?.setReverb(settings.reverbPreset, settings.reverbMix);
  }, [settings.reverbPreset, settings.reverbMix]);

  const handleExportBackup = useCallback(() => {
    try {
      const payload = {
        app: 'BETA_POD' as const,
        version: 1 as const,
        exportedAt: new Date().toISOString(),
        settings,
        customThemes,
        playlists,
        favorites: favoriteIds,
        recentIds,
        playCounts,
        hiddenStarterIds,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `beta-pod-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(
        isFaRef.current ? 'فایل پشتیبان دانلود شد.' : 'Backup file downloaded.',
      );
    } catch {
      showToast(
        isFaRef.current ? 'خطا در تهیه فایل پشتیبان.' : 'Could not export backup.',
      );
    }
  }, [settings, customThemes, playlists, favoriteIds, recentIds, playCounts, hiddenStarterIds, showToast]);

  const handleImportBackup = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = parseAndValidateBackup(text);
        if (!parsed) {
          showToast(
            isFaRef.current
              ? 'فایل پشتیبان معتبر نیست.'
              : 'Invalid BETA POD backup file.',
          );
          return;
        }
        setSettings((prev) => {
          const merged = { ...prev, ...parsed.settings };
          if (!Array.isArray(merged.eqBands) || merged.eqBands.length !== 5) {
            merged.eqBands = [0, 0, 0, 0, 0];
          } else {
            merged.eqBands = merged.eqBands.map((v) =>
              typeof v === 'number' && Number.isFinite(v) ? Math.max(-12, Math.min(12, v)) : 0,
            ) as [number, number, number, number, number];
          }
          merged.bassBoostDb =
            typeof merged.bassBoostDb === 'number' && Number.isFinite(merged.bassBoostDb)
              ? Math.max(0, Math.min(24, merged.bassBoostDb))
              : 0;
          merged.reverbMix =
            typeof merged.reverbMix === 'number' && Number.isFinite(merged.reverbMix)
              ? Math.max(0, Math.min(100, merged.reverbMix))
              : 35;
          merged.lyricsBlur =
            typeof merged.lyricsBlur === 'number' && Number.isFinite(merged.lyricsBlur)
              ? Math.max(0, Math.min(8, merged.lyricsBlur))
              : 2;
          return merged;
        });
        if (parsed.customThemes) setCustomThemes(parsed.customThemes);
        if (parsed.playlists) setPlaylists(parsed.playlists);
        if (parsed.favorites) setFavoriteIds(parsed.favorites);
        if (parsed.recentIds) setRecentIds(parsed.recentIds);
        if (parsed.playCounts) setPlayCounts(parsed.playCounts);
        if (parsed.hiddenStarterIds) setHiddenStarterIds(parsed.hiddenStarterIds);
        showToast(
          isFaRef.current
            ? 'تنظیمات و پلی‌لیست‌ها با موفقیت بازیابی شدند.'
            : 'Settings and playlists restored successfully.',
        );
      };
      reader.onerror = () => {
        showToast(
          isFaRef.current ? 'خطا در خواندن فایل پشتیبان.' : 'Could not read backup file.',
        );
      };
      reader.readAsText(file);
    },
    [showToast],
  );

  const recordRecent = useCallback((trackId: string) => {
    setRecentIds((prev) => [trackId, ...prev.filter((id) => id !== trackId)].slice(0, 40));
  }, []);

  const incrementPlayCount = useCallback((trackId: string) => {
    setPlayCounts((prev) => ({
      ...prev,
      [trackId]: (prev[trackId] ?? 0) + 1,
    }));
  }, []);

  const playTrack = useCallback(
    async (track: Track, newQueue?: Track[], startAt = 0) => {
      if (recorderOpenRef.current && currentTrackId && track.id !== currentTrackId) {
        return;
      }
      if (newQueue && newQueue.length > 0) {
        setQueueIds(newQueue.map((t) => t.id));
      } else {
        setQueueIds((prev) => (prev.includes(track.id) ? prev : [...prev, track.id]));
      }
      setCurrentTrackId(track.id);
      setCurrentTime(startAt);
      setDuration(track.duration);
      setIsPlaying(true);
      recordRecent(track.id);
      await engineRef.current?.loadAndPlay(track, startAt);
    },
    [recordRecent, currentTrackId],
  );

  const handleTogglePlayPause = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isPlaying) {
      engine.pause();
      setIsPlaying(false);
      return;
    }
    if (!currentTrack) {
      const first = allTracks[0];
      if (first) await playTrack(first, allTracks);
      return;
    }
    // If engine has not loaded this track yet (e.g. fresh page reload), loadAndPlay at saved currentTime
    if (currentTime > 0 && currentTime < currentTrack.duration - 1) {
      await engine.loadAndPlay(currentTrack, currentTime);
    } else {
      await engine.loadAndPlay(currentTrack, 0);
    }
    setIsPlaying(true);
    recordRecent(currentTrack.id);
  }, [isPlaying, currentTrack, allTracks, playTrack, currentTime, recordRecent]);

  const handleNext = useCallback(() => {
    if (recorderOpenRef.current) return;
    if (queueTracks.length === 0) return;
    if (shuffle && queueTracks.length > 1) {
      const candidates = queueTracks.filter((t) => t.id !== currentTrackId);
      const next = candidates[Math.floor(Math.random() * candidates.length)];
      if (next) void playTrack(next);
      return;
    }
    const idx = queueTracks.findIndex((t) => t.id === currentTrackId);
    const nextIdx = (idx + 1) % queueTracks.length;
    if (idx === queueTracks.length - 1 && repeat === 'off') {
      engineRef.current?.pause();
      setIsPlaying(false);
      setCurrentTime(0);
      return;
    }
    const next = queueTracks[nextIdx];
    if (next) void playTrack(next);
  }, [queueTracks, shuffle, currentTrackId, repeat, playTrack]);

  const handlePrev = useCallback(() => {
    if (recorderOpenRef.current) {
      if (currentTrack) {
        engineRef.current?.seek(0);
        setCurrentTime(0);
      }
      return;
    }
    if (currentTime > 4 && currentTrack) {
      engineRef.current?.seek(0);
      setCurrentTime(0);
      return;
    }
    if (queueTracks.length === 0) return;
    const idx = queueTracks.findIndex((t) => t.id === currentTrackId);
    const prevIdx = idx <= 0 ? queueTracks.length - 1 : idx - 1;
    const prev = queueTracks[prevIdx];
    if (prev) void playTrack(prev);
  }, [currentTime, currentTrack, queueTracks, currentTrackId, playTrack]);

  useEffect(() => {
    handleEndedRef.current = () => {
      if (currentTrack && !recorderOpenRef.current) {
        incrementPlayCount(currentTrack.id);
      }
      if ((recorderOpenRef.current || repeat === 'one') && currentTrack) {
        void playTrack(currentTrack, undefined, 0);
      } else {
        handleNext();
      }
    };
  }, [repeat, currentTrack, playTrack, handleNext, incrementPlayCount]);

  // Bind lock-screen / hardware media keys
  useEffect(() => {
    engineRef.current?.bindMediaSessionHandlers({
      onPlay: () => {
        if (!isPlaying) void handleTogglePlayPause();
      },
      onPause: () => {
        if (isPlaying) {
          engineRef.current?.pause();
          setIsPlaying(false);
        }
      },
      onPrev: handlePrev,
      onNext: handleNext,
      onSeek: (time) => {
        engineRef.current?.seek(time);
        setCurrentTime(time);
      },
    });
  }, [isPlaying, handleTogglePlayPause, handlePrev, handleNext]);

  const handleShufflePlay = useCallback(
    (pool: Track[]) => {
      if (pool.length === 0) return;
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      setShuffle(true);
      void playTrack(shuffled[0], shuffled);
    },
    [playTrack],
  );

  const handleSeek = useCallback((seconds: number) => {
    engineRef.current?.seek(seconds);
    setCurrentTime(seconds);
  }, []);

  const handleToggleFavorite = useCallback((trackId: string) => {
    setFavoriteIds((prev) =>
      prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [trackId, ...prev],
    );
  }, []);

  const handlePlayNext = useCallback(
    (track: Track) => {
      setQueueIds((prev) => {
        const filtered = prev.filter((id) => id !== track.id);
        const curIdx = currentTrackId ? filtered.indexOf(currentTrackId) : -1;
        if (curIdx >= 0) {
          filtered.splice(curIdx + 1, 0, track.id);
          return filtered;
        }
        return [track.id, ...filtered];
      });
      showToast(
        isFaRef.current
          ? `«${track.title}» برای پخش بعدی اضافه شد`
          : `Queued "${track.title}" to play next`,
      );
    },
    [currentTrackId, showToast],
  );

  const handleAddToQueue = useCallback(
    (track: Track) => {
      setQueueIds((prev) => (prev.includes(track.id) ? prev : [...prev, track.id]));
      showToast(
        isFaRef.current
          ? `«${track.title}» به صف پخش اضافه شد`
          : `Added "${track.title}" to queue`,
      );
    },
    [showToast],
  );

  const handleRemoveFromQueue = useCallback((trackId: string) => {
    setQueueIds((prev) => prev.filter((id) => id !== trackId));
  }, []);

  // Shared local audio importer (used by file picker, folder picker, and auto-rescan)
  const importAudioFiles = useCallback(
    async (
      files: File[],
      opts?: {
        silentIfEmpty?: boolean;
        navigateToMusic?: boolean;
        parentHandles?: WeakMap<File, FileSystemDirectoryHandle>;
      },
    ): Promise<{ added: number; duplicates: number; skipped: number }> => {
      if (files.length === 0) return { added: 0, duplicates: 0, skipped: 0 };

      const existingKeys = new Set(
        localTracksRef.current.map((t) => `${(t.fileName || '').toLowerCase()}::${t.fileSize ?? 0}`),
      );

      const audioCandidates: File[] = [];
      let skippedCount = 0;
      let duplicateCount = 0;

      for (const file of files) {
        if (!isAudioFile(file)) {
          skippedCount += 1;
          continue;
        }
        const key = `${(file.name || '').toLowerCase()}::${file.size}`;
        if (existingKeys.has(key)) {
          duplicateCount += 1;
          continue;
        }
        existingKeys.add(key);
        audioCandidates.push(file);
      }

      if (audioCandidates.length === 0) {
        if (!opts?.silentIfEmpty) {
          if (duplicateCount > 0) {
            showToast(
              isFaRef.current
                ? `همه ${duplicateCount} آهنگ قبلاً در پلیر اضافه شده‌اند.`
                : `All ${duplicateCount} songs are already in your player.`,
            );
          } else {
            showToast(
              isFaRef.current
                ? 'فایل صوتی پشتیبانی‌شده‌ای پیدا نشد.'
                : 'No supported audio files found.',
            );
          }
        }
        return { added: 0, duplicates: duplicateCount, skipped: skippedCount };
      }

      cancelScanRef.current = false;
      resetDbWriteBreaker();
      const isLargeBatch = audioCandidates.length > 20;

      setScanProgress((prev) => ({
        ...prev,
        active: true,
        phase: 'importing',
        filesFound: Math.max(prev.filesFound, audioCandidates.length),
        imported: 0,
        totalToImport: audioCandidates.length,
      }));

      let addedCount = 0;
      let memoryOnlyCount = 0;
      let switchedToMusic = false;
      let cancelledByUser = false;
      let pendingBatch: Track[] = [];

      const flushBatch = () => {
        if (pendingBatch.length === 0) return;
        const batch = pendingBatch;
        pendingBatch = [];
        setLocalTracks((prev) => {
          const merged = [...batch, ...prev];
          localTracksRef.current = merged;
          return merged;
        });
        setQueueIds((prev) => [...batch.map((t) => t.id), ...prev]);
        if (!switchedToMusic && opts?.navigateToMusic !== false) {
          switchedToMusic = true;
          setRoute('music');
        }
      };

      try {
        for (let i = 0; i < audioCandidates.length; i += 1) {
          if (cancelScanRef.current) {
            cancelledByUser = true;
            break;
          }

          const file = audioCandidates[i];
          const fallbackTitle = (file.name || 'Untitled Track').replace(/\.[^.]+$/, '') || 'Untitled Track';
          let tags: {
            title?: string;
            artist?: string;
            album?: string;
            genre?: string;
            year?: number;
            artwork?: string;
          } = {};
          let fileDuration = 0;

          try {
            const parsed = await Promise.race([
              parseAudioFileMetadata(file, { skipDurationProbe: isLargeBatch }),
              new Promise<{ tags: typeof tags; duration: number }>((resolve) =>
                window.setTimeout(() => resolve({ tags: {}, duration: 0 }), 1500),
              ),
            ]);
            tags = parsed.tags || {};
            fileDuration = parsed.duration || 0;
          } catch {
            // Keep filename fallback if metadata parsing fails
          }

          if (cancelScanRef.current) {
            cancelledByUser = true;
            break;
          }

          const ext = file.name.includes('.')
            ? file.name.split('.').pop()?.toLowerCase() || 'audio'
            : 'audio';
          const track: Track = {
            id: `local-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
            title: tags.title || fallbackTitle,
            artist: tags.artist || 'Local Artist',
            album: tags.album || 'Imported Library',
            genre: tags.genre || 'Local',
            duration: fileDuration > 0 ? fileDuration : 180,
            year: tags.year,
            artwork: tags.artwork,
            artworkGradient: ['#1f2d44', '#0b0e15', '#83bfff'],
            sourceType: 'local',
            fileName: file.name,
            fileFormat: ext,
            fileSize: file.size,
            addedAt: Date.now(),
          };

          const { persisted } = await saveLocalTrackToDb(track, file);
          if (!persisted) {
            memoryOnlyCount += 1;
          } else {
            const parentHandle = opts?.parentHandles?.get(file);
            if (parentHandle) {
              void saveTrackParentHandle(track.id, parentHandle);
            }
          }

          pendingBatch.push(track);
          addedCount += 1;

          if (pendingBatch.length >= 3 || i === audioCandidates.length - 1) {
            flushBatch();
          }

          setScanProgress((prev) => ({
            ...prev,
            imported: i + 1,
          }));
          if (i % 2 === 0 || i === audioCandidates.length - 1) {
            await new Promise<void>((r) => window.setTimeout(r, 0));
          }
        }
        flushBatch();
      } finally {
        cancelScanRef.current = false;
        setScanProgress(IDLE_SCAN_PROGRESS);
      }

      if (addedCount > 0) {
        setPermissionDenied(false);
        savePermissionDenied(false);
        setDeniedBannerDismissed(false);
        const dupPart =
          duplicateCount > 0
            ? isFaRef.current
              ? ` (${duplicateCount} تکراری)`
              : ` (${duplicateCount} duplicates)`
            : '';
        const cancelPart = cancelledByUser
          ? isFaRef.current
            ? ' · متوقف شد'
            : ' · stopped'
          : '';
        const memPart =
          memoryOnlyCount > 0
            ? isFaRef.current
              ? ` · ${memoryOnlyCount} مورد موقت`
              : ` · ${memoryOnlyCount} temporary`
            : '';
        showToast(
          isFaRef.current
            ? `${addedCount} آهنگ اضافه شد${dupPart}${memPart}${cancelPart}`
            : `Added ${addedCount} ${addedCount === 1 ? 'song' : 'songs'}${dupPart}${memPart}${cancelPart}`,
        );
      } else if (!opts?.silentIfEmpty && !cancelledByUser) {
        showToast(
          isFaRef.current
            ? 'فایل صوتی قابل پخش پیدا نشد.'
            : 'No playable audio files found.',
        );
      }

      return { added: addedCount, duplicates: duplicateCount, skipped: skippedCount };
    },
    [showToast],
  );

  // Recursively scan a FileSystemDirectoryHandle for all supported audio files
  const scanDirectoryHandle = useCallback(
    async (
      dirHandle: FileSystemDirectoryHandle,
      opts?: { silentIfEmpty?: boolean; navigateToMusic?: boolean },
    ) => {
      let foldersScanned = 0;
      const collected: File[] = [];
      const parentHandles = new WeakMap<File, FileSystemDirectoryHandle>();
      cancelScanRef.current = false;
      setScanProgress({
        active: true,
        phase: 'walking',
        foldersScanned: 0,
        filesFound: 0,
        imported: 0,
        totalToImport: 0,
      });

      const walk = async (handle: FileSystemDirectoryHandle, depth = 0) => {
        if (depth > 10 || cancelScanRef.current) return;
        foldersScanned += 1;
        if (foldersScanned % 4 === 0) {
          setScanProgress((prev) => ({
            ...prev,
            foldersScanned,
            filesFound: collected.length,
          }));
          await new Promise<void>((r) => window.setTimeout(r, 0));
        }

        try {
          const iter = (
            handle as unknown as {
              values: () => AsyncIterable<FileSystemHandle>;
            }
          ).values();
          for await (const entry of iter) {
            if (cancelScanRef.current) return;
            if (entry.kind === 'file') {
              if (!SUPPORTED_EXT_RE.test(entry.name)) continue;
              try {
                const file = await Promise.race([
                  (entry as FileSystemFileHandle).getFile(),
                  new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
                ]);
                if (file && isAudioFile(file)) {
                  parentHandles.set(file, handle);
                  collected.push(file);
                }
              } catch {
                // Skip unreadable file
              }
            } else if (entry.kind === 'directory') {
              const lowerName = entry.name.toLowerCase();
              if (SKIP_DIR_NAMES.has(lowerName) || lowerName.startsWith('.')) {
                continue;
              }
              await walk(entry as FileSystemDirectoryHandle, depth + 1);
            }
          }
        } catch {
          // Skip restricted system directory
        }
      };

      try {
        await walk(dirHandle, 0);
      } catch {
        // Continue with whatever files were collected
      }

      setScanProgress((prev) => ({
        ...prev,
        foldersScanned,
        filesFound: collected.length,
      }));

      if (collected.length === 0) {
        setScanProgress(IDLE_SCAN_PROGRESS);
        if (!opts?.silentIfEmpty) {
          showToast(
            isFaRef.current
              ? 'هیچ فایل صوتی در این پوشه پیدا نشد.'
              : 'No audio files found in this folder.',
          );
        }
        return { added: 0, duplicates: 0, skipped: 0 };
      }

      return importAudioFiles(collected, { ...opts, parentHandles });
    },
    [importAudioFiles, showToast],
  );

  // Local Music Import (multi-file picker)
  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const files = Array.from(input.files ?? []);
    window.setTimeout(() => {
      try {
        input.value = '';
      } catch {
        // Ignore
      }
    }, 0);
    if (files.length === 0) return;
    await importAudioFiles(files);
    setPermissionModalOpen(false);
  };

  // Fallback full-folder import (webkitdirectory for browsers/iframes without showDirectoryPicker)
  const handleFolderSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const files = Array.from(input.files ?? []);
    window.setTimeout(() => {
      try {
        input.value = '';
      } catch {
        // Ignore
      }
    }, 0);
    if (files.length === 0) return;
    const result = await importAudioFiles(files);
    setPermissionModalOpen(false);
    if (result.added === 0 && result.duplicates === 0) {
      showToast(
        isFaRef.current
          ? 'هیچ موزیکی در پوشه انتخاب‌شده پیدا نشد.'
          : 'No music found in the selected folder.',
      );
    }
  };

  const triggerFallbackFolderInput = useCallback(() => {
    if (folderInputRef.current) {
      folderInputRef.current.click();
    } else {
      fileInputRef.current?.click();
    }
  }, []);

  const handlePickMusicFolder = useCallback(
    async (opts?: { closePermissionModalOnFinish?: boolean }) => {
      const picker = (
        window as unknown as {
          showDirectoryPicker?: (opts?: {
            mode?: 'read';
            startIn?: 'music' | 'downloads' | 'documents';
          }) => Promise<FileSystemDirectoryHandle>;
        }
      ).showDirectoryPicker;

      // Cross-origin iframes (and browsers without showDirectoryPicker) block it;
      // invoke <input webkitdirectory> synchronously so user activation is preserved.
      if (!picker || isRunningInIframe()) {
        triggerFallbackFolderInput();
        return;
      }

      try {
        const dirHandle = await picker({ mode: 'read', startIn: 'music' });
        await saveMusicDirHandle(dirHandle);
        await scanDirectoryHandle(dirHandle, { navigateToMusic: true });
        if (opts?.closePermissionModalOnFinish) {
          setPermissionModalOpen(false);
        }
      } catch (err) {
        setScanProgress(IDLE_SCAN_PROGRESS);
        const errName = (err as { name?: string })?.name;
        if (errName === 'AbortError' || errName === 'NotAllowedError') {
          setPermissionDenied(true);
          savePermissionDenied(true);
          setDeniedBannerDismissed(false);
          showToast(
            isFaRef.current
              ? 'در صورت اسکن نکردن خودکار باید به صورت دستی وارد کنید'
              : 'If automatic scanning is denied, please import songs manually.',
          );
          return;
        }
        try {
          const dirHandle = await picker({ mode: 'read' });
          await saveMusicDirHandle(dirHandle);
          await scanDirectoryHandle(dirHandle, { navigateToMusic: true });
          if (opts?.closePermissionModalOnFinish) {
            setPermissionModalOpen(false);
          }
        } catch (retryErr) {
          setScanProgress(IDLE_SCAN_PROGRESS);
          const retryName = (retryErr as { name?: string })?.name;
          if (retryName !== 'AbortError') {
            showToast(
              isFaRef.current
                ? 'در حال باز کردن انتخابگر پوشه جایگزین...'
                : 'Opening fallback folder picker...',
            );
            triggerFallbackFolderInput();
          }
        }
      }
    },
    [scanDirectoryHandle, showToast, triggerFallbackFolderInput],
  );

  // Auto-rescan saved folder on subsequent launches if permission is already granted
  useEffect(() => {
    let cancelled = false;
    const autoScanSavedFolder = async () => {
      const savedHandle = await loadMusicDirHandle();
      if (!savedHandle || cancelled) return;
      const permApi = savedHandle as unknown as {
        queryPermission?: (opts: { mode: 'read' }) => Promise<PermissionState>;
      };
      if (typeof permApi.queryPermission !== 'function') return;
      try {
        const state = await permApi.queryPermission({ mode: 'read' });
        if (state === 'granted' && !cancelled) {
          await scanDirectoryHandle(savedHandle, {
            silentIfEmpty: true,
            navigateToMusic: false,
          });
        }
      } catch {
        // Ignore silent auto-rescan failures
      }
    };
    const timer = window.setTimeout(() => {
      void autoScanSavedFolder();
    }, 800);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [scanDirectoryHandle]);

  const handleDeleteLocalTrack = useCallback(
    async (trackId: string, opts?: { deleteFromDevice?: boolean }) => {
      const targetTrack = localTracksRef.current.find((t) => t.id === trackId);
      let deviceStatus: 'none' | 'deleted' | 'denied' | 'unsupported' = 'none';

      if (opts?.deleteFromDevice && targetTrack?.fileName) {
        const fileName = targetTrack.fileName;
        const canFsWrite =
          typeof window !== 'undefined' &&
          !isRunningInIframe() &&
          typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker ===
            'function';

        let handle: FileSystemDirectoryHandle | null =
          (await loadTrackParentHandle(trackId)) ?? (await loadMusicDirHandle());

        if (!handle && canFsWrite) {
          try {
            const picker = (
              window as unknown as {
                showDirectoryPicker: (opts?: {
                  mode?: 'readwrite';
                  startIn?: 'music' | 'downloads' | 'documents';
                }) => Promise<FileSystemDirectoryHandle>;
              }
            ).showDirectoryPicker;
            handle = await picker({ mode: 'readwrite', startIn: 'music' });
          } catch (err) {
            if ((err as { name?: string })?.name === 'AbortError') {
              showToast(
                isFaRef.current
                  ? 'اجازه دسترسی برای حذف از دستگاه داده نشد.'
                  : 'Permission to delete from device was denied.',
              );
              return;
            }
            handle = null;
          }
        }

        if (handle) {
          try {
            const permApi = handle as unknown as {
              queryPermission?: (opts: { mode: 'readwrite' }) => Promise<PermissionState>;
              requestPermission?: (opts: { mode: 'readwrite' }) => Promise<PermissionState>;
              removeEntry?: (name: string) => Promise<void>;
            };
            let state: PermissionState = 'granted';
            if (typeof permApi.queryPermission === 'function') {
              state = await permApi.queryPermission({ mode: 'readwrite' });
            }
            if (state !== 'granted' && typeof permApi.requestPermission === 'function') {
              state = await permApi.requestPermission({ mode: 'readwrite' });
            }
            if (state !== 'granted') {
              deviceStatus = 'denied';
              showToast(
                isFaRef.current
                  ? 'اجازه دسترسی برای حذف از دستگاه داده نشد.'
                  : 'Permission to delete from device was denied.',
              );
              return;
            }

            // Try removing directly from the parent handle first, else search recursively
            let deleted = false;
            const tryRemoveRecursive = async (
              dir: FileSystemDirectoryHandle,
              depth = 0,
            ): Promise<boolean> => {
              const d = dir as unknown as {
                removeEntry?: (name: string) => Promise<void>;
                values: () => AsyncIterable<FileSystemHandle>;
              };
              try {
                if (typeof d.removeEntry === 'function') {
                  await d.removeEntry(fileName);
                  return true;
                }
              } catch {
                // Not in this folder directly; continue searching subfolders
              }
              if (depth >= 6) return false;
              try {
                for await (const entry of d.values()) {
                  if (entry.kind === 'directory') {
                    const lowerName = entry.name.toLowerCase();
                    if (SKIP_DIR_NAMES.has(lowerName) || lowerName.startsWith('.')) continue;
                    const found = await tryRemoveRecursive(
                      entry as FileSystemDirectoryHandle,
                      depth + 1,
                    );
                    if (found) return true;
                  }
                }
              } catch {
                // Skip unreadable dir
              }
              return false;
            };

            deleted = await tryRemoveRecursive(handle, 0);
            deviceStatus = deleted ? 'deleted' : 'unsupported';
          } catch (err) {
            if ((err as { name?: string })?.name === 'AbortError') {
              showToast(
                isFaRef.current
                  ? 'اجازه دسترسی برای حذف از دستگاه داده نشد.'
                  : 'Permission to delete from device was denied.',
              );
              return;
            }
            deviceStatus = 'unsupported';
          }
        } else {
          deviceStatus = 'unsupported';
        }
      }

      const isStarterTrack = STARTER_TRACKS.some((t) => t.id === trackId);
      if (isStarterTrack) {
        setHiddenStarterIds((prev) => (prev.includes(trackId) ? prev : [...prev, trackId]));
      } else {
        await deleteTrackParentHandle(trackId);
        await deleteLocalTrackFromDb(trackId);
        setLocalTracks((prev) => {
          const next = prev.filter((t) => t.id !== trackId);
          localTracksRef.current = next;
          return next;
        });
      }
      setFavoriteIds((prev) => prev.filter((id) => id !== trackId));
      setRecentIds((prev) => prev.filter((id) => id !== trackId));
      setQueueIds((prev) => prev.filter((id) => id !== trackId));
      setTrackOverrides((prev) => {
        if (!(trackId in prev)) return prev;
        const next = { ...prev };
        delete next[trackId];
        return next;
      });
      setCoverImageUrls((prev) => {
        if (!(trackId in prev)) return prev;
        URL.revokeObjectURL(prev[trackId]);
        const next = { ...prev };
        delete next[trackId];
        coverImageUrlsRef.current = next;
        return next;
      });
      setCoverVideoUrls((prev) => {
        if (!(trackId in prev)) return prev;
        URL.revokeObjectURL(prev[trackId]);
        const next = { ...prev };
        delete next[trackId];
        coverVideoUrlsRef.current = next;
        return next;
      });
      setPlaylists((prev) =>
        prev.map((pl) => ({
          ...pl,
          trackIds: pl.trackIds.filter((id) => id !== trackId),
        })),
      );
      if (currentTrackId === trackId) {
        engineRef.current?.stop();
        setIsPlaying(false);
        const remainingLocal = localTracksRef.current.filter((t) => t.id !== trackId);
        const remainingStarters = STARTER_TRACKS.filter(
          (t) => t.id !== trackId && !hiddenStarterIds.includes(t.id),
        );
        const nextTrack = remainingLocal[0] ?? remainingStarters[0] ?? null;
        setCurrentTrackId(nextTrack ? nextTrack.id : null);
      }

      if (deviceStatus === 'deleted') {
        showToast(
          isFaRef.current
            ? 'آهنگ از پلیر و دستگاه حذف شد.'
            : 'Track deleted from player and device.',
        );
      } else if (deviceStatus === 'unsupported') {
        showToast(
          isFaRef.current
            ? 'از پلیر حذف شد. مرورگر اجازه حذف مستقیم فایل از حافظه را نداد.'
            : 'Removed from player. Browser did not allow deleting the device file directly.',
        );
      } else {
        showToast(
          isFaRef.current ? 'آهنگ از پلیر حذف شد.' : 'Track removed from player.',
        );
      }
    },
    [currentTrackId, hiddenStarterIds, showToast],
  );

  const handleSaveTrackEdit = useCallback(
    async (
      trackId: string,
      override: TrackOverride,
      videoBlob?: Blob | null,
      coverImageBlob?: Blob | null,
    ) => {
      if (coverImageBlob === null) {
        await deleteCoverImageFromDb(trackId);
        setCoverImageUrls((prev) => {
          if (!(trackId in prev)) return prev;
          URL.revokeObjectURL(prev[trackId]);
          const next = { ...prev };
          delete next[trackId];
          coverImageUrlsRef.current = next;
          return next;
        });
      } else if (coverImageBlob instanceof Blob) {
        await saveCoverImageToDb(trackId, coverImageBlob);
        const url = URL.createObjectURL(coverImageBlob);
        setCoverImageUrls((prev) => {
          if (prev[trackId]) URL.revokeObjectURL(prev[trackId]);
          const next = { ...prev, [trackId]: url };
          coverImageUrlsRef.current = next;
          return next;
        });
      }

      if (videoBlob === null) {
        await deleteCoverVideoFromDb(trackId);
        setCoverVideoUrls((prev) => {
          if (!(trackId in prev)) return prev;
          URL.revokeObjectURL(prev[trackId]);
          const next = { ...prev };
          delete next[trackId];
          coverVideoUrlsRef.current = next;
          return next;
        });
      } else if (videoBlob instanceof Blob) {
        await saveCoverVideoToDb(trackId, videoBlob);
        const url = URL.createObjectURL(videoBlob);
        setCoverVideoUrls((prev) => {
          if (prev[trackId]) URL.revokeObjectURL(prev[trackId]);
          const next = { ...prev, [trackId]: url };
          coverVideoUrlsRef.current = next;
          return next;
        });
      }

      setTrackOverrides((prev) => {
        const existing = prev[trackId];
        const merged: TrackOverride = {
          ...existing,
          ...override,
          artworkRemoved:
            override.artworkRemoved !== undefined
              ? override.artworkRemoved
              : existing?.artworkRemoved,
          // Remove legacy base64 artwork once stored in IndexedDB or explicitly deleted
          ...(coverImageBlob instanceof Blob || coverImageBlob === null
            ? { artwork: undefined }
            : {}),
        };
        return {
          ...prev,
          [trackId]: merged,
        };
      });
      showToast(
        isFaRef.current
          ? 'کاور و مشخصات آهنگ ذخیره شد.'
          : 'Cover and song details saved.',
      );
    },
    [showToast],
  );

  const handleResetTrackEdit = useCallback(
    async (trackId: string) => {
      await deleteCoverImageFromDb(trackId);
      await deleteCoverVideoFromDb(trackId);
      setCoverImageUrls((prev) => {
        if (!(trackId in prev)) return prev;
        URL.revokeObjectURL(prev[trackId]);
        const next = { ...prev };
        delete next[trackId];
        coverImageUrlsRef.current = next;
        return next;
      });
      setCoverVideoUrls((prev) => {
        if (!(trackId in prev)) return prev;
        URL.revokeObjectURL(prev[trackId]);
        const next = { ...prev };
        delete next[trackId];
        coverVideoUrlsRef.current = next;
        return next;
      });
      setTrackOverrides((prev) => {
        const next = { ...prev };
        delete next[trackId];
        return next;
      });
      showToast(
        isFaRef.current
          ? 'اطلاعات اصلی آهنگ بازیابی شد.'
          : 'Restored original song details.',
      );
    },
    [showToast],
  );

  const handleClearLocalTracks = useCallback(async () => {
    await clearAllLocalTracksFromDb();
    const localSet = new Set(localTracks.map((t) => t.id));
    setLocalTracks([]);
    localTracksRef.current = [];
    setFavoriteIds((prev) => prev.filter((id) => !localSet.has(id)));
    setRecentIds((prev) => prev.filter((id) => !localSet.has(id)));
    const visibleStarters = STARTER_TRACKS.filter((t) => !hiddenStarterIds.includes(t.id));
    setQueueIds(visibleStarters.map((t) => t.id));
    if (currentTrackId && localSet.has(currentTrackId)) {
      engineRef.current?.stop();
      setIsPlaying(false);
      setCurrentTrackId(visibleStarters[0]?.id ?? null);
    }
    showToast(
      isFaRef.current
        ? 'همه آهنگ‌های محلی پاک شدند.'
        : 'Cleared all imported local tracks.',
    );
  }, [localTracks, hiddenStarterIds, currentTrackId, showToast]);

  const handleRescanLibrary = useCallback(async () => {
    const savedHandle = await loadMusicDirHandle();
    if (savedHandle) {
      const permApi = savedHandle as unknown as {
        queryPermission?: (opts: { mode: 'read' }) => Promise<PermissionState>;
        requestPermission?: (opts: { mode: 'read' }) => Promise<PermissionState>;
      };
      try {
        let state: PermissionState = 'prompt';
        if (typeof permApi.queryPermission === 'function') {
          state = await permApi.queryPermission({ mode: 'read' });
        }
        if (state !== 'granted' && typeof permApi.requestPermission === 'function') {
          state = await permApi.requestPermission({ mode: 'read' });
        }
        if (state === 'granted') {
          await scanDirectoryHandle(savedHandle, { navigateToMusic: false });
          return;
        }
      } catch {
        await clearMusicDirHandle();
      }
    }
    const stored = await loadLocalTracksFromDb();
    setLocalTracks(stored);
    showToast(
      isFaRef.current
        ? `کتابخانه بروزرسانی شد: ${stored.length + STARTER_TRACKS.length} آهنگ`
        : `Library refreshed: ${stored.length + STARTER_TRACKS.length} songs`,
    );
  }, [scanDirectoryHandle, showToast]);

  // Playlist mutations
  const handleCreatePlaylist = useCallback(
    (name: string) => {
      const created: Playlist = {
        id: `pl-${Date.now()}`,
        name,
        trackIds: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setPlaylists((prev) => [created, ...prev]);
      showToast(
        isFaRef.current
          ? `پلی‌لیست «${name}» ساخته شد`
          : `Created playlist "${name}"`,
      );
    },
    [showToast],
  );

  const handleRenamePlaylist = useCallback((id: string, name: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => (pl.id === id ? { ...pl, name, updatedAt: Date.now() } : pl)),
    );
  }, []);

  const handleDeletePlaylist = useCallback(
    (id: string) => {
      setPlaylists((prev) => prev.filter((pl) => pl.id !== id));
      showToast(isFaRef.current ? 'پلی‌لیست حذف شد.' : 'Playlist deleted.');
    },
    [showToast],
  );

  const handleAddTrackToPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId && !pl.trackIds.includes(trackId)
            ? { ...pl, trackIds: [...pl.trackIds, trackId], updatedAt: Date.now() }
            : pl,
        ),
      );
      showToast(
        isFaRef.current ? 'آهنگ به پلی‌لیست اضافه شد.' : 'Added track to playlist.',
      );
    },
    [showToast],
  );

  const handleRemoveTrackFromPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId
            ? {
                ...pl,
                trackIds: pl.trackIds.filter((id) => id !== trackId),
                updatedAt: Date.now(),
              }
            : pl,
        ),
      );
    },
    [],
  );

  const handleReorderTrack = useCallback(
    (playlistId: string, fromIdx: number, toIdx: number) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (toIdx < 0 || toIdx >= pl.trackIds.length) return pl;
          const copy = [...pl.trackIds];
          const [moved] = copy.splice(fromIdx, 1);
          copy.splice(toIdx, 0, moved);
          return { ...pl, trackIds: copy, updatedAt: Date.now() };
        }),
      );
    },
    [],
  );

  // Sorted list helper for click wheel scrubbing in Music Library
  const sortedLibraryTracks = useMemo(() => {
    let arr = [...allTracks];
    if (route === 'favorites') {
      arr = arr.filter((t) => favoritesSet.has(t.id));
    } else if (route === 'recent') {
      arr = recentIds
        .map((id) => tracksById.get(id))
        .filter((t): t is Track => Boolean(t));
      return arr;
    }
    arr.sort((a, b) => {
      if (settings.sortBy === 'title-desc') return compareTracksByTitle(b.title, a.title);
      if (settings.sortBy === 'artist-asc') return compareTracksByTitle(a.artist, b.artist);
      if (settings.sortBy === 'album-asc') return compareTracksByTitle(a.album, b.album);
      if (settings.sortBy === 'recent') return b.addedAt - a.addedAt;
      return compareTracksByTitle(a.title, b.title);
    });
    return arr;
  }, [allTracks, route, favoritesSet, recentIds, tracksById, settings.sortBy]);

  // Click wheel interactions synchronized with current route
  const handleWheelScrollStep = useCallback(
    (direction: 1 | -1) => {
      if (route === 'now-playing') {
        setVolume((v) => Math.max(0, Math.min(1, Number((v + direction * 0.05).toFixed(2)))));
        return;
      }
      if (route === 'music' || route === 'favorites' || route === 'recent') {
        const len = Math.max(1, sortedLibraryTracks.length);
        setHighlightedTrackIndex((prev) => {
          if (prev < 0) return direction > 0 ? 0 : len - 1;
          return (prev + direction + len) % len;
        });
        return;
      }
      setSelectedMenuIndex((prev) => {
        const len = HOME_MENU_ROUTES.length;
        return (prev + direction + len) % len;
      });
    },
    [route, sortedLibraryTracks.length],
  );

  const handleWheelMenu = useCallback(() => {
    setHighlightedTrackIndex(-1);
    setRoute('home');
  }, []);

  const handleWheelSelect = useCallback(() => {
    if (route === 'home') {
      const target = HOME_MENU_ROUTES[selectedMenuIndex];
      if (target) setRoute(target.id);
      return;
    }
    if (route === 'now-playing') {
      setVisualizerMode((prev) =>
        prev === 'bars' ? 'waveform' : prev === 'waveform' ? 'circular' : 'bars',
      );
      return;
    }
    if (
      (route === 'music' || route === 'favorites' || route === 'recent') &&
      highlightedTrackIndex >= 0 &&
      sortedLibraryTracks[highlightedTrackIndex]
    ) {
      void playTrack(sortedLibraryTracks[highlightedTrackIndex], sortedLibraryTracks);
      return;
    }
    const target = HOME_MENU_ROUTES[selectedMenuIndex];
    if (target) setRoute(target.id);
  }, [route, selectedMenuIndex, highlightedTrackIndex, sortedLibraryTracks, playTrack]);

  const handleTickSound = useCallback(() => {
    if (settings.clickWheelSound) {
      engineRef.current?.playWheelClick();
    }
  }, [settings.clickWheelSound]);

  // Global keyboard shortcuts (disabled while typing inside inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (recorderOpen) {
        if (e.code === 'Space') {
          e.preventDefault();
          void handleTogglePlayPause();
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        void handleTogglePlayPause();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleWheelScrollStep(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleWheelScrollStep(-1);
      } else if (e.key === 'Enter' && route === 'home') {
        handleWheelSelect();
      } else if (e.key === 'Escape' && route !== 'home') {
        handleWheelMenu();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    route,
    recorderOpen,
    handleTogglePlayPause,
    handleNext,
    handlePrev,
    handleWheelScrollStep,
    handleWheelSelect,
    handleWheelMenu,
  ]);

  const libraryCategory: LibraryCategory =
    route === 'artists'
      ? 'artists'
      : route === 'albums'
        ? 'albums'
        : route === 'genres'
          ? 'genres'
          : route === 'favorites'
            ? 'favorites'
            : route === 'recent'
              ? 'recent'
              : 'all';

  const handleSelectLibraryCategory = (cat: LibraryCategory) => {
    if (cat === 'all') setRoute('music');
    else if (cat === 'artists') setRoute('artists');
    else if (cat === 'albums') setRoute('albums');
    else if (cat === 'genres') setRoute('genres');
    else if (cat === 'favorites') setRoute('favorites');
    else if (cat === 'recent') setRoute('recent');
    else if (cat === 'playlists') setRoute('playlists');
  };

  const libraryCounts = useMemo(() => {
    const artistSet = new Set(allTracks.map((t) => t.artist));
    const albumSet = new Set(allTracks.map((t) => t.album));
    return {
      songs: allTracks.length,
      artists: artistSet.size,
      albums: albumSet.size,
      playlists: playlists.length,
      recent: recentIds.length,
      favorites: favoriteIds.length,
    };
  }, [allTracks, playlists.length, recentIds.length, favoriteIds.length]);

  const handleToggleMute = () => {
    if (volume > 0) {
      lastVolumeRef.current = volume;
      setVolume(0);
    } else {
      setVolume(lastVolumeRef.current || 0.75);
    }
  };

  const topNavItems: Array<{ id: AppRoute; label: string }> = [
    { id: 'for-you', label: isFa ? 'برای شما' : 'For You' },
    { id: 'now-playing', label: isFa ? 'در حال پخش' : 'Now Playing' },
    { id: 'music', label: isFa ? 'موزیک‌ها' : 'Music' },
    { id: 'artists', label: isFa ? 'خوانندگان' : 'Artists' },
    { id: 'playlists', label: isFa ? 'پلی‌لیست‌ها' : 'Playlists' },
  ];

  const drawerNavItems: Array<{
    id: AppRoute;
    label: string;
    faLabel: string;
    icon: typeof Disc3;
    count?: number;
  }> = [
    { id: 'albums', label: 'Albums', faLabel: 'آلبوم‌ها', icon: Disc3 },
    { id: 'recent', label: 'Recent', faLabel: 'اخیر', icon: Clock, count: recentIds.length },
    { id: 'favorites', label: 'Favorites', faLabel: 'موردعلاقه‌ها', icon: Heart, count: favoriteIds.length },
    { id: 'settings', label: 'Settings', faLabel: 'تنظیمات', icon: Settings },
  ];

  const isDrawerRouteActive = drawerNavItems.some((item) => item.id === route);

  const backgroundImageUrl =
    settings.backgroundStyle === 'custom' && settings.customBackground
      ? settings.customBackground
      : settings.backgroundStyle === 'artwork' && currentTrack?.artwork
        ? currentTrack.artwork
        : null;

  const backgroundGradientCss = (() => {
    if (settings.backgroundStyle === 'minimal') return 'none';
    if (settings.backgroundStyle === 'aurora') {
      return settings.theme === 'dark'
        ? 'radial-gradient(65% 55% at 15% 15%, rgba(96, 165, 250, 0.32), transparent 62%), radial-gradient(60% 55% at 85% 80%, rgba(99, 102, 241, 0.28), transparent 65%), linear-gradient(155deg, #07101f 0%, #0d1424 100%)'
        : 'radial-gradient(65% 55% at 15% 15%, rgba(96, 165, 250, 0.28), transparent 62%), radial-gradient(60% 55% at 85% 80%, rgba(129, 140, 248, 0.22), transparent 65%), linear-gradient(155deg, #edf2fb 0%, #e4e9f7 100%)';
    }
    if (settings.backgroundStyle === 'sunset') {
      return settings.theme === 'dark'
        ? 'radial-gradient(60% 55% at 20% 18%, rgba(244, 162, 97, 0.26), transparent 62%), radial-gradient(60% 55% at 82% 78%, rgba(181, 101, 118, 0.22), transparent 65%), linear-gradient(155deg, #141013 0%, #1d161d 100%)'
        : 'radial-gradient(60% 55% at 20% 18%, rgba(244, 162, 97, 0.25), transparent 62%), radial-gradient(60% 55% at 82% 78%, rgba(220, 140, 155, 0.2), transparent 65%), linear-gradient(155deg, #faf1eb 0%, #f3e7ea 100%)';
    }
    if (settings.backgroundStyle === 'emerald') {
      return settings.theme === 'dark'
        ? 'radial-gradient(60% 55% at 18% 18%, rgba(56, 189, 165, 0.24), transparent 62%), radial-gradient(60% 55% at 82% 80%, rgba(56, 130, 175, 0.24), transparent 65%), linear-gradient(155deg, #071213 0%, #0d1d22 100%)'
        : 'radial-gradient(60% 55% at 18% 18%, rgba(45, 212, 191, 0.2), transparent 62%), radial-gradient(60% 55% at 82% 80%, rgba(56, 189, 248, 0.2), transparent 65%), linear-gradient(155deg, #ebf6f5 0%, #e4f0f4 100%)';
    }
    return undefined;
  })();

  return (
    <div className="relative min-h-screen bg-[var(--gp-bg)] text-[var(--gp-text)] flex flex-col">
      {/* Dynamic Customizable Background Layer */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 overflow-hidden ${
          !backgroundImageUrl && !backgroundGradientCss && settings.backgroundStyle === 'obsidian'
            ? 'ambient-backdrop'
            : ''
        }`}
        style={
          !backgroundImageUrl && backgroundGradientCss
            ? { backgroundImage: backgroundGradientCss }
            : undefined
        }
      >
        {backgroundImageUrl && (
          <>
            <img
              src={backgroundImageUrl}
              alt=""
              className="h-full w-full object-cover scale-110 transition-all duration-500"
              style={{ filter: `blur(${settings.backgroundBlur}px)` }}
            />
            <div
              className="absolute inset-0 transition-opacity duration-300"
              style={{
                backgroundColor: settings.theme === 'dark' ? '#08090D' : '#EEF1F6',
                opacity: settings.backgroundDim / 100,
              }}
            />
          </>
        )}
      </div>

      {/* Hidden Real Local Audio File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.flac,.aac,.m4a,.ogg,.opus,.webm,.wma,.amr,.alac,.aiff,.aif,.3gp,.mpga,.oga,application/ogg"
        onChange={handleFilesSelected}
        className="hidden"
        aria-hidden="true"
      />
      {/* Hidden Folder Input Fallback (no accept attr so Android/Chrome never filters out folders/audio) */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        onChange={handleFolderSelected}
        className="hidden"
        aria-hidden="true"
      />

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--gp-border)] bg-[var(--gp-bg)]/70 backdrop-blur-xl pt-safe">
        <div className="mx-auto flex max-w-7xl items-center gap-3 sm:gap-5 px-3 sm:px-6 lg:px-8 h-14 sm:h-16">
          {/* Hamburger Menu Button behind/before BETA POD */}
          <button
            type="button"
            onClick={() => setNavDrawerOpen(true)}
            aria-label={isFa ? 'باز کردن منو' : 'Open menu'}
            aria-expanded={navDrawerOpen}
            className={`relative inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gp-accent)] ${
              isDrawerRouteActive
                ? 'border-[var(--gp-accent)]/50 bg-[var(--gp-accent)]/15 text-[var(--gp-accent)]'
                : 'border-[var(--gp-border)] bg-[var(--gp-surface)] text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]'
            }`}
          >
            <Menu size={19} strokeWidth={2.2} />
            {isDrawerRouteActive && (
              <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[var(--gp-accent)]" />
            )}
          </button>

          {/* Wordmark + Custom App Icon */}
          <button
            type="button"
            onClick={() => setRoute('home')}
            className="inline-flex items-center gap-2 font-display text-base sm:text-lg font-semibold tracking-[0.14em] text-[var(--gp-text)] whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gp-accent)] rounded-lg"
          >
            <img
              src="/app-icon.png"
              alt="BETA POD"
              className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg shadow-sm shrink-0"
              draggable={false}
            />
            {isFa ? 'بتا پاد' : 'BETA POD'}
          </button>

          {/* Navigation Links (Desktop + Mobile scrollable) */}
          <nav
            aria-label={isFa ? 'ناوبری اصلی' : 'Primary navigation'}
            className="flex flex-1 min-w-0 items-center gap-4 sm:gap-5 overflow-x-auto glass-scroll py-1 text-[13px] sm:text-sm font-medium text-[var(--gp-text-secondary)]"
          >
            {topNavItems.map((nav) => {
              const active =
                route === nav.id || (nav.id === 'music' && route === 'genres');
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => {
                    setRoute(nav.id);
                    const menuIdx = HOME_MENU_ROUTES.findIndex((m) => m.id === nav.id);
                    if (menuIdx >= 0) setSelectedMenuIndex(menuIdx);
                  }}
                  className={`relative py-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[var(--gp-text)]'
                      : 'hover:text-[var(--gp-text)]'
                  }`}
                >
                  {nav.label}
                  {active && (
                    <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-[var(--gp-accent)]" />
                  )}
                </button>
              );
            })}
          </nav>

          <PWAInstallButton compact language={settings.language} />
        </div>
      </header>

      {/* Slide-over Frosted Glass Navigation Drawer */}
      {navDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex animate-gp-in"
          role="dialog"
          aria-modal="true"
          aria-label={isFa ? 'منوی بتا پاد' : 'BETA POD Menu'}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setNavDrawerOpen(false);
          }}
        >
          <button
            type="button"
            aria-label={isFa ? 'بستن منو' : 'Close menu'}
            onClick={() => setNavDrawerOpen(false)}
            className="fixed inset-0 bg-black/55 backdrop-blur-sm"
          />
          <aside
            dir={isFa ? 'rtl' : 'ltr'}
            className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col border-r border-[var(--gp-border-strong)] bg-[var(--gp-bg)]/95 backdrop-blur-2xl shadow-2xl pt-safe pb-safe"
          >
            <div className="flex items-center justify-between px-5 h-16 border-b border-[var(--gp-border)]">
              <div className="inline-flex items-center gap-2.5 font-display text-base font-semibold tracking-[0.14em] text-[var(--gp-text)]">
                <img
                  src="/app-icon.png"
                  alt="BETA POD"
                  className="h-8 w-8 rounded-lg shadow-sm"
                  draggable={false}
                />
                {isFa ? 'بتا پاد' : 'BETA POD'}
              </div>
              <button
                type="button"
                onClick={() => setNavDrawerOpen(false)}
                aria-label={isFa ? 'بستن منو' : 'Close menu'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
              {drawerNavItems.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setRoute(item.id);
                      const menuIdx = HOME_MENU_ROUTES.findIndex((m) => m.id === item.id);
                      if (menuIdx >= 0) setSelectedMenuIndex(menuIdx);
                      setNavDrawerOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-3 ${isFa ? 'text-right' : 'text-left'} transition-colors ${
                      active
                        ? 'bg-[var(--gp-accent)]/15 text-[var(--gp-text)] border border-[var(--gp-accent)]/35'
                        : 'border border-transparent text-[var(--gp-text-secondary)] hover:bg-[var(--gp-surface-hover)] hover:text-[var(--gp-text)]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span
                        className={`inline-flex h-9 w-9 items-center justify-center rounded-xl shrink-0 ${
                          active
                            ? 'bg-[var(--gp-accent)] text-[#081018]'
                            : 'bg-[var(--gp-surface)] text-[var(--gp-accent)] border border-[var(--gp-border)]'
                        }`}
                      >
                        <Icon size={17} />
                      </span>
                      <span className="min-w-0 flex flex-col">
                        <span className="text-sm font-semibold truncate">
                          {isFa ? item.faLabel : item.label}
                        </span>
                      </span>
                    </span>
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span className="font-mono-num text-[11px] font-semibold text-[var(--gp-text-muted)] bg-[var(--gp-surface)] border border-[var(--gp-border)] rounded-lg px-2 py-0.5 shrink-0">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="px-5 py-4 border-t border-[var(--gp-border)] text-[11px] text-[var(--gp-text-muted)] flex items-center justify-between">
              <span>{isFa ? 'بتا پاد' : 'BETA POD'}</span>
              <span dir="ltr">@BETA_PLAYLIST</span>
            </div>
          </aside>
        </div>
      )}

      {/* Main Responsive Two-Column Desktop / Portrait Mobile Shell */}
      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-28 lg:pb-8">
        {permissionDenied && localTracks.length === 0 && !permissionModalOpen && !deniedBannerDismissed && (
          <div
            dir={isFa ? 'rtl' : 'ltr'}
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-xs text-amber-100 backdrop-blur-md animate-gp-in"
          >
            <span className="flex items-center gap-2 font-medium leading-relaxed">
              <AlertCircle size={16} className="text-amber-300 shrink-0" />
              {isFa
                ? 'در صورت اسکن نکردن خودکار باید به صورت دستی وارد کنید'
                : 'If automatic scanning is denied, you will need to import songs manually.'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-amber-400 px-3 text-xs font-semibold text-[#181205] hover:bg-amber-300 transition-colors"
              >
                <Upload size={13} />
                {isFa ? 'افزودن دستی' : 'Import Manually'}
              </button>
              <button
                type="button"
                aria-label={isFa ? 'بستن اعلان' : 'Dismiss notice'}
                onClick={() => setDeniedBannerDismissed(true)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-amber-200/75 hover:bg-white/10"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-7 lg:gap-9 items-start">
          {/* Desktop Left Column: Iconic BETA POD Hardware Deck (OLED screen + Click Wheel) */}
          <aside className="hidden lg:block lg:sticky lg:top-24">
            <PodHardwareDeck
              language={settings.language}
              route={route}
              menuItems={localizedMenuItems}
              selectedMenuIndex={selectedMenuIndex}
              allTracks={allTracks}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              currentTime={currentTime}
              duration={duration}
              volume={volume}
              accentHex={accentHex}
              analyser={engineRef.current?.getAnalyser() ?? null}
              visualizerMode={visualizerMode}
              sensitivity={settings.clickWheelSensitivity}
              hapticsEnabled={settings.hapticFeedback}
              showPinkBow={settings.showPinkBow}
              coverSticker={settings.coverSticker}
              shellTexture={settings.shellTexture}
              wheelGlow={settings.wheelGlow}
              coverShape={settings.coverShape}
              coverAnimation={settings.coverAnimation}
              screenTheme={settings.screenTheme}
              onScrollStep={handleWheelScrollStep}
              onMenu={handleWheelMenu}
              onSelect={handleWheelSelect}
              onPrev={handlePrev}
              onNext={handleNext}
              onPlayPause={() => void handleTogglePlayPause()}
              onTickSound={handleTickSound}
              onJumpToRoute={(nextRoute) => {
                setRoute(nextRoute);
                const idx = HOME_MENU_ROUTES.findIndex((m) => m.id === nextRoute);
                if (idx >= 0) setSelectedMenuIndex(idx);
              }}
              onToggleMute={handleToggleMute}
              onPlayTrack={(track, queue) => void playTrack(track, queue)}
              onImportClick={() => fileInputRef.current?.click()}
            />
          </aside>

          {/* Right Expansive Workspace */}
          <section className="min-w-0 w-full">
            {route === 'for-you' && (
              <ForYouView
                language={settings.language}
                tracks={allTracks}
                favorites={favoritesSet}
                recentIds={recentIds}
                playCounts={playCounts}
                currentTrackId={currentTrackId}
                isPlaying={isPlaying}
                onPlayTrack={(track, queue) => void playTrack(track, queue)}
                onToggleFavorite={handleToggleFavorite}
                onOpenOptions={setOptionsTrack}
                onNavigate={(nextRoute) => {
                  setRoute(nextRoute);
                  const idx = HOME_MENU_ROUTES.findIndex((m) => m.id === nextRoute);
                  if (idx >= 0) setSelectedMenuIndex(idx);
                }}
              />
            )}

            {route === 'home' && (
              <HomeView
                language={settings.language}
                selectedIndex={selectedMenuIndex}
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                counts={libraryCounts}
                onNavigate={(nextRoute) => {
                  setRoute(nextRoute);
                  const idx = HOME_MENU_ROUTES.findIndex((m) => m.id === nextRoute);
                  if (idx >= 0) setSelectedMenuIndex(idx);
                }}
                onImportClick={() => fileInputRef.current?.click()}
                onHoverIndex={setSelectedMenuIndex}
                onPlayPause={() => void handleTogglePlayPause()}
              />
            )}

            {route === 'now-playing' && (
              <NowPlayingView
                currentTrack={currentTrack}
                queueTracks={queueTracks}
                isPlaying={isPlaying}
                currentTime={currentTime}
                duration={duration}
                volume={volume}
                shuffle={shuffle}
                repeat={repeat}
                isFavorite={currentTrack ? favoritesSet.has(currentTrack.id) : false}
                visualizerMode={visualizerMode}
                accentHex={accentHex}
                analyser={engineRef.current?.getAnalyser() ?? null}
                settings={settings}
                onPlayPause={() => void handleTogglePlayPause()}
                onPrev={handlePrev}
                onNext={handleNext}
                onSeek={handleSeek}
                onVolumeChange={setVolume}
                onToggleShuffle={() => setShuffle((prev) => !prev)}
                onCycleRepeat={() =>
                  setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'))
                }
                onToggleFavorite={() => {
                  if (currentTrack) handleToggleFavorite(currentTrack.id);
                }}
                onChangeVisualizerMode={setVisualizerMode}
                onSelectQueueTrack={(track) => void playTrack(track)}
                onRemoveFromQueue={handleRemoveFromQueue}
                onUpdateSettings={(patch) =>
                  setSettings((prev) => ({ ...prev, ...patch }))
                }
                onEditTrack={(track, tab = 'details') =>
                  setEditingState({ trackId: track.id, tab })
                }
                onOpenRecorder={() => setRecorderOpen(true)}
                onMenu={handleWheelMenu}
                onTickSound={handleTickSound}
              />
            )}

            {(route === 'music' ||
              route === 'artists' ||
              route === 'albums' ||
              route === 'genres' ||
              route === 'favorites' ||
              route === 'recent') && (
              <LibraryView
                tracks={allTracks}
                playlists={displayPlaylists}
                favorites={favoritesSet}
                recentIds={recentIds}
                activeCategory={libraryCategory}
                currentTrackId={currentTrackId}
                isPlaying={isPlaying}
                settings={settings}
                highlightedTrackIndex={highlightedTrackIndex}
                onSelectCategory={handleSelectLibraryCategory}
                onPlayTrack={(track, queue) => void playTrack(track, queue)}
                onShufflePlay={handleShufflePlay}
                onToggleFavorite={handleToggleFavorite}
                onOpenOptions={setOptionsTrack}
                onImportClick={() => fileInputRef.current?.click()}
                onOpenPlaylistsRoute={() => setRoute('playlists')}
              />
            )}

            {route === 'playlists' && (
              <PlaylistsView
                language={settings.language}
                playlists={displayPlaylists}
                tracks={allTracks}
                currentTrackId={currentTrackId}
                onCreatePlaylist={handleCreatePlaylist}
                onRenamePlaylist={handleRenamePlaylist}
                onDeletePlaylist={handleDeletePlaylist}
                onAddTrackToPlaylist={handleAddTrackToPlaylist}
                onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
                onReorderTrack={handleReorderTrack}
                onPlayPlaylist={(list, isShuffle) => {
                  if (isShuffle) handleShufflePlay(list);
                  else if (list[0]) void playTrack(list[0], list);
                }}
                onPlayTrack={(track, list) => void playTrack(track, list)}
              />
            )}

            {route === 'settings' && (
              <SettingsView
                settings={settings}
                customThemes={customThemes}
                localTrackCount={localTracks.length}
                totalTrackCount={allTracks.length}
                onUpdate={(patch) =>
                  setSettings((prev) => {
                    const resetsCustom = 'theme' in patch || 'accentColor' in patch;
                    return {
                      ...prev,
                      ...patch,
                      ...(resetsCustom ? { activeCustomThemeId: null } : {}),
                    };
                  })
                }
                onSaveCustomTheme={(theme) => {
                  setCustomThemes((prev) => {
                    const exists = prev.some((t) => t.id === theme.id);
                    return exists
                      ? prev.map((t) => (t.id === theme.id ? theme : t))
                      : [theme, ...prev];
                  });
                  setSettings((prev) => ({
                    ...prev,
                    activeCustomThemeId: theme.id,
                    theme: theme.mode,
                  }));
                  showToast(
                    isFaRef.current
                      ? `تم سفارشی «${theme.name}» اعمال شد`
                      : `Applied custom theme "${theme.name}"`,
                  );
                }}
                onApplyCustomTheme={(themeId) => {
                  const found = customThemes.find((t) => t.id === themeId);
                  if (!found) return;
                  setSettings((prev) => ({
                    ...prev,
                    activeCustomThemeId: themeId,
                    theme: found.mode,
                  }));
                  showToast(
                    isFaRef.current
                      ? `تم «${found.name}» اعمال شد`
                      : `Applied "${found.name}"`,
                  );
                }}
                onDeleteCustomTheme={(themeId) => {
                  setCustomThemes((prev) => prev.filter((t) => t.id !== themeId));
                  setSettings((prev) =>
                    prev.activeCustomThemeId === themeId
                      ? { ...prev, activeCustomThemeId: null }
                      : prev,
                  );
                  showToast(
                    isFaRef.current ? 'تم سفارشی حذف شد.' : 'Deleted custom theme.',
                  );
                }}
                onClearActiveCustomTheme={() => {
                  setSettings((prev) => ({ ...prev, activeCustomThemeId: null }));
                  showToast(
                    isFaRef.current
                      ? 'به تم پیش‌فرض برنامه برگشتید.'
                      : 'Switched back to built-in theme.',
                  );
                }}
                onImportClick={() => fileInputRef.current?.click()}
                onScanFolder={() => void handlePickMusicFolder()}
                onRescanLibrary={() => void handleRescanLibrary()}
                onClearLocalTracks={() => void handleClearLocalTracks()}
                visualizerMode={visualizerMode}
                onChangeVisualizerMode={setVisualizerMode}
                onExportBackup={handleExportBackup}
                onImportBackup={handleImportBackup}
              />
            )}
          </section>
        </div>
      </main>

      {/* Mobile Compact Bottom Mini-Player + Expandable Click Wheel Sheet */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe px-3">
        {mobileWheelOpen && (
          <div className="mb-2 flex flex-col items-center gap-2 animate-gp-in">
            <div className="w-full max-w-[332px] flex justify-end px-1">
              <button
                type="button"
                onClick={() => setMobileWheelOpen(false)}
                aria-label={isFa ? 'پنهان کردن پخش‌کننده' : 'Hide player'}
                className="flex h-8 w-8 items-center justify-center rounded-full glass-panel text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]"
              >
                <ChevronDown size={18} />
              </button>
            </div>
            <PodHardwareDeck
              language={settings.language}
              route={route}
              menuItems={localizedMenuItems}
              selectedMenuIndex={selectedMenuIndex}
              allTracks={allTracks}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              currentTime={currentTime}
              duration={duration}
              volume={volume}
              accentHex={accentHex}
              analyser={engineRef.current?.getAnalyser() ?? null}
              visualizerMode={visualizerMode}
              sensitivity={settings.clickWheelSensitivity}
              hapticsEnabled={settings.hapticFeedback}
              showPinkBow={settings.showPinkBow}
              coverSticker={settings.coverSticker}
              shellTexture={settings.shellTexture}
              wheelGlow={settings.wheelGlow}
              coverShape={settings.coverShape}
              coverAnimation={settings.coverAnimation}
              screenTheme={settings.screenTheme}
              onScrollStep={handleWheelScrollStep}
              onMenu={handleWheelMenu}
              onSelect={handleWheelSelect}
              onPrev={handlePrev}
              onNext={handleNext}
              onPlayPause={() => void handleTogglePlayPause()}
              onTickSound={handleTickSound}
              onJumpToRoute={(nextRoute) => {
                setRoute(nextRoute);
                const idx = HOME_MENU_ROUTES.findIndex((m) => m.id === nextRoute);
                if (idx >= 0) setSelectedMenuIndex(idx);
              }}
              onToggleMute={handleToggleMute}
              onPlayTrack={(track, queue) => void playTrack(track, queue)}
              onImportClick={() => fileInputRef.current?.click()}
            />
          </div>
        )}

        <div className="glass-device rounded-2xl px-2.5 py-2 flex items-center gap-2.5 shadow-2xl">
          <button
            type="button"
            onClick={() => setRoute(route === 'now-playing' ? 'home' : 'now-playing')}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <div className="relative shrink-0">
              <AlbumArt
                track={currentTrack}
                className="h-10 w-10"
                roundedClass="rounded-xl"
                iconSize={18}
                isPlaying={isPlaying}
              />
              <CoverStickerBadge
                sticker={settings.coverSticker !== 'none' ? settings.coverSticker : settings.showPinkBow ? 'bow' : 'none'}
                size="sm"
                className="absolute -top-2 -right-2 scale-75 rotate-[14deg] z-20"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p dir="auto" className="text-xs font-semibold truncate text-[var(--gp-text)]">
                {currentTrack?.title ?? (isFa ? 'بتا پاد' : 'BETA POD')}
              </p>
              <p dir="auto" className="text-[11px] truncate text-[var(--gp-text-secondary)]">
                {currentTrack?.artist ?? (isFa ? 'برای مرور لمس کنید' : 'Tap to browse')}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => void handleTogglePlayPause()}
            aria-label={
              isPlaying
                ? isFa
                  ? 'توقف'
                  : 'Pause'
                : isFa
                  ? 'پخش'
                  : 'Play'
            }
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--gp-accent)] text-[#081018]"
          >
            {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={handleNext}
            aria-label={isFa ? 'آهنگ بعدی' : 'Next track'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]"
          >
            <SkipForward size={17} />
          </button>

          <button
            type="button"
            onClick={() => setMobileWheelOpen((prev) => !prev)}
            aria-label={
              mobileWheelOpen
                ? isFa
                  ? 'بستن کلیک‌ویل'
                  : 'Collapse click wheel'
                : isFa
                  ? 'باز کردن کلیک‌ویل'
                  : 'Open click wheel'
            }
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              mobileWheelOpen
                ? 'bg-[var(--gp-accent-soft)] border-[var(--gp-accent)]/40 text-[var(--gp-accent)]'
                : 'border-[var(--gp-border)] text-[var(--gp-text-secondary)]'
            }`}
          >
            {mobileWheelOpen ? <ChevronUp size={17} /> : <CircleDot size={17} />}
          </button>
        </div>
      </div>

      {/* Track More Options Sheet */}
      <TrackOptionsSheet
        language={settings.language}
        track={optionsTrack}
        playlists={displayPlaylists}
        isFavorite={optionsTrack ? favoritesSet.has(optionsTrack.id) : false}
        onClose={() => setOptionsTrack(null)}
        onPlayNow={(t) => void playTrack(t)}
        onPlayNext={handlePlayNext}
        onAddToQueue={handleAddToQueue}
        onToggleFavorite={handleToggleFavorite}
        onAddToPlaylist={handleAddTrackToPlaylist}
        onEditTrack={(track, tab = 'details') =>
          setEditingState({ trackId: track.id, tab })
        }
        onDeleteLocalTrack={(id, opts) => void handleDeleteLocalTrack(id, opts)}
      />

      {/* Track Cover / Video / Info / Lyrics Editor Modal */}
      <TrackEditorModal
        language={settings.language}
        track={editingState ? tracksById.get(editingState.trackId) ?? null : null}
        initialTab={editingState?.tab ?? 'details'}
        hasOverride={Boolean(editingState && trackOverrides[editingState.trackId])}
        showPinkBow={settings.showPinkBow}
        coverSticker={settings.coverSticker}
        onClose={() => setEditingState(null)}
        onSave={handleSaveTrackEdit}
        onReset={handleResetTrackEdit}
      />

      {/* Built-in Music Video Recorder Modal (BETA POD watermarked) */}
      <VideoRecorderModal
        open={recorderOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        analyser={engineRef.current?.getAnalyser() ?? null}
        visualizerMode={visualizerMode}
        accentHex={accentHex}
        settings={settings}
        getAudioStream={() => engineRef.current?.getAudioStream() ?? null}
        onPlayPause={() => void handleTogglePlayPause()}
        onSeek={handleSeek}
        onStartFromBeginning={async (t) => {
          await playTrack(t, undefined, 0);
        }}
        onEditLyrics={(t) => setEditingState({ trackId: t.id, tab: 'lyrics' })}
        onClose={() => setRecorderOpen(false)}
      />

      {/* First-Launch Android / Device Full Music Access & Scan Prompt */}
      <MusicPermissionModal
        language={settings.language}
        open={permissionModalOpen}
        scanProgress={scanProgress}
        permissionDenied={permissionDenied}
        onScanAllMusic={() => {
          savePermissionPrompted();
          void handlePickMusicFolder({ closePermissionModalOnFinish: true });
        }}
        onAllowFiles={() => {
          savePermissionPrompted();
          fileInputRef.current?.click();
        }}
        onCancelScan={() => {
          cancelScanRef.current = true;
          setPermissionModalOpen(false);
          setRoute('music');
        }}
        onDismiss={() => {
          savePermissionPrompted();
          setPermissionDenied(true);
          savePermissionDenied(true);
          setDeniedBannerDismissed(false);
          setPermissionModalOpen(false);
          showToast(
            isFaRef.current
              ? 'در صورت اسکن نکردن خودکار باید به صورت دستی وارد کنید'
              : 'If automatic scanning is denied, please import songs manually.',
          );
        }}
      />

      {/* Live Scanning Banner (when scanning from Settings or background auto-rescan) */}
      {scanProgress.active && !permissionModalOpen && (
        <div
          dir={isFa ? 'rtl' : 'ltr'}
          role="status"
          aria-live="polite"
          className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 glass-device rounded-2xl px-4 py-2.5 text-xs font-medium text-[var(--gp-text)] shadow-2xl whitespace-nowrap max-w-[92vw] flex items-center gap-2.5 animate-gp-in"
        >
          <span className="h-2 w-2 rounded-full bg-[var(--gp-accent)] animate-pulse shrink-0" />
          <span>
            {scanProgress.phase === 'walking'
              ? isFa
                ? `در حال اسکن پوشه‌ها (${scanProgress.foldersScanned}) · پیدا شده: ${scanProgress.filesFound}`
                : `Scanning folders (${scanProgress.foldersScanned}) · Found: ${scanProgress.filesFound}`
              : isFa
                ? `در حال افزودن موزیک‌ها: ${scanProgress.imported} / ${scanProgress.totalToImport}`
                : `Importing tracks: ${scanProgress.imported} / ${scanProgress.totalToImport}`}
          </span>
        </div>
      )}

      {/* Non-intrusive Toast Notification */}
      {toastMessage && !scanProgress.active && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 glass-device rounded-2xl px-4 py-2.5 text-xs font-medium text-[var(--gp-text)] shadow-2xl whitespace-nowrap max-w-[90vw] truncate animate-gp-in"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
