import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Disc3,
  Music2,
  Play,
  Search,
  Shuffle,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  AppSettings,
  LibraryCategory,
  Playlist,
  Track,
} from '../types/music';
import {
  compareTracksByTitle,
  getIndexBucket,
  normalizeSearchText,
} from '../utils/text';
import { AlbumArt } from './AlbumArt';
import { NiagaraEdgeScroller } from './NiagaraEdgeScroller';
import { TrackRow } from './TrackRow';

interface LibraryViewProps {
  tracks: Track[];
  playlists: Playlist[];
  favorites: Set<string>;
  recentIds: string[];
  activeCategory: LibraryCategory;
  currentTrackId: string | null;
  isPlaying: boolean;
  settings: AppSettings;
  highlightedTrackIndex: number;
  onSelectCategory: (cat: LibraryCategory) => void;
  onPlayTrack: (track: Track, queueTracks: Track[]) => void;
  onShufflePlay: (queueTracks: Track[]) => void;
  onToggleFavorite: (trackId: string) => void;
  onOpenOptions: (track: Track) => void;
  onImportClick: () => void;
  onOpenPlaylistsRoute: () => void;
}

const CATEGORY_TABS: Array<{ id: LibraryCategory; label: string; faLabel: string }> = [
  { id: 'all', label: 'All Songs', faLabel: 'همه آهنگ‌ها' },
  { id: 'artists', label: 'Artists', faLabel: 'خوانندگان' },
  { id: 'albums', label: 'Albums', faLabel: 'آلبوم‌ها' },
  { id: 'genres', label: 'Genres', faLabel: 'ژانرها' },
  { id: 'playlists', label: 'Playlists', faLabel: 'پلی‌لیست‌ها' },
  { id: 'favorites', label: 'Favorites', faLabel: 'موردعلاقه‌ها' },
  { id: 'recent', label: 'Recent', faLabel: 'اخیر' },
];

