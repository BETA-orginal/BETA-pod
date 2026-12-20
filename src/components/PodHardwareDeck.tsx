import { useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Pause,
  Play,
  Search,
  Smartphone,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  AppRoute,
  CoverAnimation,
  CoverShape,
  CoverSticker,
  SensitivityLevel,
  ShellTexture,
  ThemeMode,
  Track,
  VisualizerMode,
} from '../types/music';
import { formatDuration, normalizeSearchText } from '../utils/text';
import { AlbumArt } from './AlbumArt';
import { AudioVisualizer } from './AudioVisualizer';
import { ClickWheel } from './ClickWheel';
import { CoverStickerBadge } from './PinkBow';

export interface HomeMenuItem {
  id: AppRoute;
  label: string;
  count?: number;
}

interface PodHardwareDeckProps {
  language: AppLanguage;
  route: AppRoute;
  menuItems: HomeMenuItem[];
  selectedMenuIndex: number;
  allTracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  accentHex: string;
  analyser: AnalyserNode | null;
  visualizerMode: VisualizerMode;
  sensitivity: SensitivityLevel;
  hapticsEnabled: boolean;
  showPinkBow?: boolean;
  coverSticker?: CoverSticker;
  shellTexture?: ShellTexture;
  wheelGlow?: boolean;
  coverShape?: CoverShape;
  coverAnimation?: CoverAnimation;
  screenTheme?: ThemeMode;
  onScrollStep: (dir: 1 | -1) => void;
  onMenu: () => void;
  onSelect: () => void;
  onPrev: () => void;
  onNext: () => void;
  onPlayPause: () => void;
  onTickSound: () => void;
  onJumpToRoute: (route: AppRoute) => void;
  onToggleMute: () => void;
  onPlayTrack: (track: Track, queueTracks?: Track[]) => void;
  onImportClick: () => void;
}

/**
 * Classic iPod-proportioned BETA POD hardware player:
 * frosted glass rectangular chassis, diagonal glossy sheen, recessed dark-bezel
 * screen with built-in phone/local song search, and interactive circular Click Wheel.
 */
