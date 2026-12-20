import { useEffect, useState } from 'react';
import {
  FileText,
  HardDrive,
  Heart,
  ListEnd,
  ListPlus,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { AppLanguage, Playlist, Track } from '../types/music';
import { formatFileSize } from '../utils/text';
import { AlbumArt } from './AlbumArt';

interface TrackOptionsSheetProps {
  language: AppLanguage;
  track: Track | null;
  playlists: Playlist[];
  isFavorite: boolean;
  onClose: () => void;
  onPlayNow: (track: Track) => void;
  onPlayNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onToggleFavorite: (trackId: string) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
  onEditTrack: (track: Track, tab?: 'details' | 'lyrics') => void;
  onDeleteLocalTrack: (trackId: string, opts?: { deleteFromDevice?: boolean }) => void;
}

export function TrackOptionsSheet({
  language,
  track,
  playlists,
  isFavorite,
  onClose,
  onPlayNow,
  onPlayNext,
  onAddToQueue,
  onToggleFavorite,
  onAddToPlaylist,
  onEditTrack,
  onDeleteLocalTrack,
}: TrackOptionsSheetProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const isFa = language === 'fa';

  useEffect(() => {
    setConfirmingDelete(false);
  }, [track?.id]);

  if (!track) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isFa ? `گزینه‌های ${track.title}` : `Options for ${track.title}`}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4 animate-gp-in"
      onClick={onClose}
    >
      <div
        className="glass-device w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-safe max-h-[85vh] overflow-y-auto glass-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--gp-border-strong)] sm:hidden" />

        <div className="flex items-center gap-3.5 pb-4 border-b border-[var(--gp-border)]">
          <AlbumArt track={track} className="h-14 w-14 shadow-md" roundedClass="rounded-xl" />
          <div className="min-w-0 flex-1">
            <p dir="auto" className="font-display text-base font-semibold truncate text-[var(--gp-text)]">
              {track.title}
            </p>
            <p dir="auto" className="text-xs text-[var(--gp-text-secondary)] truncate mt-0.5">
              {track.artist} · {track.album}
            </p>
            {track.sourceType === 'local' && (
              <p className="text-[11px] text-[var(--gp-text-muted)] font-mono-num mt-0.5">
                {track.fileFormat?.toUpperCase() || 'AUDIO'}
                {track.fileSize ? ` · ${formatFileSize(track.fileSize)}` : ''}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isFa ? 'بستن گزینه‌ها' : 'Close options'}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--gp-text-muted)] hover:text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="py-3 flex flex-col gap-1" dir={isFa ? 'rtl' : 'ltr'}>
          <button
            type="button"
            onClick={() => {
              onPlayNow(track);
              onClose();
            }}
            className="flex min-h-[46px] items-center gap-3 rounded-xl px-3 text-sm font-medium text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors"
          >
            <Play size={16} className="text-[var(--gp-accent)]" />
            {isFa ? 'پخش همین الان' : 'Play Now'}
          </button>

          <button
            type="button"
            onClick={() => {
              onPlayNext(track);
              onClose();
            }}
            className="flex min-h-[46px] items-center gap-3 rounded-xl px-3 text-sm font-medium text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors"
          >
            <ListEnd size={16} className="text-[var(--gp-text-secondary)]" />
            {isFa ? 'پخش بعدی' : 'Play Next'}
          </button>

          <button
            type="button"
            onClick={() => {
              onAddToQueue(track);
              onClose();
            }}
            className="flex min-h-[46px] items-center gap-3 rounded-xl px-3 text-sm font-medium text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors"
          >
            <ListPlus size={16} className="text-[var(--gp-text-secondary)]" />
            {isFa ? 'افزودن به صف پخش' : 'Add to Queue'}
          </button>

          <button
            type="button"
            onClick={() => {
              onToggleFavorite(track.id);
              onClose();
            }}
            className="flex min-h-[46px] items-center gap-3 rounded-xl px-3 text-sm font-medium text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors"
          >
            <Heart
              size={16}
              className={isFavorite ? 'text-[var(--gp-accent)]' : 'text-[var(--gp-text-secondary)]'}
              fill={isFavorite ? 'currentColor' : 'none'}
            />
            {isFavorite
              ? isFa
                ? 'حذف از علاقه‌مندی‌ها'
                : 'Remove from Favorites'
              : isFa
                ? 'افزودن به علاقه‌مندی‌ها'
                : 'Add to Favorites'}
          </button>

          <button
            type="button"
            onClick={() => {
              onEditTrack(track, 'details');
              onClose();
            }}
            className="flex min-h-[46px] items-center gap-3 rounded-xl px-3 text-sm font-medium text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors"
          >
            <Pencil size={16} className="text-[var(--gp-text-secondary)]" />
            {isFa ? 'ویرایش کاور، ویدیو و اطلاعات' : 'Edit Cover, Video & Info'}
          </button>

          <button
            type="button"
            onClick={() => {
              onEditTrack(track, 'lyrics');
              onClose();
            }}
            className="flex min-h-[46px] items-center gap-3 rounded-xl px-3 text-sm font-medium text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] transition-colors"
          >
            <FileText size={16} className="text-[var(--gp-text-secondary)]" />
            {isFa ? 'متن آهنگ' : 'Lyrics'}
          </button>
        </div>

        {/* Add to Playlist Section */}
        <div className="pt-3 border-t border-[var(--gp-border)]" dir={isFa ? 'rtl' : 'ltr'}>
          <p className="px-3 pb-2 text-xs font-semibold text-[var(--gp-text-secondary)]">
            {isFa ? 'افزودن به پلی‌لیست' : 'Add to Playlist'}
          </p>
          <div className="flex flex-col gap-1">
            {playlists.map((pl) => {
              const alreadyIn = pl.trackIds.includes(track.id);
              return (
                <button
                  key={pl.id}
                  type="button"
                  disabled={alreadyIn}
                  onClick={() => {
                    onAddToPlaylist(pl.id, track.id);
                    onClose();
                  }}
                  className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-3 text-sm text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] disabled:opacity-50 transition-colors"
                >
                  <span dir="auto" className="truncate font-medium">
                    {pl.name}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-[var(--gp-text-muted)] shrink-0">
                    {alreadyIn ? (
                      isFa ? (
                        'اضافه شده'
                      ) : (
                        'Added'
                      )
                    ) : (
                      <>
                        <Plus size={14} /> {isFa ? 'افزودن' : 'Add'}
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-3 mt-3 border-t border-[var(--gp-border)]">
          {!confirmingDelete ? (
            <button
              type="button"
              dir={isFa ? 'rtl' : 'ltr'}
              onClick={() => setConfirmingDelete(true)}
              className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-semibold text-rose-400 hover:bg-rose-500/10 transition-colors"
            >
              <span className="inline-flex items-center gap-2.5">
                <Trash2 size={16} />
                {isFa ? 'حذف آهنگ' : 'Delete Track'}
              </span>
            </button>
          ) : (
            <div
              dir={isFa ? 'rtl' : 'ltr'}
              className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3.5 space-y-2.5 animate-gp-in"
            >
              <div className="space-y-1">
                <p className="text-sm font-semibold text-rose-200">
                  {isFa ? 'این آهنگ حذف شود؟' : 'Delete this track?'}
                </p>
                <p className="text-[11px] leading-relaxed text-[var(--gp-text-secondary)]">
                  {track.sourceType === 'local'
                    ? isFa
                      ? 'می‌توانید فقط از پلیر پاک کنید یا با دادن اجازه دسترسی، فایل اصلی را نیز از دستگاه حذف کنید.'
                      : 'Remove it only from the player, or grant permission to delete the original file from your device too.'
                    : isFa
                      ? 'این آهنگ پیش‌فرض برای همیشه از لیست پخش و کتابخانه پلیر حذف می‌شود.'
                      : 'This built-in track will be permanently removed from your queue and library.'}
                </p>
              </div>

              <div className="flex flex-col gap-2">
                {track.sourceType === 'local' && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteLocalTrack(track.id, { deleteFromDevice: true });
                      onClose();
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-rose-500 px-3 text-xs font-semibold text-white hover:bg-rose-600 transition-colors"
                  >
                    <HardDrive size={15} />
                    {isFa ? 'حذف از دستگاه (با دریافت دسترسی)' : 'Delete from Device (Request Access)'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onDeleteLocalTrack(track.id, { deleteFromDevice: false });
                    onClose();
                  }}
                  className={`flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold transition-colors ${
                    track.sourceType === 'local'
                      ? 'border border-rose-400/35 bg-[var(--gp-surface)] text-rose-200 hover:bg-rose-500/15'
                      : 'bg-rose-500 text-white hover:bg-rose-600'
                  }`}
                >
                  <Trash2 size={14} />
                  {track.sourceType === 'local'
                    ? isFa
                      ? 'حذف فقط از پلیر'
                      : 'Remove from Player Only'
                    : isFa
                      ? 'حذف آهنگ از پلیر'
                      : 'Remove Track from Player'}
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="min-h-[36px] w-full rounded-xl text-xs font-medium text-[var(--gp-text-muted)] hover:text-[var(--gp-text)] transition-colors"
                >
                  {isFa ? 'انصراف' : 'Cancel'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
