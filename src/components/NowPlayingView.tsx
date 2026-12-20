import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  FileText,
  Heart,
  ListMusic,
  Pause,
  Pencil,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SlidersHorizontal,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AppSettings,
  COVER_ANIMATIONS,
  COVER_SHAPES,
  RepeatMode,
  SHELL_FINISHES,
  Track,
  VisualizerMode,
} from '../types/music';
import { formatDuration } from '../utils/text';
import { AlbumArt } from './AlbumArt';
import { AudioVisualizer } from './AudioVisualizer';
import { ClickWheel } from './ClickWheel';
import { CoverStickerBadge } from './PinkBow';

interface NowPlayingViewProps {
  currentTrack: Track | null;
  queueTracks: Track[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  isFavorite: boolean;
  visualizerMode: VisualizerMode;
  accentHex: string;
  analyser: AnalyserNode | null;
  settings: AppSettings;
  onPlayPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: () => void;
  onChangeVisualizerMode: (mode: VisualizerMode) => void;
  onSelectQueueTrack: (track: Track) => void;
  onRemoveFromQueue: (trackId: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onEditTrack: (track: Track, tab?: 'details' | 'lyrics') => void;
  onOpenRecorder: () => void;
  onMenu?: () => void;
  onTickSound?: () => void;
}

const NEXT_VIZ: Record<VisualizerMode, VisualizerMode> = {
  bars: 'waveform',
  waveform: 'circular',
  circular: 'neon',
  neon: 'bars',
};

const LRC_LINE_RE = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;

interface ParsedLyricLine {
  time: number | null;
  text: string;
}

function parseLyrics(raw: string): { isSynced: boolean; lines: ParsedLyricLine[] } {
  const rows = raw.split(/\r?\n/);
  let syncedCount = 0;
  const lines: ParsedLyricLine[] = rows.map((row) => {
    const match = row.trim().match(LRC_LINE_RE);
    if (match) {
      syncedCount += 1;
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const ms = match[3] ? Number(match[3].padEnd(3, '0')) / 1000 : 0;
      return { time: mins * 60 + secs + ms, text: match[4] };
    }
    return { time: null, text: row };
  });
  return { isSynced: syncedCount > 0, lines };
}

type ScreenMode = 'player' | 'queue' | 'lyrics' | 'fx';

/**
 * Classic iPod Classic frosted-glass Now Playing view:
 * faithful rectangular glass chassis, diagonal glossy sheen, recessed dark-bezel
 * screen containing playback metadata, optional pink bow, synced lyrics,
 * speed/pitch/bass FX panel, live visualizer, seek/volume bar, and Click Wheel.
 */
export function NowPlayingView({
  currentTrack,
  queueTracks,
  isPlaying,
  currentTime,
  duration,
  volume,
  shuffle,
  repeat,
  isFavorite,
  visualizerMode,
  accentHex,
  analyser,
  settings,
  onPlayPause,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
  onChangeVisualizerMode,
  onSelectQueueTrack,
  onRemoveFromQueue,
  onUpdateSettings,
  onEditTrack,
  onOpenRecorder,
  onMenu,
  onTickSound,
}: NowPlayingViewProps) {
  const isFa = settings.language === 'fa';
  const [screenMode, setScreenMode] = useState<ScreenMode>('player');
  const [fxTab, setFxTab] = useState<'sound' | 'cover'>('sound');
  const [showVolumeBar, setShowVolumeBar] = useState(false);
  const volumeTimerRef = useRef<number | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    return () => {
      if (volumeTimerRef.current !== null) {
        window.clearTimeout(volumeTimerRef.current);
      }
    };
  }, []);

  const parsedLyrics = useMemo(
    () => (currentTrack?.lyrics ? parseLyrics(currentTrack.lyrics) : null),
    [currentTrack?.lyrics],
  );

  const activeLyricIndex = useMemo(() => {
    if (!parsedLyrics?.isSynced) return -1;
    let idx = -1;
    for (let i = 0; i < parsedLyrics.lines.length; i += 1) {
      const t = parsedLyrics.lines[i].time;
      if (t !== null && currentTime >= t) idx = i;
    }
    return idx;
  }, [parsedLyrics, currentTime]);

