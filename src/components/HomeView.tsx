import {
  ChevronRight,
  Clock,
  Disc3,
  Heart,
  ListMusic,
  Music2,
  Pause,
  Play,
  Settings,
  Upload,
  Users,
} from 'lucide-react';
import { AppLanguage, AppRoute, Track } from '../types/music';
import { AlbumArt } from './AlbumArt';

interface HomeViewProps {
  language: AppLanguage;
  selectedIndex: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  counts: {
    songs: number;
    artists: number;
    albums: number;
    playlists: number;
    recent: number;
    favorites: number;
  };
  onNavigate: (route: AppRoute) => void;
  onImportClick: () => void;
  onHoverIndex: (index: number) => void;
  onPlayPause: () => void;
}

const MENU_META: Array<{
  id: AppRoute;
  label: string;
  faLabel: string;
  subtitle: string;
  faSubtitle: string;
  icon: typeof Music2;
}> = [
  { id: 'now-playing', label: 'Now Playing', faLabel: 'در حال پخش', subtitle: 'Active playback & visualizer', faSubtitle: 'پخش فعال و ویژوالایزر', icon: Play },
  { id: 'music', label: 'Music', faLabel: 'موزیک‌ها', subtitle: 'All songs, search & edge index', faSubtitle: 'همه آهنگ‌ها، جستجو و نوار الفبا', icon: Music2 },
  { id: 'artists', label: 'Artists', faLabel: 'خوانندگان', subtitle: 'Browse catalog by artist', faSubtitle: 'مرور بر اساس خواننده', icon: Users },
  { id: 'albums', label: 'Albums', faLabel: 'آلبوم‌ها', subtitle: 'Full album sleeves & tracks', faSubtitle: 'مشاهده کاور و آهنگ‌های آلبوم', icon: Disc3 },
  { id: 'playlists', label: 'Playlists', faLabel: 'پلی‌لیست‌ها', subtitle: 'Curated & custom collections', faSubtitle: 'مجموعه‌های شخصی و منتخب', icon: ListMusic },
  { id: 'recent', label: 'Recently Played', faLabel: 'اخیراً پخش‌شده', subtitle: 'Your latest listening trail', faSubtitle: 'آخرین آهنگ‌هایی که گوش دادید', icon: Clock },
  { id: 'favorites', label: 'Favorites', faLabel: 'موردعلاقه‌ها', subtitle: 'Saved tracks you return to', faSubtitle: 'آهنگ‌های محبوب ذخیره‌شده', icon: Heart },
  { id: 'settings', label: 'Settings', faLabel: 'تنظیمات', subtitle: 'Theme, language, glass & library', faSubtitle: 'زبان، تم، فونت، شیشه و کتابخانه', icon: Settings },
];