export function LibraryView({
  tracks,
  playlists,
  favorites,
  recentIds,
  activeCategory,
  currentTrackId,
  isPlaying,
  settings,
  highlightedTrackIndex,
  onSelectCategory,
  onPlayTrack,
  onShufflePlay,
  onToggleFavorite,
  onOpenOptions,
  onImportClick,
  onOpenPlaylistsRoute,
}: LibraryViewProps) {
  const isFa = settings.language === 'fa';
  const [searchOpen, setSearchOpen] = useState(false);
  const [rawQuery, setRawQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [drillFilter, setDrillFilter] = useState<{
    type: 'artist' | 'album' | 'genre';
    value: string;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // Debounce search query cleanly for large local libraries
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(rawQuery);
    }, 100);
    return () => window.clearTimeout(timer);
  }, [rawQuery]);

  // Reset drill filter when switching category tabs
  useEffect(() => {
    setDrillFilter(null);
  }, [activeCategory]);

  // Focus input when opening search
  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [searchOpen]);

  const normalizedQuery = useMemo(
    () => normalizeSearchText(debouncedQuery),
    [debouncedQuery],
  );

  // Pre-index normalized search strings once per library update
  const searchIndex = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tracks) {
      map.set(
        t.id,
        normalizeSearchText(`${t.title} ${t.artist} ${t.album} ${t.genre}`),
      );
    }
    return map;
  }, [tracks]);

  const baseTracks = useMemo(() => {
    let pool = tracks;
    if (activeCategory === 'favorites') {
      pool = tracks.filter((t) => favorites.has(t.id));
    } else if (activeCategory === 'recent') {
      const byId = new Map(tracks.map((t) => [t.id, t]));
      pool = recentIds.map((id) => byId.get(id)).filter((t): t is Track => Boolean(t));
    }

    if (drillFilter) {
      pool = pool.filter((t) => {
        if (drillFilter.type === 'artist') return t.artist === drillFilter.value;
        if (drillFilter.type === 'album') return t.album === drillFilter.value;
        return t.genre === drillFilter.value;
      });
    }

    // Apply search across the full library when query is active
    if (normalizedQuery) {
      const sourcePool = drillFilter || activeCategory === 'favorites' || activeCategory === 'recent' ? pool : tracks;
      const tokens = normalizedQuery.split(' ').filter(Boolean);
      pool = sourcePool.filter((t) => {
        const hay = searchIndex.get(t.id) || '';
        return tokens.every((tok) => hay.includes(tok));
      });
    }

    // Sort according to user preference (unless viewing Recent history without search)
    if (activeCategory === 'recent' && !normalizedQuery && !drillFilter) {
      return pool;
    }

    const sorted = [...pool];
    sorted.sort((a, b) => {
      if (settings.sortBy === 'title-desc') return compareTracksByTitle(b.title, a.title);
      if (settings.sortBy === 'artist-asc') return compareTracksByTitle(a.artist, b.artist);
      if (settings.sortBy === 'album-asc') return compareTracksByTitle(a.album, b.album);
      if (settings.sortBy === 'recent') return b.addedAt - a.addedAt;
      return compareTracksByTitle(a.title, b.title);
    });
    return sorted;
  }, [tracks, favorites, recentIds, activeCategory, drillFilter, normalizedQuery, searchIndex, settings.sortBy]);

  // Group into A-Z / Persian آ-ی / # sections for Niagara Launcher edge scroll
  const { sections, availableBuckets } = useMemo(() => {
    const map = new Map<string, Track[]>();
    const useArtistBucket = settings.sortBy === 'artist-asc';
    const useAlbumBucket = settings.sortBy === 'album-asc';

    for (const t of baseTracks) {
      const keySource = useArtistBucket ? t.artist : useAlbumBucket ? t.album : t.title;
      const bucket = getIndexBucket(keySource);
      const list = map.get(bucket);
      if (list) list.push(t);
      else map.set(bucket, [t]);
    }

    const ordered = Array.from(map.entries()).map(([letter, items]) => ({
      letter,
      items,
    }));

    return {
      sections: ordered,
      availableBuckets: new Set(ordered.map((s) => s.letter)),
    };
  }, [baseTracks, settings.sortBy]);

  // Artist / Album / Genre aggregated views
  const artistsList = useMemo(() => {
    const map = new Map<string, Track[]>();
    for (const t of tracks) {
      const arr = map.get(t.artist) ?? [];
      arr.push(t);
      map.set(t.artist, arr);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => compareTracksByTitle(a, b))
      .map(([name, items]) => ({ name, items, artwork: items.find((i) => i.artwork)?.artwork, gradient: items[0]?.artworkGradient }));
  }, [tracks]);

  const albumsList = useMemo(() => {
    const map = new Map<string, Track[]>();
    for (const t of tracks) {
      const arr = map.get(t.album) ?? [];
      arr.push(t);
      map.set(t.album, arr);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => compareTracksByTitle(a, b))
      .map(([name, items]) => ({
        name,
        artist: items[0]?.artist || '',
        items,
        artwork: items.find((i) => i.artwork)?.artwork,
        gradient: items[0]?.artworkGradient,
      }));
  }, [tracks]);

  const genresList = useMemo(() => {
    const map = new Map<string, Track[]>();
    for (const t of tracks) {
      const arr = map.get(t.genre) ?? [];
      arr.push(t);
      map.set(t.genre, arr);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => compareTracksByTitle(a, b))
      .map(([name, items]) => ({ name, items, gradient: items[0]?.artworkGradient }));
  }, [tracks]);

  const handleJumpToLetter = (letter: string) => {
    const node = sectionRefs.current.get(letter);
    const container = listScrollRef.current;
    if (!node || !container) return;
    container.scrollTo({
      top: Math.max(0, node.offsetTop - 4),
      behavior: 'auto',
    });
  };

  const isShowingTrackList =
    Boolean(normalizedQuery) ||
    Boolean(drillFilter) ||
    activeCategory === 'all' ||
    activeCategory === 'favorites' ||
    activeCategory === 'recent';

  const headingTitle = drillFilter
    ? drillFilter.value
    : normalizedQuery
      ? isFa ? 'نتایج جستجو' : 'Search Results'
      : activeCategory === 'all'
        ? isFa ? 'کتابخانه موزیک' : 'Music Library'
        : activeCategory === 'favorites'
          ? isFa ? 'موردعلاقه‌ها' : 'Favorites'
          : activeCategory === 'recent'
            ? isFa ? 'اخیراً پخش‌شده' : 'Recently Played'
            : activeCategory === 'artists'
              ? isFa ? 'خوانندگان' : 'Artists'
              : activeCategory === 'albums'
                ? isFa ? 'آلبوم‌ها' : 'Albums'
                : isFa ? 'ژانرها' : 'Genres';

  return (
    <div className="flex flex-col gap-4 h-full min-h-0 animate-gp-in">
      {/* Header Row with Title, Search Toggle & Import */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {drillFilter && (
            <button
              type="button"
              onClick={() => setDrillFilter(null)}
              aria-label={isFa ? 'بازگشت' : 'Back'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl glass-panel text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors"
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <div className="min-w-0">
            <h2 dir="auto" className="font-display text-2xl sm:text-3xl font-semibold tracking-tight truncate text-[var(--gp-text)]">
              {headingTitle}
            </h2>
            <p className="text-xs text-[var(--gp-text-muted)] font-mono-num">
              {isShowingTrackList
                ? isFa
                  ? `${baseTracks.length} آهنگ`
                  : `${baseTracks.length} ${baseTracks.length === 1 ? 'track' : 'tracks'}`
                : activeCategory === 'artists'
                  ? isFa ? `${artistsList.length} خواننده` : `${artistsList.length} artists`
                  : activeCategory === 'albums'
                    ? isFa ? `${albumsList.length} آلبوم` : `${albumsList.length} albums`
                    : isFa ? `${genresList.length} ژانر` : `${genresList.length} genres`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => {
                if (prev && rawQuery) {
                  setRawQuery('');
                  setDebouncedQuery('');
                }
                return !prev;
              });
            }}
            aria-label={searchOpen ? 'Close search' : 'Search music library'}
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-all duration-150 ${
              searchOpen || rawQuery
                ? 'bg-[var(--gp-accent-soft)] border-[var(--gp-accent)]/40 text-[var(--gp-accent)]'
                : 'border-[var(--gp-border)] bg-[var(--gp-surface)] text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]'
            }`}
          >
            {searchOpen ? <X size={17} /> : <Search size={17} />}
          </button>

          <button
            type="button"
            onClick={onImportClick}
            aria-label="Import local audio files"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors whitespace-nowrap shrink-0"
          >
            <Upload size={14} className="text-[var(--gp-accent)]" />
            <span className="hidden sm:inline">{isFa ? 'افزودن' : 'Import'}</span>
          </button>
        </div>
      </div>

      {/* Expandable Glassmorphism Search Bar */}
      <div
        className={`overflow-hidden transition-all duration-200 ${
          searchOpen || rawQuery ? 'max-h-20 opacity-100' : 'max-h-0 opacity-0 pointer-events-none'
        }`}
      >
        <div className="glass-panel rounded-2xl px-3.5 py-2 flex items-center gap-2.5 focus-within:border-[var(--gp-accent)]/60 transition-colors">
          <Search size={17} className="text-[var(--gp-accent)] shrink-0" />
          <input
            ref={searchInputRef}
            type="text"
            dir="auto"
            value={rawQuery}
            onChange={(e) => setRawQuery(e.target.value)}
            placeholder={
              isFa
                ? 'جستجوی آهنگ، خواننده، آلبوم یا ژانر...'
                : 'Search songs, artists, albums, genres...'
            }
            aria-label={isFa ? 'جستجوی آهنگ، خواننده، آلبوم یا ژانر' : 'Search songs, artists, albums, or genres'}
            className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-[var(--gp-text)] placeholder:text-[var(--gp-text-muted)] focus:outline-none"
          />
          {rawQuery && (
            <button
              type="button"
              onClick={() => {
                setRawQuery('');
                setDebouncedQuery('');
                searchInputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--gp-text-muted)] hover:text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 glass-scroll">
        {CATEGORY_TABS.map((tab) => {
          const active = activeCategory === tab.id && !drillFilter;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === 'playlists') {
                  onOpenPlaylistsRoute();
                } else {
                  onSelectCategory(tab.id);
                }
              }}
              className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[var(--gp-accent)] text-[#081018] shadow-sm'
                  : 'bg-[var(--gp-surface)] text-[var(--gp-text-secondary)] border border-[var(--gp-border)] hover:text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]'
              }`}
            >
              {isFa ? tab.faLabel : tab.label}
            </button>
          );
        })}
      </div>

      {/* Quick Action Bar for Track Lists */}
      {isShowingTrackList && baseTracks.length > 0 && (
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onPlayTrack(baseTracks[0], baseTracks)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[var(--gp-accent)] px-4 text-xs font-semibold text-[#081018] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <Play size={14} fill="currentColor" />
            {isFa ? 'پخش همه' : 'Play All'}
          </button>
          <button
            type="button"
            onClick={() => onShufflePlay(baseTracks)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-4 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors whitespace-nowrap shrink-0"
          >
            <Shuffle size={14} />
            {isFa ? 'تصادفی' : 'Shuffle'}
          </button>
        </div>
      )}

      {/* Main Scrollable Content Area with Niagara Edge Scroller */}
      <div className="relative flex-1 min-h-[320px] lg:min-h-0 glass-panel rounded-3xl overflow-hidden">
        <div
          ref={listScrollRef}
          className={`h-full max-h-[58vh] lg:max-h-[calc(100vh-300px)] overflow-y-auto glass-scroll p-3 sm:p-4 ${
            isShowingTrackList && settings.showEdgeIndex ? 'pr-9' : ''
          }`}
        >
          {isShowingTrackList ? (
            baseTracks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 px-6 text-center gap-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--gp-surface-subtle)] text-[var(--gp-text-muted)]">
                  <Music2 size={26} strokeWidth={1.5} />
                </div>
                <p className="font-display text-lg font-semibold text-[var(--gp-text)]">
                  {normalizedQuery
                    ? isFa ? 'آهنگی پیدا نشد' : 'No music found'
                    : isFa ? 'هنوز موردی وجود ندارد' : 'Nothing here yet'}
                </p>
                <p className="text-xs text-[var(--gp-text-secondary)] max-w-xs">
                  {normalizedQuery
                    ? isFa
                      ? `هیچ آهنگی با عبارت «${rawQuery}» پیدا نشد.`
                      : `No tracks matched "${rawQuery}". Try searching by partial title, artist, album, or spelling.`
                    : activeCategory === 'favorites'
                      ? isFa
                        ? 'روی قلب هر آهنگ بزنید تا در موردعلاقه‌ها ذخیره شود.'
                        : 'Tap the heart on any song to save it to your favorites.'
                      : isFa
                        ? 'فایل‌های MP3، WAV، FLAC، AAC، M4A یا OGG را از دستگاه خود وارد کنید.'
                        : 'Import MP3, WAV, FLAC, AAC, M4A, or OGG files directly from your device.'}
                </p>
                {normalizedQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRawQuery('');
                      setDebouncedQuery('');
                    }}
                    className="mt-1 min-h-[40px] rounded-xl border border-[var(--gp-border-strong)] bg-[var(--gp-surface)] px-4 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]"
                  >
                    {isFa ? 'پاک کردن جستجو' : 'Clear Search'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onImportClick}
                    className="mt-1 min-h-[40px] rounded-xl bg-[var(--gp-accent)] px-4 text-xs font-semibold text-[#081018]"
                  >
                    {isFa ? 'افزودن فایل‌های صوتی' : 'Import Audio Files'}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {(() => {
                  let runningIndex = 0;
                  return sections.map((section) => (
                    <div
                      key={section.letter}
                      ref={(el) => {
                        if (el) sectionRefs.current.set(section.letter, el);
                        else sectionRefs.current.delete(section.letter);
                      }}
                    >
                      <div className="px-2.5 pb-1 pt-1.5 flex items-center justify-between border-b border-[var(--gp-border)]/70 mb-1.5">
                        <span className="font-display text-xs font-semibold text-[var(--gp-accent)]">
                          {section.letter}
                        </span>
                        <span className="font-mono-num text-[11px] text-[var(--gp-text-muted)]">
                          {section.items.length}
                        </span>
                      </div>
                      <div className="flex flex-col gap-1">
                        {section.items.map((track) => {
                          const flatIdx = runningIndex++;
                          return (
                            <TrackRow
                              key={track.id}
                              language={settings.language}
                              track={track}
                              isCurrent={track.id === currentTrackId}
                              isPlaying={isPlaying}
                              isFavorite={favorites.has(track.id)}
                              isHighlighted={flatIdx === highlightedTrackIndex}
                              onPlay={() => onPlayTrack(track, baseTracks)}
                              onToggleFavorite={() => onToggleFavorite(track.id)}
                              onMoreOptions={() => onOpenOptions(track)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ));
                })()}
              </div>
            )
          ) : activeCategory === 'artists' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {artistsList.map((artist) => (
                <button
                  key={artist.name}
                  type="button"
                  onClick={() => setDrillFilter({ type: 'artist', value: artist.name })}
                  className="flex items-center gap-3.5 rounded-2xl p-3 text-left bg-[var(--gp-surface-subtle)] hover:bg-[var(--gp-surface-hover)] border border-transparent hover:border-[var(--gp-border)] transition-all duration-150"
                >
                  <AlbumArt
                    artwork={artist.artwork}
                    gradient={artist.gradient}
                    alt={artist.name}
                    className="h-14 w-14"
                    roundedClass="rounded-full"
                    iconSize={22}
                  />
                  <div className="min-w-0 flex-1">
                    <p dir="auto" className="font-display text-sm font-semibold truncate text-[var(--gp-text)]">
                      {artist.name}
                    </p>
                    <p className="text-xs text-[var(--gp-text-secondary)] font-mono-num mt-0.5">
                      {isFa
                        ? `${artist.items.length} آهنگ`
                        : `${artist.items.length} ${artist.items.length === 1 ? 'track' : 'tracks'}`}
                    </p>
                  </div>
                  <Users size={15} className="text-[var(--gp-text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          ) : activeCategory === 'albums' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
              {albumsList.map((album) => (
                <button
                  key={album.name}
                  type="button"
                  onClick={() => setDrillFilter({ type: 'album', value: album.name })}
                  className="group flex flex-col gap-2.5 rounded-2xl p-2.5 text-left bg-[var(--gp-surface-subtle)] hover:bg-[var(--gp-surface-hover)] transition-all duration-150"
                >
                  <AlbumArt
                    artwork={album.artwork}
                    gradient={album.gradient}
                    alt={album.name}
                    className="w-full aspect-square shadow-md transition-transform duration-200 group-hover:scale-[1.02]"
                    roundedClass="rounded-xl"
                    iconSize={32}
                  />
                  <div className="min-w-0 px-0.5">
                    <p dir="auto" className="font-display text-sm font-semibold truncate text-[var(--gp-text)]">
                      {album.name}
                    </p>
                    <p dir="auto" className="text-xs text-[var(--gp-text-secondary)] truncate mt-0.5">
                      {album.artist}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {genresList.map((genre) => (
                <button
                  key={genre.name}
                  type="button"
                  onClick={() => setDrillFilter({ type: 'genre', value: genre.name })}
                  className="flex items-center justify-between gap-3 rounded-2xl p-4 text-left bg-[var(--gp-surface-subtle)] hover:bg-[var(--gp-surface-hover)] border border-transparent hover:border-[var(--gp-border)] transition-all duration-150"
                >
                  <div className="min-w-0">
                    <p dir="auto" className="font-display text-base font-semibold truncate text-[var(--gp-text)]">
                      {genre.name}
                    </p>
                    <p className="text-xs text-[var(--gp-text-secondary)] font-mono-num mt-0.5">
                      {isFa
                        ? `${genre.items.length} آهنگ`
                        : `${genre.items.length} ${genre.items.length === 1 ? 'track' : 'tracks'}`}
                    </p>
                  </div>
                  <Disc3 size={20} className="text-[var(--gp-accent)] shrink-0 opacity-80" />
                </button>
              ))}
              {playlists.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenPlaylistsRoute}
                  className="flex items-center justify-between gap-3 rounded-2xl p-4 text-left border border-dashed border-[var(--gp-border-strong)] hover:bg-[var(--gp-surface-hover)] transition-colors"
                >
                  <div>
                    <p className="font-display text-sm font-semibold text-[var(--gp-text)]">
                      {isFa ? 'مدیریت پلی‌لیست‌ها' : 'Manage Playlists'}
                    </p>
                    <p className="text-xs text-[var(--gp-text-muted)] font-mono-num mt-0.5">
                      {isFa ? `${playlists.length} پلی‌لیست ذخیره شده` : `${playlists.length} saved`}
                    </p>
                  </div>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Niagara Launcher-Inspired Right-Edge Alphabetical Navigation */}
        {isShowingTrackList && baseTracks.length > 0 && settings.showEdgeIndex && (
          <NiagaraEdgeScroller
            availableBuckets={availableBuckets}
            scriptMode={settings.edgeAlphabetMode}
            sensitivity={settings.edgeScrollSensitivity}
            hapticsEnabled={settings.hapticFeedback}
            onSelectLetter={handleJumpToLetter}
          />
        )}
      </div>
    </div>
  );
}
