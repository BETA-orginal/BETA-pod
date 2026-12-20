import { Heart, MoreHorizontal, Pause, Play } from 'lucide-react';
import { AppLanguage, Track } from '../types/music';
import { formatDuration } from '../utils/text';
import { AlbumArt } from './AlbumArt';

interface TrackRowProps {
  track: Track;
  isCurrent: boolean;
  isPlaying: boolean;
  isFavorite: boolean;
  isHighlighted?: boolean;
  onPlay: () => void;
  onToggleFavorite: () => void;
  onMoreOptions: () => void;
  showIndex?: number;
  language?: AppLanguage;
}

export function TrackRow({
  track,
  isCurrent,
  isPlaying,
  isFavorite,
  isHighlighted = false,
  onPlay,
  onToggleFavorite,
  onMoreOptions,
  showIndex,
  language = 'en',
}: TrackRowProps) {
  const isFa = language === 'fa';
  return (
    <div
      className={`group flex min-h-[64px] items-center gap-3 rounded-2xl px-2.5 sm:px-3 py-2 transition-all duration-150 ${
        isCurrent
          ? 'bg-[var(--gp-accent-soft)] ring-1 ring-inset ring-[var(--gp-accent)]/30'
          : isHighlighted
            ? 'bg-[var(--gp-surface-hover)] ring-1 ring-inset ring-[var(--gp-border-strong)]'
            : 'hover:bg-[var(--gp-surface-subtle)]'
      }`}
    >
      <button
        type="button"
        onClick={onPlay}
        className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gp-accent)] rounded-xl"
      >
        {typeof showIndex === 'number' && (
          <span className="w-5 text-center font-mono-num text-xs text-[var(--gp-text-muted)] shrink-0">
            {showIndex + 1}
          </span>
        )}

        <div className="relative shrink-0">
          <AlbumArt
            track={track}
            className="h-11 w-11 sm:h-12 sm:w-12"
            roundedClass="rounded-xl"
            iconSize={18}
          />
          {isCurrent && (
            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/45 backdrop-blur-[1px]">
              {isPlaying ? (
                <Pause size={16} className="text-white" fill="currentColor" />
              ) : (
                <Play size={16} className="text-white ml-0.5" fill="currentColor" />
              )}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p
            dir="auto"
            className={`text-sm font-semibold truncate ${
              isCurrent ? 'text-[var(--gp-accent)]' : 'text-[var(--gp-text)]'
            }`}
          >
            {track.title}
          </p>
          <p
            dir="auto"
            className="text-xs truncate text-[var(--gp-text-secondary)] mt-0.5"
          >
            <span>{track.artist}</span>
            <span aria-hidden="true" className="mx-1.5 opacity-55">
              ·
            </span>
            <span>{track.album}</span>
          </p>
        </div>
      </button>

      <div className="flex items-center gap-0.5 shrink-0">
        <span className="hidden sm:inline-block w-11 text-right font-mono-num text-xs text-[var(--gp-text-muted)] mr-1">
          {formatDuration(track.duration)}
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          aria-label={
            isFavorite
              ? isFa
                ? 'حذف از علاقه‌مندی‌ها'
                : 'Remove from favorites'
              : isFa
                ? 'افزودن به علاقه‌مندی‌ها'
                : 'Add to favorites'
          }
          className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-150 ${
            isFavorite
              ? 'text-[var(--gp-accent)]'
              : 'text-[var(--gp-text-muted)] hover:text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]'
          }`}
        >
          <Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onMoreOptions();
          }}
          aria-label={
            isFa
              ? `گزینه‌های بیشتر برای ${track.title}`
              : `More options for ${track.title}`
          }
          className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--gp-text-muted)] hover:text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors duration-150"
        >
          <MoreHorizontal size={18} />
        </button>
      </div>
    </div>
  );
}