  useEffect(() => {
    if (screenMode === 'lyrics' && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [activeLyricIndex, screenMode]);

  const revealVolumeBar = () => {
    setShowVolumeBar(true);
    if (volumeTimerRef.current !== null) {
      window.clearTimeout(volumeTimerRef.current);
    }
    volumeTimerRef.current = window.setTimeout(() => {
      setShowVolumeBar(false);
    }, 1500);
  };

  const handleWheelScroll = (direction: 1 | -1) => {
    const next = Math.max(0, Math.min(1, Number((volume + direction * 0.05).toFixed(2))));
    onVolumeChange(next);
    revealVolumeBar();
  };

  const handleWheelSelect = () => {
    if (screenMode !== 'player') {
      setScreenMode('player');
    } else {
      onChangeVisualizerMode(NEXT_VIZ[visualizerMode]);
    }
  };

  const toggleMode = (target: ScreenMode) => {
    setScreenMode((prev) => (prev === target ? 'player' : target));
  };

  const remaining = Math.max(0, duration - currentTime);
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const currentIndex = currentTrack
    ? Math.max(0, queueTracks.findIndex((t) => t.id === currentTrack.id))
    : 0;
  const hasCustomFx =
    Math.abs(settings.playbackSpeed - 1) > 0.01 ||
    !settings.preservePitch ||
    settings.bassBoostDb > 0;

  const shellDataAttr =
    settings.shellFinish && settings.shellFinish !== 'auto'
      ? settings.shellFinish
      : undefined;

  const customShellStyle: CSSProperties | undefined = useMemo(() => {
    if (settings.shellFinish !== 'custom') return undefined;
    const shellHex = settings.customShellColor || '#1e3a5f';
    const cleanHex = shellHex.replace('#', '');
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

    return {
      '--gp-device-shell': `linear-gradient(165deg, color-mix(in srgb, ${shellHex} 88%, white) 0%, ${shellHex} 56%, color-mix(in srgb, ${shellHex} 76%, black) 100%)`,
      '--gp-wheel-surface': `radial-gradient(circle at 50% 35%, color-mix(in srgb, ${shellHex} 80%, white), color-mix(in srgb, ${shellHex} 92%, white) 70%, color-mix(in srgb, ${shellHex} 86%, black) 100%)`,
      '--gp-wheel-center': `linear-gradient(180deg, color-mix(in srgb, ${shellHex} 80%, black) 0%, ${shellHex} 68%, color-mix(in srgb, ${shellHex} 84%, white) 100%)`,
      '--gp-wheel-glyph':
        luminance > 0.58 ? '#374151' : 'rgba(255, 255, 255, 0.9)',
    } as CSSProperties;
  }, [settings.shellFinish, settings.customShellColor]);

  return (
    <div className="flex items-center justify-center py-2 sm:py-4 animate-gp-in">
      {/* Classic Frosted-Glass iPod Classic Body — color scoped strictly here */}
      <div
        data-shell={shellDataAttr}
        data-texture={settings.shellTexture}
        style={customShellStyle}
        className="glass-device relative overflow-hidden rounded-[32px] px-5 pt-5 pb-9 flex flex-col gap-7 w-full max-w-[368px] mx-auto select-none shadow-2xl"
      >
        {/* Continuous diagonal glass reflection across the entire front face */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            background:
              'linear-gradient(112deg, rgba(255,255,255,0.17) 0%, rgba(255,255,255,0.06) 44%, rgba(255,255,255,0) 44.3%)',
          }}
        />

        {/* Recessed Classic Rectangular Glass Screen (Dark or White LCD) */}
        <div
          className={`relative z-10 overflow-hidden rounded-[10px] border border-black/40 dark:border-white/15 bg-[#1b1d22] dark:bg-[#0b0d12] shadow-[inset_0_2px_12px_rgba(0,0,0,0.72)] h-[268px] flex flex-col ${
            settings.screenTheme === 'light' ? 'ipod-screen-light' : ''
          }`}
        >
          {/* Diagonal glossy sheen over the display glass */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20"
            style={{
              background:
                'linear-gradient(116deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.04) 48%, rgba(255,255,255,0) 48.2%)',
            }}
          />

          {/* Classic Slim iPod Status Bar inside the screen */}
          <div className="relative z-10 flex items-center justify-between px-2.5 h-7 border-b border-white/10 bg-black/30 text-white/90 shrink-0 gap-1">
            <div className="flex items-center gap-1.5 min-w-0">
              {isPlaying ? (
                <Play size={10} fill="currentColor" className="text-[var(--gp-accent)] shrink-0" />
              ) : (
                <Pause size={10} fill="currentColor" className="text-white/60 shrink-0" />
              )}
              <span className="font-display text-[11px] font-semibold tracking-tight truncate">
                {screenMode === 'queue'
                  ? isFa
                    ? `صف پخش (${queueTracks.length})`
                    : `Queue (${queueTracks.length})`
                  : screenMode === 'lyrics'
                    ? isFa
                      ? 'متن آهنگ'
                      : 'Lyrics'
                    : screenMode === 'fx'
                      ? fxTab === 'cover'
                        ? isFa
                          ? 'ظاهر کاور'
                          : 'Cover Style'
                        : isFa
                          ? 'سرعت و بیس'
                          : 'Speed & Bass'
                      : isFa
                        ? 'در حال پخش'
                        : 'Now Playing'}
              </span>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => toggleMode('lyrics')}
                title={isFa ? 'متن آهنگ' : 'Lyrics'}
                aria-label={isFa ? 'نمایش متن آهنگ' : 'Toggle lyrics'}
                className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
                  screenMode === 'lyrics'
                    ? 'bg-white/20 text-[var(--gp-accent)]'
                    : currentTrack?.lyrics
                      ? 'text-white/90 hover:bg-white/10'
                      : 'text-white/55 hover:text-white hover:bg-white/10'
                }`}
              >
                <FileText size={11.5} />
              </button>
              <button
                type="button"
                onClick={() => toggleMode('fx')}
                title={isFa ? 'سرعت، گام و بیس‌بوستر' : 'Speed, Pitch & Bass Booster'}
                aria-label={isFa ? 'تنظیمات صدا و کاور' : 'Toggle speed and bass booster'}
                className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
                  screenMode === 'fx'
                    ? 'bg-white/20 text-[var(--gp-accent)]'
                    : hasCustomFx
                      ? 'text-[var(--gp-accent)] hover:bg-white/10'
                      : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                <SlidersHorizontal size={11.5} />
              </button>
              {currentTrack && (
                <button
                  type="button"
                  onClick={onOpenRecorder}
                  title={isFa ? 'ضبط موزیک ویدیو با متن آهنگ' : 'Record music video with lyrics'}
                  aria-label={isFa ? 'باز کردن ضبط ویدیو' : 'Open video recorder'}
                  className="flex h-6 w-6 items-center justify-center rounded text-rose-300/90 hover:text-rose-200 hover:bg-rose-500/20 transition-colors"
                >
                  <Video size={11.5} />
                </button>
              )}
              {currentTrack && (
                <button
                  type="button"
                  onClick={() => onEditTrack(currentTrack, 'details')}
                  title={isFa ? 'ویرایش کاور، ویدیو، اطلاعات و متن' : 'Edit cover, video, info & lyrics'}
                  aria-label={isFa ? 'ویرایش آهنگ' : 'Edit song'}
                  className="flex h-6 w-6 items-center justify-center rounded text-white/65 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <Pencil size={11} />
                </button>
              )}
              <button
                type="button"
                onClick={() => onChangeVisualizerMode(NEXT_VIZ[visualizerMode])}
                title={
                  isFa
                    ? `ویژوالایزر: ${
                        visualizerMode === 'bars'
                          ? 'میله‌ای'
                          : visualizerMode === 'waveform'
                            ? 'موجی'
                            : visualizerMode === 'neon'
                              ? 'نئون'
                              : 'دایره‌ای'
                      }`
                    : `Visualizer: ${visualizerMode}`
                }
                aria-label={isFa ? 'تغییر حالت ویژوالایزر' : 'Switch audio visualizer mode'}
                className="flex h-6 w-6 items-center justify-center rounded text-white/65 hover:text-white hover:bg-white/10 transition-colors"
              >
                <Activity size={11.5} />
              </button>
              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label={
                  isFavorite
                    ? isFa
                      ? 'حذف از علاقه‌مندی‌ها'
                      : 'Remove from favorites'
                    : isFa
                      ? 'افزودن به علاقه‌مندی‌ها'
                      : 'Add to favorites'
                }
                className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
                  isFavorite
                    ? 'text-[var(--gp-accent)]'
                    : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                <Heart size={11.5} fill={isFavorite ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                onClick={() => toggleMode('queue')}
                aria-label={
                  screenMode === 'queue'
                    ? isFa
                      ? 'نمایش پخش‌کننده'
                      : 'Show player'
                    : isFa
                      ? 'نمایش صف پخش'
                      : 'Show queue'
                }
                className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
                  screenMode === 'queue'
                    ? 'bg-white/20 text-[var(--gp-accent)]'
                    : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                <ListMusic size={11.5} />
              </button>
            </div>
          </div>

          {!currentTrack ? (
            <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 text-center gap-1.5 text-white/75" dir={isFa ? 'rtl' : 'ltr'}>
              <p className="font-display text-sm font-semibold">
                {isFa ? 'آهنگی در حال پخش نیست' : 'Nothing Playing'}
              </p>
              <p className="text-[11px] text-white/50">
                {isFa
                  ? 'یک آهنگ از کتابخانه خود برای پخش انتخاب کنید.'
                  : 'Select a song from your library to play.'}
              </p>
            </div>
          ) : screenMode === 'queue' ? (
            /* Scrollable Queue inside the iPod screen */
            <div className="relative z-10 flex-1 min-h-0 overflow-y-auto glass-scroll p-2 flex flex-col gap-0.5">
              {queueTracks.map((t, idx) => {
                const active = t.id === currentTrack.id;
                return (
                  <div
                    key={`${t.id}-${idx}`}
                    className={`flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors ${
                      active
                        ? 'bg-[var(--gp-accent)]/25 text-white'
                        : 'hover:bg-white/10 text-white/80'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectQueueTrack(t);
                        setScreenMode('player');
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <AlbumArt track={t} className="h-7 w-7" roundedClass="rounded" iconSize={12} />
                      <div className="min-w-0 flex-1">
                        <p dir="auto" className="text-[11px] font-medium truncate">
                          {t.title}
                        </p>
                        <p dir="auto" className="text-[9.5px] text-white/50 truncate">
                          {t.artist}
                        </p>
                      </div>
                      <span className="font-mono-num text-[10px] text-white/45 shrink-0">
                        {formatDuration(t.duration)}
                      </span>
                    </button>
                    {!active && (
                      <button
                        type="button"
                        onClick={() => onRemoveFromQueue(t.id)}
                        className="text-[10px] text-white/45 hover:text-rose-400 px-1"
                        aria-label={isFa ? `حذف ${t.title}` : `Remove ${t.title}`}
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : screenMode === 'lyrics' ? (
            /* Animated Lyrics View inside the iPod screen */
            <div
              data-lyric-anim="true"
              className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden glass-scroll px-3.5 py-6 text-white flex flex-col scroll-smooth"
            >
              {parsedLyrics && currentTrack.lyrics?.trim() ? (
                <div className="space-y-2.5 py-2" data-lyric-anim="true">
                  {parsedLyrics.lines.map((line, idx) => {
                    const isSynced = parsedLyrics.isSynced;
                    const active = isSynced && idx === activeLyricIndex;
                    const dist =
                      isSynced && activeLyricIndex >= 0
                        ? Math.abs(idx - activeLyricIndex)
                        : 0;
                    const isPast = isSynced && activeLyricIndex >= 0 && idx < activeLyricIndex;
                    const lineOpacity = !isSynced
                      ? 0.9
                      : active
                        ? 1
                        : dist === 1
                          ? 0.62
                          : dist === 2
                            ? 0.38
                            : 0.22;
                    const lineBlur = !isSynced
                      ? 0
                      : active
                        ? 0
                        : Math.min(settings.lyricsBlur, dist * (settings.lyricsBlur * 0.35));
                    const lineScale = !isSynced
                      ? 1
                      : active
                        ? settings.lyricsGlow === 'strong'
                          ? 1.07
                          : settings.lyricsGlow === 'minimal'
                            ? 1.02
                            : 1.045
                        : Math.max(0.9, 1 - dist * 0.03);
                    const lineShiftY = !isSynced
                      ? 0
                      : active
                        ? 0
                        : isPast
                          ? -2
                          : 2;
                    const sizeClass =
                      settings.lyricsSize === 'sm'
                        ? 'text-[10.5px]'
                        : settings.lyricsSize === 'lg'
                          ? 'text-[14px]'
                          : 'text-[12px]';
                    const alignClass =
                      settings.lyricsAlign === 'start'
                        ? isFa
                          ? 'text-right'
                          : 'text-left'
                        : 'text-center';
                    const activeGlowClass =
                      settings.lyricsGlow === 'minimal'
                        ? 'text-[var(--gp-accent)] font-bold bg-[var(--gp-accent)]/10'
                        : settings.lyricsGlow === 'strong'
                          ? 'gp-lyric-active text-[var(--gp-accent)] font-bold bg-[var(--gp-accent)]/22 shadow-[0_0_28px_var(--gp-accent-glow)]'
                          : 'gp-lyric-active text-[var(--gp-accent)] font-bold bg-[var(--gp-accent)]/15 shadow-[0_0_20px_var(--gp-accent-glow)]';

                    if (!line.text.trim()) {
                      return <div key={idx} className="h-2.5" />;
                    }
                    if (line.time !== null) {
                      return (
                        <button
                          key={idx}
                          ref={active ? activeLyricRef : undefined}
                          type="button"
                          dir="auto"
                          data-lyric-anim="true"
                          onClick={() => onSeek(line.time!)}
                          style={{
                            opacity: lineOpacity,
                            filter: lineBlur > 0 ? `blur(${lineBlur.toFixed(2)}px)` : 'none',
                            transform: `translateY(${lineShiftY}px) scale(${lineScale})`,
                          }}
                          className={`gp-lyric-line block w-full rounded-xl px-2.5 py-1 ${alignClass} ${sizeClass} leading-relaxed cursor-pointer hover:opacity-95 hover:!blur-none ${
                            active
                              ? activeGlowClass
                              : 'text-white font-medium'
                          }`}
                        >
                          {line.text}
                        </button>
                      );
                    }
                    return (
                      <p
                        key={idx}
                        dir="auto"
                        data-lyric-anim="true"
                        style={{ animationDelay: `${Math.min(idx * 48, 520)}ms` }}
                        className={`gp-lyric-fade-in ${alignClass} ${sizeClass} leading-relaxed text-white/88 py-0.5`}
                      >
                        {line.text}
                      </p>
                    );
                  })}
                  <div className="pt-4 flex justify-center">
                    <button
                      type="button"
                      onClick={() => onEditTrack(currentTrack, 'lyrics')}
                      className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-[10px] font-medium text-white/75 hover:text-white hover:bg-white/15 transition-colors"
                    >
                      <Pencil size={10} /> {isFa ? 'ویرایش متن' : 'Edit Lyrics'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center text-center gap-2.5 px-3" dir={isFa ? 'rtl' : 'ltr'}>
                  <FileText size={22} className="text-white/35" />
                  <p className="text-[12px] font-medium text-white/80">
                    {isFa ? 'هنوز متن آهنگی اضافه نشده' : 'No lyrics added yet'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onEditTrack(currentTrack, 'lyrics')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gp-accent)] px-3 py-1.5 text-[11px] font-semibold text-[#081018]"
                  >
                    <Pencil size={11} /> {isFa ? 'افزودن متن' : 'Add Lyrics'}
                  </button>
                </div>
              )}
            </div>
          ) : screenMode === 'fx' ? (
            /* Dual-tab FX Panel: Speed/Pitch/Bass + Cover Shape & Animation */
            <div className="relative z-10 flex-1 min-h-0 overflow-y-auto glass-scroll px-3.5 py-2 text-white flex flex-col gap-2" dir={isFa ? 'rtl' : 'ltr'}>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-white/8 p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setFxTab('sound')}
                  className={`rounded-md py-1 text-[10.5px] font-semibold transition-colors ${
                    fxTab === 'sound'
                      ? 'bg-[var(--gp-accent)] text-[#081018]'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  {isFa ? 'افکت صدا' : 'Sound FX'}
                </button>
                <button
                  type="button"
                  onClick={() => setFxTab('cover')}
                  className={`rounded-md py-1 text-[10.5px] font-semibold transition-colors ${
                    fxTab === 'cover'
                      ? 'bg-[var(--gp-accent)] text-[#081018]'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  {isFa ? 'کاور و حرکت' : 'Cover & Motion'}
                </button>
              </div>

              {fxTab === 'sound' ? (
                <div className="flex flex-1 flex-col justify-between gap-2">
                  {/* Speed Control */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-medium text-white/85">
                        {isFa ? 'سرعت (گام)' : 'Speed (Pitch)'}
                      </span>
                      <span className="font-mono-num text-[var(--gp-accent)] font-semibold" dir="ltr">
                        {settings.playbackSpeed.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={settings.playbackSpeed}
                      onChange={(e) => onUpdateSettings({ playbackSpeed: Number(e.target.value) })}
                      aria-label={isFa ? 'سرعت پخش' : 'Playback speed'}
                      className="gp-range w-full"
                    />
                    <div className="grid grid-cols-4 gap-1" dir="ltr">
                      {[0.75, 1.0, 1.25, 1.5].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => onUpdateSettings({ playbackSpeed: preset })}
                          className={`rounded py-0.5 text-[10px] font-mono-num font-semibold transition-colors ${
                            Math.abs(settings.playbackSpeed - preset) < 0.01
                              ? 'bg-[var(--gp-accent)] text-[#081018]'
                              : 'bg-white/10 text-white/75 hover:bg-white/15'
                          }`}
                        >
                          {preset}×
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Pitch Link Toggle */}
                  <div className="flex items-center justify-between gap-2 border-y border-white/10 py-1.5">
                    <span className="text-[10px] text-white/80">
                      {isFa ? 'اتصال گام به سرعت' : 'Link Pitch to Speed'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ preservePitch: !settings.preservePitch })}
                      className={`rounded-md px-2 py-0.5 text-[9.5px] font-semibold transition-colors whitespace-nowrap ${
                        !settings.preservePitch
                          ? 'bg-[var(--gp-accent)] text-[#081018]'
                          : 'bg-white/12 text-white/75'
                      }`}
                    >
                      {!settings.preservePitch
                        ? isFa
                          ? 'وینیل / تغییر گام'
                          : 'Vinyl / Pitch On'
                        : isFa
                          ? 'حفظ گام صدا'
                          : 'Preserve Pitch'}
                    </button>
                  </div>

                  {/* Bass Booster */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-medium text-white/85">
                        {isFa ? 'تقویت بیس' : 'Bass Booster'}
                      </span>
                      <span className="font-mono-num text-[var(--gp-accent)] font-semibold" dir="ltr">
                        {settings.bassBoostDb > 0 ? `+${settings.bassBoostDb} dB` : isFa ? 'خاموش' : 'Off'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      step={1}
                      value={settings.bassBoostDb}
                      onChange={(e) => onUpdateSettings({ bassBoostDb: Number(e.target.value) })}
                      aria-label={isFa ? 'سطح تقویت بیس' : 'Bass booster level'}
                      className="gp-range w-full"
                    />
                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { db: 0, label: 'Off', faLabel: 'خاموش' },
                        { db: 8, label: 'Soft', faLabel: 'ملایم' },
                        { db: 16, label: 'Deep', faLabel: 'عمیق' },
                        { db: 24, label: 'Max', faLabel: 'حداکثر' },
                      ].map((item) => (
                        <button
                          key={item.db}
                          type="button"
                          onClick={() => onUpdateSettings({ bassBoostDb: item.db })}
                          className={`rounded py-0.5 text-[10px] font-semibold transition-colors ${
                            settings.bassBoostDb === item.db
                              ? 'bg-[var(--gp-accent)] text-[#081018]'
                              : 'bg-white/10 text-white/75 hover:bg-white/15'
                          }`}
                        >
                          {isFa ? item.faLabel : item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 flex-col justify-between gap-2">
                  {/* Cover Shape */}
                  <div className="space-y-1">
                    <p className="text-[10.5px] font-medium text-white/80">
                      {isFa ? 'شکل کاور' : 'Cover Shape'}
                    </p>
                    <div className="grid grid-cols-3 gap-1">
                      {COVER_SHAPES.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => onUpdateSettings({ coverShape: s.id })}
                          className={`rounded py-1 text-[10px] font-semibold transition-colors ${
                            settings.coverShape === s.id
                              ? 'bg-[var(--gp-accent)] text-[#081018]'
                              : 'bg-white/10 text-white/75 hover:bg-white/15'
                          }`}
                        >
                          {isFa ? s.faLabel : s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Cover Animation */}
                  <div className="space-y-1">
                    <p className="text-[10.5px] font-medium text-white/80">
                      {isFa ? 'انیمیشن' : 'Animation'}
                    </p>
                    <div className="grid grid-cols-3 gap-1">
                      {COVER_ANIMATIONS.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => onUpdateSettings({ coverAnimation: a.id })}
                          className={`rounded py-1 px-1 text-[9.5px] font-semibold truncate transition-colors ${
                            settings.coverAnimation === a.id
                              ? 'bg-[var(--gp-accent)] text-[#081018]'
                              : 'bg-white/10 text-white/75 hover:bg-white/15'
                          }`}
                        >
                          {isFa ? a.faLabel : a.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick Pink Bow toggle + iPod Color swatches */}
                  <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-1.5">
                    <div className="flex items-center gap-1 min-w-0">
                      {SHELL_FINISHES.slice(1).map((finish) => (
                        <button
                          key={finish.id}
                          type="button"
                          title={isFa ? finish.faLabel : finish.label}
                          aria-label={isFa ? `رنگ بدنه ${finish.faLabel}` : `Pod color ${finish.label}`}
                          onClick={() => onUpdateSettings({ shellFinish: finish.id })}
                          className={`h-4 w-4 rounded-full shrink-0 transition-transform hover:scale-110 ${
                            settings.shellFinish === finish.id
                              ? 'ring-2 ring-[var(--gp-accent)] ring-offset-1 ring-offset-black'
                              : 'ring-1 ring-white/30'
                          }`}
                          style={{ background: finish.swatch }}
                        />
                      ))}
                      <input
                        type="color"
                        value={settings.customShellColor || '#1e3a5f'}
                        onChange={(e) =>
                          onUpdateSettings({
                            shellFinish: 'custom',
                            customShellColor: e.target.value,
                          })
                        }
                        title={isFa ? 'رنگ دلخواه بدنه' : 'Custom shell color'}
                        aria-label={isFa ? 'رنگ دلخواه بدنه' : 'Custom shell color'}
                        className="h-4 w-4 cursor-pointer rounded-full border-0 bg-transparent p-0 shrink-0"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const nextBow = !(settings.coverSticker === 'bow' || settings.showPinkBow);
                        onUpdateSettings({
                          showPinkBow: nextBow,
                          coverSticker: nextBow ? 'bow' : 'none',
                        });
                      }}
                      className={`rounded-md px-2 py-0.5 text-[9.5px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        settings.coverSticker === 'bow' || settings.showPinkBow
                          ? 'bg-pink-400 text-[#240715]'
                          : 'bg-white/12 text-white/75'
                      }`}
                    >
                      {isFa
                        ? settings.coverSticker === 'bow' || settings.showPinkBow
                          ? 'پاپیون روشن'
                          : 'پاپیون خاموش'
                        : settings.coverSticker === 'bow' || settings.showPinkBow
                          ? 'Bow On'
                          : 'Bow Off'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Classic iPod Now Playing Screen Layout */
            <div className="relative z-10 flex flex-1 min-h-0 flex-col justify-between px-3.5 py-3 text-white">
              {/* Top track count & Shuffle / Repeat indicators */}
              <div className="flex items-center justify-between text-[10px] text-white/55">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono-num">
                    {queueTracks.length > 0
                      ? isFa
                        ? `${currentIndex + 1} از ${queueTracks.length}`
                        : `${currentIndex + 1} of ${queueTracks.length}`
                      : isFa
                        ? '1 از 1'
                        : '1 of 1'}
                  </span>
                  {Math.abs(settings.playbackSpeed - 1) > 0.01 && (
                    <span className="font-mono-num text-[var(--gp-accent)]">
                      {settings.playbackSpeed.toFixed(2)}×
                    </span>
                  )}
                  {settings.bassBoostDb > 0 && (
                    <span className="font-mono-num text-[var(--gp-accent)]">
                      +{settings.bassBoostDb}dB
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleShuffle}
                    aria-label={isFa ? 'پخش تصادفی' : 'Toggle shuffle'}
                    aria-pressed={shuffle}
                    className={`p-1 rounded transition-colors ${
                      shuffle ? 'text-[var(--gp-accent)]' : 'text-white/40 hover:text-white/80'
                    }`}
                  >
                    <Shuffle size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={onCycleRepeat}
                    aria-label={
                      isFa
                        ? `تکرار: ${repeat === 'off' ? 'خاموش' : repeat === 'one' ? 'یک آهنگ' : 'همه'}`
                        : `Repeat mode: ${repeat}`
                    }
                    className={`p-1 rounded transition-colors ${
                      repeat !== 'off' ? 'text-[var(--gp-accent)]' : 'text-white/40 hover:text-white/80'
                    }`}
                  >
                    {repeat === 'one' ? <Repeat1 size={11} /> : <Repeat size={11} />}
                  </button>
                </div>
              </div>

              {/* Artwork (or muted looping video cover) + optional Pink Bow + Track Info */}
              <div className="flex items-center gap-3.5 min-w-0 my-1">
                <div className="relative shrink-0">
                  <AlbumArt
                    track={currentTrack}
                    className="h-[88px] w-[88px] shadow-[0_10px_22px_rgba(0,0,0,0.55)]"
                    shape={settings.coverShape}
                    animation={settings.coverAnimation}
                    iconSize={30}
                    isPlaying={isPlaying}
                  />
                  <CoverStickerBadge
                    sticker={settings.coverSticker !== 'none' ? settings.coverSticker : settings.showPinkBow ? 'bow' : 'none'}
                    size="md"
                    className="absolute -top-3 -right-3 rotate-[14deg] z-30"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p
                    dir="auto"
                    className="font-display text-[15px] font-semibold leading-snug truncate text-white"
                  >
                    {currentTrack.title}
                  </p>
                  <p dir="auto" className="text-[12px] truncate text-white/75">
                    {currentTrack.artist}
                  </p>
                  <p dir="auto" className="text-[11px] truncate text-white/50">
                    {currentTrack.album}
                  </p>
                </div>
              </div>

              {/* Live Compact Visualizer inside the screen */}
              <div className="h-9 w-full">
                <AudioVisualizer
                  analyser={analyser}
                  mode={visualizerMode}
                  isPlaying={isPlaying}
                  accentHex={accentHex}
                  compact
                  className="h-full w-full"
                />
              </div>

              {/* Classic Progress Bar OR Transient Volume Bar (when rotating wheel) */}
              {showVolumeBar ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onVolumeChange(volume === 0 ? 0.75 : 0)}
                      aria-label={
                        volume === 0
                          ? isFa
                            ? 'وصل صدا'
                            : 'Unmute'
                          : isFa
                            ? 'بی‌صدا'
                            : 'Mute'
                      }
                      className="text-white/75 hover:text-white shrink-0"
                    >
                      {volume === 0 ? <VolumeX size={12} /> : <Volume2 size={12} />}
                    </button>
                    <div className="relative flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-[width] duration-75"
                        style={{ width: `${volume * 100}%`, backgroundColor: accentHex }}
                      />
                    </div>
                    <span className="font-mono-num text-[10px] text-white/70 w-8 text-right">
                      {Math.round(volume * 100)}%
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="relative flex items-center">
                    <div className="pointer-events-none absolute left-0 right-0 h-1 rounded-full bg-white/20 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${progressPct}%`, backgroundColor: accentHex }}
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, duration)}
                      step={0.1}
                      value={Math.min(currentTime, Math.max(1, duration))}
                      onChange={(e) => onSeek(Number(e.target.value))}
                      aria-label={isFa ? 'موقعیت پخش' : 'Seek track position'}
                      className="gp-range relative z-10 w-full"
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono-num text-[10.5px] text-white/65">
                    <span>{formatDuration(currentTime)}</span>
                    <span>-{formatDuration(remaining)}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Classic Frosted-Glass Circular Click Wheel */}
        <div className="relative z-10 flex items-center justify-center pt-1">
          <ClickWheel
            isPlaying={isPlaying}
            sensitivity={settings.clickWheelSensitivity}
            hapticsEnabled={settings.hapticFeedback}
            onScrollStep={handleWheelScroll}
            onMenu={() => {
              if (screenMode !== 'player') setScreenMode('player');
              else onMenu?.();
            }}
            onSelect={handleWheelSelect}
            onPrev={onPrev}
            onNext={onNext}
            onPlayPause={onPlayPause}
            onTickSound={onTickSound}
            size="lg"
            wheelGlow={settings.wheelGlow}
          />
        </div>
      </div>
    </div>
  );
}