export function HomeView({
  language,
  selectedIndex,
  currentTrack,
  isPlaying,
  counts,
  onNavigate,
  onImportClick,
  onHoverIndex,
  onPlayPause,
}: HomeViewProps) {
  const isFa = language === 'fa';
  const getCountText = (id: AppRoute): string | null => {
    if (id === 'music') return `${counts.songs}`;
    if (id === 'artists') return `${counts.artists}`;
    if (id === 'albums') return `${counts.albums}`;
    if (id === 'playlists') return `${counts.playlists}`;
    if (id === 'recent') return `${counts.recent}`;
    if (id === 'favorites') return `${counts.favorites}`;
    return null;
  };

  return (
    <div className="flex flex-col gap-6 animate-gp-in">
      {/* Editorial Hero Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--gp-text)] [text-wrap:balance]">
            {isFa ? 'بتا پاد' : 'BETA POD'}
          </h1>
          <p className="mt-1 text-sm text-[var(--gp-text-secondary)]">
            {isFa ? 'روح کلاسیک، صدای آینده.' : 'Classic Soul. Future Sound.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onImportClick}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--gp-border-strong)] bg-[var(--gp-surface)] px-4 py-2 text-xs font-semibold text-[var(--gp-text)] backdrop-blur-md transition-all duration-150 hover:bg-[var(--gp-surface-hover)] hover:border-[var(--gp-accent)] whitespace-nowrap shrink-0"
        >
          <Upload size={14} className="text-[var(--gp-accent)]" />
          {isFa ? 'افزودن موزیک از دستگاه' : 'Import Local Audio'}
        </button>
      </div>

      {/* Quick Current Track Resume Bar */}
      {currentTrack && (
        <div className="glass-panel rounded-2xl p-3.5 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('now-playing')}
            className="flex min-w-0 flex-1 items-center gap-3.5 text-left group"
          >
            <AlbumArt
              track={currentTrack}
              className="h-14 w-14 shadow-md transition-transform duration-200 group-hover:scale-[1.03]"
              roundedClass="rounded-xl"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-[var(--gp-accent)] font-medium">
                {isPlaying
                  ? isFa ? 'در حال پخش' : 'Currently Playing'
                  : isFa ? 'آماده پخش' : 'Ready to Resume'}
              </p>
              <p dir="auto" className="font-display text-base font-semibold truncate text-[var(--gp-text)]">
                {currentTrack.title}
              </p>
              <p dir="auto" className="text-xs text-[var(--gp-text-secondary)] truncate">
                {currentTrack.artist} · {currentTrack.album}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onPlayPause}
            aria-label={
              isPlaying
                ? isFa ? 'توقف پخش' : 'Pause playback'
                : isFa ? 'ادامه پخش' : 'Resume playback'
            }
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--gp-accent)] text-[#081018] font-semibold shadow-lg transition-transform duration-150 hover:scale-105 active:scale-95"
          >
            {isPlaying ? (
              <Pause size={17} fill="currentColor" />
            ) : (
              <Play size={17} fill="currentColor" className="ml-0.5" />
            )}
          </button>
        </div>
      )}

      {/* Main iPod-Inspired Glass Menu Grid */}
      <div className="glass-panel rounded-3xl p-2 sm:p-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {MENU_META.map((item, idx) => {
            const Icon = item.icon;
            const isSelected = idx === selectedIndex;
            const countText = getCountText(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => onHoverIndex(idx)}
                onClick={() => onNavigate(item.id)}
                className={`group flex min-h-[64px] items-center gap-3.5 rounded-2xl px-4 py-3 text-left transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gp-accent)] ${
                  isSelected
                    ? 'bg-[var(--gp-accent-soft)] ring-1 ring-inset ring-[var(--gp-accent)]/35'
                    : 'hover:bg-[var(--gp-surface-hover)]'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 ${
                    isSelected
                      ? 'bg-[var(--gp-accent)] text-[#081018]'
                      : 'bg-[var(--gp-surface-subtle)] text-[var(--gp-text-secondary)] group-hover:text-[var(--gp-text)]'
                  }`}
                >
                  <Icon size={18} strokeWidth={1.9} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-[15px] font-semibold truncate text-[var(--gp-text)]">
                      {isFa ? item.faLabel : item.label}
                    </span>
                  </div>
                  <p className="text-xs truncate text-[var(--gp-text-secondary)] mt-0.5">
                    {isFa ? item.faSubtitle : item.subtitle}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {countText !== null && (
                    <span className="font-mono-num text-xs text-[var(--gp-text-muted)]">
                      {countText}
                    </span>
                  )}
                  <ChevronRight
                    size={16}
                    className={`transition-transform duration-150 ${
                      isSelected
                        ? 'text-[var(--gp-accent)] translate-x-0.5'
                        : 'text-[var(--gp-text-muted)] group-hover:translate-x-0.5'
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <p dir={isFa ? 'rtl' : 'ltr'} className="text-center text-xs text-[var(--gp-text-muted)] pt-1">
        {isFa ? (
          <>ساخته شده توسط <span className="font-display font-semibold text-[var(--gp-text-secondary)]">BETA</span></>
        ) : (
          <>Made by <span className="font-display font-semibold text-[var(--gp-text-secondary)]">BETA</span></>
        )}
      </p>
    </div>
  );
}