export function PodHardwareDeck({
  language,
  route,
  menuItems,
  selectedMenuIndex,
  allTracks,
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  volume,
  accentHex,
  analyser,
  visualizerMode,
  sensitivity,
  hapticsEnabled,
  showPinkBow = false,
  coverSticker = 'none',
  shellTexture = 'smooth',
  wheelGlow = false,
  coverShape = 'rounded',
  coverAnimation = 'gramophone',
  screenTheme = 'dark',
  onScrollStep,
  onMenu,
  onSelect,
  onPrev,
  onNext,
  onPlayPause,
  onTickSound,
  onJumpToRoute,
  onToggleMute,
  onPlayTrack,
  onImportClick,
}: PodHardwareDeckProps) {
  const isFa = language === 'fa';
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchScope, setSearchScope] = useState<'all' | 'phone'>('all');
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const showMiniNowPlaying = route === 'now-playing';

  const phoneTracksCount = useMemo(
    () => allTracks.filter((t) => t.sourceType === 'local').length,
    [allTracks],
  );

  const filteredSearchTracks = useMemo(() => {
    const base =
      searchScope === 'phone'
        ? allTracks.filter((t) => t.sourceType === 'local')
        : allTracks;
    const norm = normalizeSearchText(query);
    if (!norm) return base;
    const tokens = norm.split(' ').filter(Boolean);
    return base.filter((t) => {
      const hay = normalizeSearchText(`${t.title} ${t.artist} ${t.album} ${t.genre}`);
      return tokens.every((tok) => hay.includes(tok));
    });
  }, [allTracks, query, searchScope]);

  const toggleSearch = () => {
    setSearchOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => inputRef.current?.focus(), 50);
      } else {
        setQuery('');
      }
      return next;
    });
  };

  return (
    <div
      data-texture={shellTexture}
      className="glass-device relative overflow-hidden rounded-[28px] px-4 pt-4 pb-8 flex flex-col gap-7 w-full max-w-[332px] mx-auto select-none"
    >
      {/* Classic diagonal glass reflection sheen across the entire iPod front face */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            'linear-gradient(112deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.06) 44%, rgba(255,255,255,0) 44.3%)',
        }}
      />

      {/* Recessed Classic Rectangular Glossy Screen (Dark or White LCD) */}
      <div
        className={`relative z-10 overflow-hidden rounded-[8px] border border-black/35 dark:border-white/15 bg-[#1b1d22] dark:bg-[#0d0f14] shadow-[inset_0_2px_10px_rgba(0,0,0,0.65)] h-[228px] flex flex-col ${
          screenTheme === 'light' ? 'ipod-screen-light' : ''
        }`}
      >
        {/* Diagonal glass sheen over display */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20"
          style={{
            background:
              'linear-gradient(116deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.04) 48%, rgba(255,255,255,0) 48.2%)',
          }}
        />

        {/* Classic slim status bar INSIDE the top of the screen */}
        <div className="relative z-10 flex items-center justify-between px-2.5 h-7 border-b border-white/10 bg-black/25 text-white/90 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            {isPlaying ? (
              <Play size={10} fill="currentColor" className="text-[var(--gp-accent)] shrink-0" />
            ) : (
              <Pause size={10} fill="currentColor" className="text-white/60 shrink-0" />
            )}
            <span className="font-display text-[11px] font-semibold tracking-tight truncate">
              {searchOpen
                ? isFa
                  ? 'جستجو'
                  : 'Search'
                : showMiniNowPlaying
                  ? isFa
                    ? 'در حال پخش'
                    : 'Now Playing'
                  : isFa
                    ? 'بتا پاد'
                    : 'BETA POD'}
            </span>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={toggleSearch}
              aria-label={
                searchOpen
                  ? isFa
                    ? 'بستن جستجو'
                    : 'Close search'
                  : isFa
                    ? 'جستجوی آهنگ‌های گوشی'
                    : 'Search songs on phone'
              }
              title={isFa ? 'جستجوی آهنگ' : 'Search songs'}
              className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
                searchOpen
                  ? 'bg-white/20 text-[var(--gp-accent)]'
                  : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              {searchOpen ? <X size={12} /> : <Search size={12} />}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={
                volume === 0
                  ? isFa
                    ? 'وصل صدا'
                    : 'Unmute'
                  : isFa
                    ? 'بی‌صدا'
                    : 'Mute'
              }
              className="flex h-6 w-6 items-center justify-center rounded text-white/75 hover:text-white hover:bg-white/10 transition-colors"
            >
              {volume === 0 ? <VolumeX size={12} /> : <Volume2 size={12} />}
            </button>
          </div>
        </div>

        {/* Display Body */}
        {searchOpen ? (
          <div className="relative z-10 flex flex-1 min-h-0 flex-col p-2 gap-1.5">
            {/* Search Input */}
            <div className="flex items-center gap-1.5 rounded-md border border-white/15 bg-black/40 px-2 py-1 focus-within:border-[var(--gp-accent)]">
              <Search size={11} className="text-white/55 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                dir="auto"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isFa ? 'جستجوی آهنگ‌های گوشی...' : 'Search phone songs...'}
                className="min-w-0 flex-1 bg-transparent text-[11px] text-white placeholder:text-white/40 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  aria-label={isFa ? 'پاک کردن جستجو' : 'Clear search'}
                  className="text-white/50 hover:text-white"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            {/* Scope switcher: All Songs vs Phone Songs + Import from Phone */}
            <div className="flex items-center justify-between gap-1 shrink-0">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSearchScope('all')}
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                    searchScope === 'all'
                      ? 'bg-[var(--gp-accent)] text-[#081018]'
                      : 'bg-white/10 text-white/70 hover:text-white'
                  }`}
                >
                  {isFa ? `همه (${allTracks.length})` : `All (${allTracks.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setSearchScope('phone')}
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                    searchScope === 'phone'
                      ? 'bg-[var(--gp-accent)] text-[#081018]'
                      : 'bg-white/10 text-white/70 hover:text-white'
                  }`}
                >
                  <Smartphone size={9} />
                  {isFa ? `گوشی (${phoneTracksCount})` : `Phone (${phoneTracksCount})`}
                </button>
              </div>
              <button
                type="button"
                onClick={onImportClick}
                title={isFa ? 'افزودن آهنگ از گوشی' : 'Add songs from phone'}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--gp-accent)] hover:bg-white/10 transition-colors"
              >
                <Upload size={9} />
                {isFa ? 'افزودن' : 'Add'}
              </button>
            </div>

            {/* Scrollable Search Results */}
            <div className="flex-1 min-h-0 overflow-y-auto glass-scroll flex flex-col gap-0.5 pr-0.5">
              {filteredSearchTracks.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center text-center px-2 py-4 gap-2">
                  <p className="text-[11px] font-medium text-white/75">
                    {searchScope === 'phone' && phoneTracksCount === 0
                      ? isFa
                        ? 'هنوز آهنگی از گوشی اضافه نشده'
                        : 'No phone songs added yet'
                      : isFa
                        ? 'آهنگی پیدا نشد'
                        : 'No music found'}
                  </p>
                  {searchScope === 'phone' && phoneTracksCount === 0 && (
                    <button
                      type="button"
                      onClick={onImportClick}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--gp-accent)] px-2.5 py-1 text-[10px] font-semibold text-[#081018]"
                    >
                      <Upload size={10} />
                      {isFa ? 'انتخاب از گوشی' : 'Pick from Phone'}
                    </button>
                  )}
                </div>
              ) : (
                filteredSearchTracks.map((track) => {
                  const isCurrent = track.id === currentTrack?.id;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => onPlayTrack(track, filteredSearchTracks)}
                      className={`flex items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors ${
                        isCurrent
                          ? 'bg-[var(--gp-accent)]/25 text-white'
                          : 'hover:bg-white/10 text-white/85'
                      }`}
                    >
                      <AlbumArt
                        track={track}
                        className="h-7 w-7"
                        roundedClass="rounded"
                        iconSize={12}
                      />
                      <div className="min-w-0 flex-1">
                        <p dir="auto" className="text-[11px] font-medium truncate">
                          {track.title}
                        </p>
                        <p dir="auto" className="text-[9.5px] text-white/50 truncate">
                          {track.artist}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : showMiniNowPlaying && currentTrack ? (
          <div className="relative z-10 flex flex-1 flex-col justify-between p-3 text-white">
            <div className="flex items-center gap-3">
              <div className="relative shrink-0">
                <AlbumArt
                  track={currentTrack}
                  className="h-[72px] w-[72px] shadow-lg"
                  shape={coverShape}
                  animation={coverAnimation}
                  iconSize={24}
                  isPlaying={isPlaying}
                />
                <CoverStickerBadge
                  sticker={coverSticker !== 'none' ? coverSticker : showPinkBow ? 'bow' : 'none'}
                  size="sm"
                  className="absolute -top-2.5 -right-2.5 rotate-[14deg] z-20"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p dir="auto" className="font-display text-sm font-semibold truncate text-white">
                  {currentTrack.title}
                </p>
                <p dir="auto" className="text-[11px] truncate text-white/65 mt-0.5">
                  {currentTrack.artist}
                </p>
                <p dir="auto" className="text-[10px] truncate text-white/45 mt-0.5">
                  {currentTrack.album}
                </p>
              </div>
            </div>

            <div className="h-12 w-full">
              <AudioVisualizer
                analyser={analyser}
                mode={visualizerMode}
                isPlaying={isPlaying}
                accentHex={accentHex}
                compact
                className="h-full"
              />
            </div>

            <div className="space-y-1">
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full transition-[width] duration-150"
                  style={{ width: `${progressPct}%`, backgroundColor: accentHex }}
                />
              </div>
              <div className="flex items-center justify-between font-mono-num text-[10px] text-white/55">
                <span>{formatDuration(currentTime)}</span>
                <span>-{formatDuration(Math.max(0, duration - currentTime))}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative z-10 flex flex-1 min-h-0">
            {/* Classic split-pane iPod menu left */}
            <div className="w-[56%] border-r border-white/10 py-1 flex flex-col justify-between overflow-hidden">
              {menuItems.map((item, idx) => {
                const isSelected = idx === selectedMenuIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onJumpToRoute(item.id)}
                    className={`flex items-center justify-between px-2.5 py-1 text-left text-[11px] font-medium transition-colors ${
                      isSelected
                        ? 'bg-[var(--gp-accent)] text-[#081018] font-semibold'
                        : 'text-white/80 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    {isSelected && <ChevronRight size={12} className="shrink-0" />}
                  </button>
                );
              })}
            </div>

            {/* Right live artwork preview pane */}
            <div className="w-[44%] p-2.5 flex flex-col items-center justify-center gap-2 text-center">
              {currentTrack ? (
                <>
                  <div className="relative shrink-0">
                    <AlbumArt
                      track={currentTrack}
                      className="h-[88px] w-[88px] shadow-md"
                      shape={coverShape}
                      animation={coverAnimation}
                      iconSize={24}
                      isPlaying={isPlaying}
                    />
                    <CoverStickerBadge
                      sticker={coverSticker !== 'none' ? coverSticker : showPinkBow ? 'bow' : 'none'}
                      size="sm"
                      className="absolute -top-2.5 -right-2.5 rotate-[14deg] z-20"
                    />
                  </div>
                  <div className="w-full min-w-0">
                    <p dir="auto" className="text-[10.5px] font-semibold truncate text-white">
                      {currentTrack.title}
                    </p>
                    <p dir="auto" className="text-[9.5px] truncate text-white/55">
                      {currentTrack.artist}
                    </p>
                  </div>
                  <div className="w-full h-1 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${progressPct}%`, backgroundColor: accentHex }}
                    />
                  </div>
                </>
              ) : (
                <p className="text-[10px] text-white/50">{isFa ? 'بدون آهنگ' : 'No track'}</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Classic Centered Glass Click Wheel */}
      <div className="relative z-10 flex items-center justify-center pt-1">
        <ClickWheel
          isPlaying={isPlaying}
          sensitivity={sensitivity}
          hapticsEnabled={hapticsEnabled}
          onScrollStep={onScrollStep}
          onMenu={() => {
            if (searchOpen) {
              setSearchOpen(false);
              setQuery('');
            } else {
              onMenu();
            }
          }}
          onSelect={onSelect}
          onPrev={onPrev}
          onNext={onNext}
          onPlayPause={onPlayPause}
          onTickSound={onTickSound}
          size="lg"
          wheelGlow={wheelGlow}
        />
      </div>
    </div>
  );
}
