import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Edit3,
  ListMusic,
  Play,
  Plus,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { AppLanguage, Playlist, Track } from '../types/music';
import { formatDuration } from '../utils/text';
import { AlbumArt } from './AlbumArt';

interface PlaylistsViewProps {
  language: AppLanguage;
  playlists: Playlist[];
  tracks: Track[];
  currentTrackId: string | null;
  onCreatePlaylist: (name: string) => void;
  onRenamePlaylist: (id: string, name: string) => void;
  onDeletePlaylist: (id: string) => void;
  onAddTrackToPlaylist: (playlistId: string, trackId: string) => void;
  onRemoveTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  onReorderTrack: (playlistId: string, fromIdx: number, toIdx: number) => void;
  onPlayPlaylist: (tracks: Track[], shuffle?: boolean) => void;
  onPlayTrack: (track: Track, queueTracks: Track[]) => void;
}

export function PlaylistsView({
  language,
  playlists,
  tracks,
  currentTrackId,
  onCreatePlaylist,
  onRenamePlaylist,
  onDeletePlaylist,
  onAddTrackToPlaylist,
  onRemoveTrackFromPlaylist,
  onReorderTrack,
  onPlayPlaylist,
  onPlayTrack,
}: PlaylistsViewProps) {
  const isFa = language === 'fa';
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [addingSongs, setAddingSongs] = useState(false);

  const tracksById = new Map(tracks.map((t) => [t.id, t]));
  const selectedPlaylist = playlists.find((p) => p.id === selectedId) ?? null;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed);
    setNewName('');
    setCreating(false);
  };

  if (selectedPlaylist) {
    const playlistTracks = selectedPlaylist.trackIds
      .map((id) => tracksById.get(id))
      .filter((t): t is Track => Boolean(t));

    const availableToAdd = tracks.filter(
      (t) => !selectedPlaylist.trackIds.includes(t.id),
    );

    const totalSec = playlistTracks.reduce((acc, t) => acc + t.duration, 0);

    return (
      <div className="flex flex-col gap-5 animate-gp-in" dir={isFa ? 'rtl' : 'ltr'}>
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setEditingName(false);
              setAddingSongs(false);
            }}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl glass-panel px-3.5 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]"
          >
            <ArrowLeft size={16} className={isFa ? 'rotate-180' : ''} />
            {isFa ? 'پلی‌لیست‌ها' : 'Playlists'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRenameValue(selectedPlaylist.name);
                setEditingName(true);
              }}
              aria-label={isFa ? 'تغییر نام پلی‌لیست' : 'Rename playlist'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]"
            >
              <Edit3 size={15} />
            </button>
            <button
              type="button"
              onClick={() => {
                onDeletePlaylist(selectedPlaylist.id);
                setSelectedId(null);
              }}
              aria-label={isFa ? 'حذف پلی‌لیست' : 'Delete playlist'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] text-[var(--gp-text-secondary)] hover:text-rose-400"
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>

        {/* Playlist Hero Card */}
        <div className="glass-panel rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5">
          <AlbumArt
            track={playlistTracks[0]}
            className="h-28 w-28 sm:h-32 sm:w-32 shadow-xl"
            roundedClass="rounded-2xl"
            iconSize={36}
          />
          <div className="min-w-0 flex-1 space-y-3">
            {editingName ? (
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = renameValue.trim();
                  if (trimmed) onRenamePlaylist(selectedPlaylist.id, trimmed);
                  setEditingName(false);
                }}
              >
                <input
                  type="text"
                  dir="auto"
                  autoFocus
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-[var(--gp-accent)] bg-[var(--gp-bg-secondary)] px-3 py-2 text-base font-semibold text-[var(--gp-text)] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label={isFa ? 'ذخیره نام' : 'Save name'}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--gp-accent)] text-[#081018]"
                >
                  <Check size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingName(false)}
                  aria-label={isFa ? 'انصراف' : 'Cancel rename'}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--gp-border)] text-[var(--gp-text-muted)]"
                >
                  <X size={16} />
                </button>
              </form>
            ) : (
              <div>
                <h2 dir="auto" className="font-display text-2xl sm:text-3xl font-semibold text-[var(--gp-text)] truncate">
                  {selectedPlaylist.name}
                </h2>
                <p className="text-xs text-[var(--gp-text-secondary)] font-mono-num mt-1">
                  {isFa
                    ? `${playlistTracks.length} آهنگ · ${formatDuration(totalSec)}`
                    : `${playlistTracks.length} ${playlistTracks.length === 1 ? 'track' : 'tracks'} · ${formatDuration(totalSec)}`}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={playlistTracks.length === 0}
                onClick={() => onPlayPlaylist(playlistTracks, false)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[var(--gp-accent)] px-4 text-xs font-semibold text-[#081018] disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Play size={14} fill="currentColor" />
                {isFa ? 'پخش همه' : 'Play All'}
              </button>
              <button
                type="button"
                disabled={playlistTracks.length === 0}
                onClick={() => onPlayPlaylist(playlistTracks, true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-4 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Shuffle size={14} />
                {isFa ? 'تصادفی' : 'Shuffle'}
              </button>
              <button
                type="button"
                onClick={() => setAddingSongs((prev) => !prev)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--gp-border-strong)] bg-[var(--gp-surface)] px-3.5 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] whitespace-nowrap shrink-0"
              >
                <Plus size={14} />
                {addingSongs
                  ? isFa
                    ? 'تمام'
                    : 'Done'
                  : isFa
                    ? 'افزودن آهنگ'
                    : 'Add Songs'}
              </button>
            </div>
          </div>
        </div>

        {/* Add Songs Picker */}
        {addingSongs && (
          <div className="glass-panel rounded-3xl p-4 space-y-2">
            <p className="text-xs font-semibold text-[var(--gp-text-secondary)] px-1">
              {isFa ? 'افزودن آهنگ از کتابخانه شما' : 'Add tracks from your library'}
            </p>
            {availableToAdd.length === 0 ? (
              <p className="text-xs text-[var(--gp-text-muted)] px-1 py-3">
                {isFa
                  ? 'همه آهنگ‌های کتابخانه در این پلی‌لیست قرار دارند.'
                  : 'All library tracks are already in this playlist.'}
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto glass-scroll flex flex-col gap-1">
                {availableToAdd.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onAddTrackToPlaylist(selectedPlaylist.id, t.id)}
                    className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 ${isFa ? 'text-right' : 'text-left'} hover:bg-[var(--gp-surface-hover)] transition-colors`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <AlbumArt track={t} className="h-9 w-9" roundedClass="rounded-lg" />
                      <div className="min-w-0">
                        <p dir="auto" className="text-sm font-medium truncate text-[var(--gp-text)]">
                          {t.title}
                        </p>
                        <p dir="auto" className="text-xs text-[var(--gp-text-muted)] truncate">
                          {t.artist}
                        </p>
                      </div>
                    </div>
                    <Plus size={16} className="text-[var(--gp-accent)] shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Playlist Songs with Reorder & Remove Controls */}
        <div className="glass-panel rounded-3xl p-3 sm:p-4">
          {playlistTracks.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="font-display text-base font-semibold text-[var(--gp-text)]">
                {isFa ? 'این پلی‌لیست خالی است' : 'This playlist is empty'}
              </p>
              <p className="text-xs text-[var(--gp-text-secondary)]">
                {isFa
                  ? 'برای شروع، دکمه «افزودن آهنگ» را بزنید.'
                  : 'Tap "Add Songs" above to start curating your mix.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {playlistTracks.map((t, idx) => {
                const isCurrent = t.id === currentTrackId;
                return (
                  <div
                    key={t.id}
                    className={`flex items-center gap-2 sm:gap-3 rounded-2xl p-2 transition-colors ${
                      isCurrent
                        ? 'bg-[var(--gp-accent-soft)] ring-1 ring-inset ring-[var(--gp-accent)]/30'
                        : 'hover:bg-[var(--gp-surface-subtle)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onPlayTrack(t, playlistTracks)}
                      className={`flex min-w-0 flex-1 items-center gap-3 ${isFa ? 'text-right' : 'text-left'}`}
                    >
                      <span className="w-5 text-center font-mono-num text-xs text-[var(--gp-text-muted)] shrink-0">
                        {idx + 1}
                      </span>
                      <AlbumArt track={t} className="h-11 w-11" roundedClass="rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <p
                          dir="auto"
                          className={`text-sm font-semibold truncate ${
                            isCurrent ? 'text-[var(--gp-accent)]' : 'text-[var(--gp-text)]'
                          }`}
                        >
                          {t.title}
                        </p>
                        <p dir="auto" className="text-xs text-[var(--gp-text-secondary)] truncate">
                          {t.artist}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onReorderTrack(selectedPlaylist.id, idx, idx - 1)}
                        aria-label={isFa ? 'انتقال به بالا' : 'Move track up'}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--gp-text-muted)] hover:text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] disabled:opacity-25"
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === playlistTracks.length - 1}
                        onClick={() => onReorderTrack(selectedPlaylist.id, idx, idx + 1)}
                        aria-label={isFa ? 'انتقال به پایین' : 'Move track down'}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--gp-text-muted)] hover:text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] disabled:opacity-25"
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveTrackFromPlaylist(selectedPlaylist.id, t.id)}
                        aria-label={isFa ? `حذف ${t.title}` : `Remove ${t.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--gp-text-muted)] hover:text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 animate-gp-in" dir={isFa ? 'rtl' : 'ltr'}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--gp-text)]">
            {isFa ? 'پلی‌لیست‌ها' : 'Playlists'}
          </h2>
          <p className="text-xs text-[var(--gp-text-muted)] font-mono-num mt-0.5">
            {isFa
              ? `${playlists.length} مجموعه`
              : `${playlists.length} ${playlists.length === 1 ? 'collection' : 'collections'}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreating((prev) => !prev)}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--gp-accent)] px-4 text-xs font-semibold text-[#081018] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
        >
          <Plus size={15} />
          {isFa ? 'پلی‌لیست جدید' : 'New Playlist'}
        </button>
      </div>

      {creating && (
        <form onSubmit={handleCreateSubmit} className="glass-panel rounded-2xl p-4 flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            dir="auto"
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={isFa ? 'نام پلی‌لیست...' : 'Playlist name...'}
            className="min-w-[200px] flex-1 rounded-xl border border-[var(--gp-border-strong)] bg-[var(--gp-bg-secondary)] px-3.5 py-2.5 text-sm text-[var(--gp-text)] placeholder:text-[var(--gp-text-muted)] focus:border-[var(--gp-accent)] focus:outline-none"
          />
          <button
            type="submit"
            className="min-h-[42px] rounded-xl bg-[var(--gp-accent)] px-4 text-xs font-semibold text-[#081018]"
          >
            {isFa ? 'ساختن' : 'Create'}
          </button>
          <button
            type="button"
            onClick={() => setCreating(false)}
            className="min-h-[42px] rounded-xl border border-[var(--gp-border)] px-3.5 text-xs font-semibold text-[var(--gp-text-secondary)]"
          >
            {isFa ? 'انصراف' : 'Cancel'}
          </button>
        </form>
      )}

      {playlists.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center flex flex-col items-center gap-3">
          <ListMusic size={28} className="text-[var(--gp-text-muted)]" />
          <p className="font-display text-lg font-semibold text-[var(--gp-text)]">
            {isFa ? 'هنوز پلی‌لیستی ندارید' : 'No playlists yet'}
          </p>
          <p className="text-xs text-[var(--gp-text-secondary)]">
            {isFa
              ? 'اولین پلی‌لیست خود را برای دسته‌بندی آهنگ‌های محبوبتان بسازید.'
              : 'Create your first playlist to organize your favorite tracks.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {playlists.map((pl) => {
            const pTracks = pl.trackIds
              .map((id) => tracksById.get(id))
              .filter((t): t is Track => Boolean(t));
            const lead = pTracks[0];
            return (
              <div
                key={pl.id}
                className="glass-panel rounded-3xl p-3.5 flex flex-col gap-3 transition-transform duration-150 hover:scale-[1.01]"
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(pl.id)}
                  className={`${isFa ? 'text-right' : 'text-left'} group flex flex-col gap-3`}
                >
                  <div className="relative overflow-hidden rounded-2xl aspect-[4/3]">
                    <AlbumArt
                      track={lead}
                      className="h-full w-full"
                      roundedClass="rounded-2xl"
                      iconSize={34}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent"
                    />
                    <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                      <span className="font-mono-num text-[11px] font-medium text-white/90">
                        {isFa
                          ? `${pTracks.length} آهنگ`
                          : `${pTracks.length} ${pTracks.length === 1 ? 'track' : 'tracks'}`}
                      </span>
                    </div>
                  </div>
                  <div className="px-0.5 min-w-0">
                    <p dir="auto" className="font-display text-base font-semibold truncate text-[var(--gp-text)]">
                      {pl.name}
                    </p>
                    {pl.description && (
                      <p className="text-xs text-[var(--gp-text-secondary)] truncate mt-0.5">
                        {pl.description}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-2 pt-1 border-t border-[var(--gp-border)]">
                  <button
                    type="button"
                    disabled={pTracks.length === 0}
                    onClick={() => onPlayPlaylist(pTracks, false)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--gp-surface-subtle)] hover:bg-[var(--gp-surface-hover)] text-xs font-semibold text-[var(--gp-text)] disabled:opacity-40 transition-colors"
                  >
                    <Play size={13} fill="currentColor" />
                    {isFa ? 'پخش' : 'Play'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedId(pl.id)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center rounded-xl bg-[var(--gp-surface-subtle)] hover:bg-[var(--gp-surface-hover)] text-xs font-semibold text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)] transition-colors"
                  >
                    {isFa ? 'مدیریت' : 'Manage'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
