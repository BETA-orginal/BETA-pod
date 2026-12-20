import { useMemo } from 'react';
import { ChevronRight, Clock, Heart, Play, TrendingUp } from 'lucide-react';
import { AppLanguage, AppRoute, Track } from '../types/music';
import { formatDuration } from '../utils/text';
import { AlbumArt } from './AlbumArt';
import { TrackRow } from './TrackRow';

interface ForYouViewProps {
  language: AppLanguage;
  tracks: Track[];
  favorites: Set<string>;
  recentIds: string[];
  playCounts: Record<string, number>;
  currentTrackId: string | null;
  isPlaying: boolean;
  onPlayTrack: (track: Track, queueTracks: Track[]) => void;
  onToggleFavorite: (trackId: string) => void;
  onOpenOptions: (track: Track) => void;
  onNavigate: (route: AppRoute) => void;
}

export function ForYouView({
  language,
  tracks,
  favorites,
  recentIds,
  playCounts,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onToggleFavorite,
  onOpenOptions,
  onNavigate,
}: ForYouViewProps) {
  const isFa = language === 'fa';
  const tracksById = useMemo(
    () => new Map(tracks.map((t) => [t.id, t])),
    [tracks],
  );

  const favoriteTracks = useMemo(
    () => tracks.filter((t) => favorites.has(t.id)),
    [tracks, favorites],
  );

  const mostPlayedTracks = useMemo(() => {
    return tracks
      .filter((t) => (playCounts[t.id] ?? 0) > 0)
      .sort((a, b) => (playCounts[b.id] ?? 0) - (playCounts[a.id] ?? 0))
      .slice(0, 6);
  }, [tracks, playCounts]);

  const recentTracks = useMemo(
    () =>
      recentIds
        .map((id) => tracksById.get(id))
        .filter((t): t is Track => Boolean(t))
        .slice(0, 8),
    [recentIds, tracksById],
  );

  const totalPlays = useMemo(
    () => Object.values(playCounts).reduce((sum, n) => sum + n, 0),
    [playCounts],
  );

  return (
    <div className="flex flex-col gap-6 animate-gp-in pb-4">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--gp-text)]">
            {isFa ? 'برای شما' : 'For You'}
          </h2>
          <p className="text-xs text-[var(--gp-text-secondary)] mt-0.5 font-mono-num">
            {isFa
              ? `${favoriteTracks.length} موردعلاقه · ${totalPlays} پخش · ${recentTracks.length} اخیر`
              : `${favoriteTracks.length} favorites · ${totalPlays} plays · ${recentTracks.length} recent`}
          </p>
        </div>
      </div>

      {/* Favorites Section */}
      <section className="glass-panel rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Heart size={16} className="text-[var(--gp-accent)]" />
            <h3 className="font-display text-base font-semibold text-[var(--gp-text)]">
              {isFa ? 'موردعلاقه‌ها' : 'Favorites'}
            </h3>
          </div>
          {favoriteTracks.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('favorites')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--gp-text-secondary)] hover:text-[var(--gp-accent)] transition-colors whitespace-nowrap shrink-0"
            >
              {isFa ? 'مشاهده همه' : 'See All'}
              <ChevronRight size={14} />
            </button>
          )}
        </div>

        {favoriteTracks.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--gp-text-muted)]">
            {isFa
              ? 'روی قلب هر آهنگ بزنید تا در موردعلاقه‌ها ذخیره شود.'
              : 'Tap the heart on any song to save it to your favorites.'}
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {favoriteTracks.slice(0, 8).map((track) => {
              const isCurrent = track.id === currentTrackId;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => onPlayTrack(track, favoriteTracks)}
                  className={`group flex flex-col gap-2 rounded-2xl p-2 text-left transition-all duration-150 ${
                    isCurrent
                      ? 'bg-[var(--gp-accent-soft)] ring-1 ring-inset ring-[var(--gp-accent)]/35'
                      : 'bg-[var(--gp-surface-subtle)] hover:bg-[var(--gp-surface-hover)]'
                  }`}
                >
                  <div className="relative overflow-hidden rounded-xl aspect-square">
                    <AlbumArt
                      track={track}
                      className="h-full w-full transition-transform duration-200 group-hover:scale-[1.03]"
                      roundedClass="rounded-xl"
                      iconSize={26}
                    />
                    <div
                      aria-hidden="true"
                      className={`absolute inset-0 flex items-center justify-center bg-black/35 transition-opacity ${
                        isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--gp-accent)] text-[#081018] shadow-lg">
                        <Play size={14} fill="currentColor" className="ml-0.5" />
                      </span>
                    </div>
                  </div>
                  <div className="min-w-0 px-0.5">
                    <p
                      dir="auto"
                      className={`text-xs font-semibold truncate ${
                        isCurrent ? 'text-[var(--gp-accent)]' : 'text-[var(--gp-text)]'
                      }`}
                    >
                      {track.title}
                    </p>
                    <p dir="auto" className="text-[11px] text-[var(--gp-text-secondary)] truncate">
                      {track.artist}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Most Played Section */}
      <section className="glass-panel rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp size={16} className="text-[var(--gp-accent)]" />
            <h3 className="font-display text-base font-semibold text-[var(--gp-text)]">
              {isFa ? 'پربازدیدترین‌ها' : 'Most Played'}
            </h3>
          </div>
          {mostPlayedTracks.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayTrack(mostPlayedTracks[0], mostPlayedTracks)}
              className="text-xs font-medium text-[var(--gp-text-secondary)] hover:text-[var(--gp-accent)] transition-colors whitespace-nowrap shrink-0"
            >
              {isFa ? 'پخش برترین' : 'Play Top'}
            </button>
          )}
        </div>

        {mostPlayedTracks.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--gp-text-muted)]">
            {isFa
              ? 'هر آهنگی که تا انتها پخش شود، یک بار به آمار پربازدیدترین‌ها اضافه می‌شود.'
              : 'Finish playing any song and it will be counted here automatically.'}
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {mostPlayedTracks.map((track, idx) => {
              const count = playCounts[track.id] ?? 0;
              const isCurrent = track.id === currentTrackId;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => onPlayTrack(track, mostPlayedTracks)}
                  className={`flex items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition-all duration-150 ${
                    isCurrent
                      ? 'bg-[var(--gp-accent-soft)] ring-1 ring-inset ring-[var(--gp-accent)]/30'
                      : 'hover:bg-[var(--gp-surface-subtle)]'
                  }`}
                >
                  <span className="w-5 text-center font-mono-num text-xs font-semibold text-[var(--gp-accent)] shrink-0">
                    {idx + 1}
                  </span>
                  <AlbumArt
                    track={track}
                    className="h-11 w-11"
                    roundedClass="rounded-xl"
                    iconSize={18}
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      dir="auto"
                      className={`text-sm font-semibold truncate ${
                        isCurrent ? 'text-[var(--gp-accent)]' : 'text-[var(--gp-text)]'
                      }`}
                    >
                      {track.title}
                    </p>
                    <p dir="auto" className="text-xs text-[var(--gp-text-secondary)] truncate">
                      {track.artist} · {formatDuration(track.duration)}
                    </p>
                  </div>
                  <span className="font-mono-num text-xs text-[var(--gp-text-muted)] shrink-0 pr-1">
                    {isFa ? `${count} پخش` : `${count} ${count === 1 ? 'play' : 'plays'}`}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Recently Played Section */}
      <section className="glass-panel rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock size={16} className="text-[var(--gp-accent)]" />
            <h3 className="font-display text-base font-semibold text-[var(--gp-text)]">
              {isFa ? 'اخیراً پخش‌شده' : 'Recently Played'}
            </h3>
          </div>
          {recentTracks.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('recent')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--gp-text-secondary)] hover:text-[var(--gp-accent)] transition-colors whitespace-nowrap shrink-0"
            >
              {isFa ? 'مشاهده همه' : 'See All'}
              <ChevronRight size={14} />
            </button>
          )}
        </div>

        {recentTracks.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--gp-text-muted)]">
            {isFa
              ? 'آهنگ‌هایی که گوش می‌دهید اینجا نمایش داده می‌شوند.'
              : 'Songs you listen to will show up here.'}
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {recentTracks.map((track) => (
              <TrackRow
                key={track.id}
                language={language}
                track={track}
                isCurrent={track.id === currentTrackId}
                isPlaying={isPlaying}
                isFavorite={favorites.has(track.id)}
                onPlay={() => onPlayTrack(track, recentTracks)}
                onToggleFavorite={() => onToggleFavorite(track.id)}
                onMoreOptions={() => onOpenOptions(track)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
