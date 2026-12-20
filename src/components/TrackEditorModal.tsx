import { useEffect, useRef, useState } from 'react';
import {
  Crop,
  FileText,
  Film,
  ImagePlus,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import { AppLanguage, CoverSticker, Track, TrackOverride } from '../types/music';
import { AlbumArt } from './AlbumArt';
import {
  computeSquareCropRect,
  CoverCropper,
  CoverCropState,
  DEFAULT_COVER_CROP,
  isCropModified,
  renderCroppedImageBlob,
} from './CoverCropper';
import { CoverStickerBadge } from './PinkBow';

interface TrackEditorModalProps {
  track: Track | null;
  language: AppLanguage;
  initialTab?: 'details' | 'lyrics';
  hasOverride: boolean;
  showPinkBow: boolean;
  coverSticker?: CoverSticker;
  onClose: () => void;
  onSave: (
    trackId: string,
    override: TrackOverride,
    videoBlob?: Blob | null, // undefined = keep, null = remove, Blob = replace
    coverImageBlob?: Blob | null, // undefined = keep, null = remove, Blob = replace
  ) => Promise<void> | void;
  onReset: (trackId: string) => Promise<void> | void;
}

function formatTrimTime(sec: number): string {
  const safe = Number.isFinite(sec) && sec >= 0 ? sec : 0;
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${mins}:${String(whole).padStart(2, '0')}.${tenths}`;
}

function pickSupportedVideoMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp8',
    'video/webm',
    'video/webm;codecs=vp9',
    'video/mp4',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore
    }
  }
  return '';
}

/**
 * Client-side muted video trimmer + 1:1 square cropper using offscreen
 * <video> + <canvas> + MediaRecorder.
 */
async function trimAndCropVideoCover(
  sourceUrl: string,
  startSec: number,
  endSec: number,
  crop: CoverCropState,
  onProgress: (pct: number) => void,
): Promise<Blob> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder unsupported');
  }
  const clipLen = Math.max(0.5, endSec - startSec);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = sourceUrl;

  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Video load timed out')), 5000);
    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      resolve();
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Video failed to load'));
    };
  });

  const vw = Math.max(1, video.videoWidth || 480);
  const vh = Math.max(1, video.videoHeight || 480);
  const cropRect = computeSquareCropRect(vw, vh, crop);
  const outputSize = Math.min(540, Math.max(2, Math.round(Math.min(cropRect.sw, cropRect.sh) / 2) * 2));

  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const drawCropped = () => {
    ctx.drawImage(
      video,
      cropRect.sx,
      cropRect.sy,
      cropRect.sw,
      cropRect.sh,
      0,
      0,
      outputSize,
      outputSize,
    );
  };

  video.currentTime = Math.max(0, startSec);
  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, 1800);
    const onSeeked = () => {
      window.clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked);
  });

  try {
    await video.play();
  } catch {
    video.src = '';
    video.load();
    throw new Error('Could not play video for trimming');
  }

  drawCropped();
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  drawCropped();

  const stream = canvas.captureStream(30);
  const mimeType = pickSupportedVideoMime();
  let recorder: MediaRecorder;
  try {
    recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_800_000 })
      : new MediaRecorder(stream);
  } catch {
    recorder = new MediaRecorder(stream);
  }

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  let rafId = 0;
  let stopped = false;
  let framesDrawn = 0;
  const startedAt = performance.now();

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const firstChunkType = chunks[0] instanceof Blob ? chunks[0].type : '';
      const blob = new Blob(chunks, { type: mimeType || firstChunkType || 'video/webm' });
      if (blob.size === 0) reject(new Error('Trimmed video was empty'));
      else resolve(blob);
    };
    recorder.onerror = () => {
      stream.getTracks().forEach((t) => t.stop());
      reject(new Error('Video trim recorder error'));
    };
  });
  donePromise.catch(() => {});

  const stopRecording = () => {
    if (stopped) return;
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    try {
      drawCropped();
    } catch {
      // Ignore
    }
    try {
      video.pause();
    } catch {
      // Ignore
    }
    try {
      if (recorder.state === 'recording') {
        if (typeof recorder.requestData === 'function') {
          recorder.requestData();
        }
        recorder.stop();
      } else {
        stream.getTracks().forEach((t) => t.stop());
      }
    } catch {
      stream.getTracks().forEach((t) => t.stop());
    }
  };

  const safetyTimer = window.setTimeout(stopRecording, Math.round((clipLen + 3.5) * 1000));

  const renderFrame = () => {
    if (stopped) return;
    try {
      drawCropped();
      framesDrawn += 1;
    } catch {
      // Ignore transient frame draw errors
    }
    const cur = video.currentTime;
    const elapsedMs = performance.now() - startedAt;
    const pct = Math.max(0, Math.min(99, Math.round(((cur - startSec) / clipLen) * 100)));
    onProgress(pct);

    const reachedEnd = cur >= endSec || video.ended;
    const recordedEnough = framesDrawn >= 6 && elapsedMs >= 250;
    if (reachedEnd && recordedEnough) {
      window.clearTimeout(safetyTimer);
      onProgress(100);
      stopRecording();
      return;
    }
    rafId = requestAnimationFrame(renderFrame);
  };

  recorder.start(250);
  rafId = requestAnimationFrame(renderFrame);

  try {
    return await donePromise;
  } finally {
    window.clearTimeout(safetyTimer);
    video.src = '';
    video.load();
  }
}

export function TrackEditorModal({
  track,
  language,
  initialTab = 'details',
  hasOverride,
  showPinkBow,
  coverSticker = 'none',
  onClose,
  onSave,
  onReset,
}: TrackEditorModalProps) {
  const isFa = language === 'fa';
  const [tab, setTab] = useState<'details' | 'lyrics'>(initialTab);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [genre, setGenre] = useState('');
  const [year, setYear] = useState('');
  const [lyrics, setLyrics] = useState('');

  // Cover image state: undefined = untouched, null = remove custom/original image, Blob = new image
  const [pendingCoverBlob, setPendingCoverBlob] = useState<Blob | null | undefined>(undefined);
  const [previewCoverUrl, setPreviewCoverUrl] = useState<string | undefined>(undefined);
  const [coverCrop, setCoverCrop] = useState<CoverCropState>(DEFAULT_COVER_CROP);
  const [showPhotoCropper, setShowPhotoCropper] = useState(false);

  // Video cover state: undefined = untouched, null = remove video, Blob = new video
  const [pendingVideo, setPendingVideo] = useState<Blob | null | undefined>(undefined);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | undefined>(undefined);
  const [videoCrop, setVideoCrop] = useState<CoverCropState>(DEFAULT_COVER_CROP);

  // Video trimming state
  const [videoDuration, setVideoDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [trimCurrent, setTrimCurrent] = useState(0);
  const [trimPlaying, setTrimPlaying] = useState(true);
  const [trimProgress, setTrimProgress] = useState<number | null>(null);

  const [processingMedia, setProcessingMedia] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const trimVideoRef = useRef<HTMLVideoElement | null>(null);
  const localCoverUrlRef = useRef<string | null>(null);
  const localVideoUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!track) return;
    if (localCoverUrlRef.current) {
      URL.revokeObjectURL(localCoverUrlRef.current);
      localCoverUrlRef.current = null;
    }
    if (localVideoUrlRef.current) {
      URL.revokeObjectURL(localVideoUrlRef.current);
      localVideoUrlRef.current = null;
    }
    setTab(initialTab);
    setTitle(track.title);
    setArtist(track.artist);
    setAlbum(track.album);
    setGenre(track.genre);
    setYear(track.year ? String(track.year) : '');
    setLyrics(track.lyrics ?? '');
    setPendingCoverBlob(undefined);
    setPreviewCoverUrl(track.artwork);
    setCoverCrop(DEFAULT_COVER_CROP);
    setShowPhotoCropper(false);
    setPendingVideo(undefined);
    setPreviewVideoUrl(track.videoUrl);
    setVideoCrop(DEFAULT_COVER_CROP);
    setVideoDuration(0);
    setTrimStart(0);
    setTrimEnd(0);
    setTrimCurrent(0);
    setTrimPlaying(true);
    setTrimProgress(null);
    setMediaError(null);
    setProcessingMedia(false);
  }, [track, initialTab]);

  useEffect(() => {
    return () => {
      if (localCoverUrlRef.current) {
        URL.revokeObjectURL(localCoverUrlRef.current);
        localCoverUrlRef.current = null;
      }
      if (localVideoUrlRef.current) {
        URL.revokeObjectURL(localVideoUrlRef.current);
        localVideoUrlRef.current = null;
      }
    };
  }, []);

  if (!track) return null;

  const isTrimModified =
    Boolean(previewVideoUrl) &&
    videoDuration > 0.6 &&
    (trimStart > 0.15 || trimEnd < videoDuration - 0.15);
  const isVideoModified = isTrimModified || (Boolean(previewVideoUrl) && isCropModified(videoCrop));
  const isPhotoCropModified = Boolean(previewCoverUrl) && isCropModified(coverCrop);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(file.name)) {
      setMediaError(
        isFa
          ? 'لطفاً یک فایل تصویر معتبر (JPG، PNG، WebP، GIF) انتخاب کنید.'
          : 'Please select a valid image file (JPG, PNG, WebP, GIF).',
      );
      return;
    }

    setMediaError(null);
    setProcessingMedia(true);
    try {
      if (localCoverUrlRef.current) {
        URL.revokeObjectURL(localCoverUrlRef.current);
      }
      const url = URL.createObjectURL(file);
      localCoverUrlRef.current = url;
      setPendingCoverBlob(file);
      setPreviewCoverUrl(url);
      setCoverCrop(DEFAULT_COVER_CROP);
      setShowPhotoCropper(true); // Immediately show interactive cropper when user picks a cover photo

      // Clear any active video cover so the newly selected photo cover replaces it cleanly
      if (previewVideoUrl || track.hasVideoCover) {
        if (localVideoUrlRef.current) {
          URL.revokeObjectURL(localVideoUrlRef.current);
          localVideoUrlRef.current = null;
        }
        setPendingVideo(null);
        setPreviewVideoUrl(undefined);
        setVideoCrop(DEFAULT_COVER_CROP);
        setVideoDuration(0);
        setTrimStart(0);
        setTrimEnd(0);
      }
    } catch {
      setMediaError(
        isFa ? 'خطا در خواندن تصویر. فایل دیگری امتحان کنید.' : 'Could not read that image. Try a JPG or PNG file.',
      );
    } finally {
      setProcessingMedia(false);
    }
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|m4v|ogg)$/i.test(file.name)) {
      setMediaError(
        isFa
          ? 'لطفاً یک فایل ویدیوی معتبر (MP4، WebM، MOV) انتخاب کنید.'
          : 'Please select a valid video file (MP4, WebM, MOV).',
      );
      return;
    }

    setMediaError(null);
    if (localVideoUrlRef.current) {
      URL.revokeObjectURL(localVideoUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    localVideoUrlRef.current = url;
    setPendingVideo(file);
    setPreviewVideoUrl(url);
    setVideoCrop(DEFAULT_COVER_CROP);
    // Remove previous photo cover so the selected video cover replaces it cleanly
    if (localCoverUrlRef.current) {
      URL.revokeObjectURL(localCoverUrlRef.current);
      localCoverUrlRef.current = null;
    }
    setPendingCoverBlob(null);
    setPreviewCoverUrl(undefined);
    setCoverCrop(DEFAULT_COVER_CROP);
    setShowPhotoCropper(false);
    setVideoDuration(0);
    setTrimStart(0);
    setTrimEnd(0);
    setTrimCurrent(0);
    setTrimPlaying(true);
    setTrimProgress(null);
  };

  const handleRemoveCover = () => {
    if (localCoverUrlRef.current) {
      URL.revokeObjectURL(localCoverUrlRef.current);
      localCoverUrlRef.current = null;
    }
    setPendingCoverBlob(null);
    setPreviewCoverUrl(undefined);
    setCoverCrop(DEFAULT_COVER_CROP);
    setShowPhotoCropper(false);
  };

  const handleRemoveVideo = () => {
    if (localVideoUrlRef.current) {
      URL.revokeObjectURL(localVideoUrlRef.current);
      localVideoUrlRef.current = null;
    }
    setPendingVideo(null);
    setPreviewVideoUrl(undefined);
    setVideoCrop(DEFAULT_COVER_CROP);
    setVideoDuration(0);
    setTrimStart(0);
    setTrimEnd(0);
    setTrimProgress(null);
  };

  const handleTrimStartChange = (nextStart: number) => {
    const clamped = Math.max(0, Math.min(nextStart, Math.max(0, trimEnd - 0.5)));
    setTrimStart(clamped);
    if (trimVideoRef.current) {
      trimVideoRef.current.currentTime = clamped;
      setTrimCurrent(clamped);
    }
  };

  const handleTrimEndChange = (nextEnd: number) => {
    const clamped = Math.min(videoDuration, Math.max(nextEnd, trimStart + 0.5));
    setTrimEnd(clamped);
    if (trimVideoRef.current && trimVideoRef.current.currentTime > clamped) {
      trimVideoRef.current.currentTime = trimStart;
      setTrimCurrent(trimStart);
    }
  };

  const handleQuickClipLength = (seconds: number | null) => {
    if (videoDuration <= 0) return;
    if (seconds === null) {
      setTrimStart(0);
      setTrimEnd(videoDuration);
      if (trimVideoRef.current) trimVideoRef.current.currentTime = 0;
      return;
    }
    const nextEnd = Math.min(videoDuration, trimStart + seconds);
    const nextStart = Math.max(0, nextEnd - seconds);
    setTrimStart(nextStart);
    setTrimEnd(nextEnd);
    if (trimVideoRef.current) trimVideoRef.current.currentTime = nextStart;
  };

  const toggleTrimPreviewPlay = () => {
    const el = trimVideoRef.current;
    if (!el) return;
    if (el.paused) {
      if (el.currentTime < trimStart || el.currentTime >= trimEnd) {
        el.currentTime = trimStart;
      }
      void el.play().catch(() => {});
      setTrimPlaying(true);
    } else {
      el.pause();
      setTrimPlaying(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setMediaError(null);
    let finalVideo: Blob | null | undefined = pendingVideo;
    let finalCover: Blob | null | undefined = pendingCoverBlob;

    try {
      // Export cropped square photo whenever user picked a new photo OR adjusted crop
      if (previewCoverUrl && (pendingCoverBlob instanceof Blob || isPhotoCropModified)) {
        try {
          finalCover = await renderCroppedImageBlob(previewCoverUrl, coverCrop, 640);
        } catch {
          // Keep original uploaded file if canvas export fails
        }
      }

      // Export trimmed + cropped square muted video when either trim or crop was modified
      if (previewVideoUrl && isVideoModified) {
        setTrimProgress(0);
        try {
          const safeEnd = videoDuration > 0 ? trimEnd : 5;
          finalVideo = await trimAndCropVideoCover(
            previewVideoUrl,
            trimStart,
            safeEnd,
            videoCrop,
            (pct) => setTrimProgress(pct),
          );
        } catch {
          setTrimProgress(null);
          setMediaError(
            isFa
              ? 'برش خودکار در این مرورگر انجام نشد؛ ویدیوی اصلی ذخیره می‌شود.'
              : 'Automatic video trim/crop is unavailable in this browser; original video saved.',
          );
        }
      }

      const parsedYear = Number(year.trim());
      const override: TrackOverride = {
        title: title.trim() || track.title,
        artist: artist.trim() || track.artist,
        album: album.trim() || track.album,
        genre: genre.trim() || track.genre,
        year: Number.isFinite(parsedYear) && parsedYear > 0 ? parsedYear : undefined,
        hasCustomCover:
          finalCover === undefined ? undefined : finalCover !== null,
        artworkRemoved:
          finalCover === null
            ? true
            : finalCover instanceof Blob
              ? false
              : undefined,
        hasVideoCover:
          finalVideo === undefined
            ? Boolean(track.hasVideoCover)
            : finalVideo !== null,
        lyrics,
      };
      await onSave(track.id, override, finalVideo, finalCover);
      onClose();
    } catch {
      setMediaError(
        isFa ? 'ذخیره تغییرات ناموفق بود. دوباره تلاش کنید.' : 'Failed to save changes. Please try again.',
      );
    } finally {
      setTrimProgress(null);
      setSaving(false);
    }
  };

  const clipDuration = Math.max(0, trimEnd - trimStart);
  const startPct = videoDuration > 0 ? (trimStart / videoDuration) * 100 : 0;
  const widthPct = videoDuration > 0 ? ((trimEnd - trimStart) / videoDuration) * 100 : 100;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isFa ? `ویرایش ${track.title}` : `Edit ${track.title}`}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-gp-in"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="glass-device w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 pb-safe max-h-[90vh] overflow-y-auto glass-scroll flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageUpload}
          className="hidden"
          aria-hidden="true"
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/*"
          onChange={handleVideoUpload}
          className="hidden"
          aria-hidden="true"
        />

        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-[var(--gp-text)]">
              {isFa ? 'ویرایش آهنگ' : 'Edit Song'}
            </h3>
            <p className="text-xs text-[var(--gp-text-muted)]">
              {isFa
                ? 'کاور عکس یا ویدیو را عوض کنید، برش و کادربندی کنید و متن آهنگ را ویرایش کنید.'
                : 'Change cover photo or muted video cover, crop frame, trim clip, and edit lyrics.'}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={isFa ? 'بستن ویرایشگر' : 'Close editor'}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--gp-text-muted)] hover:text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--gp-surface-subtle)] border border-[var(--gp-border)]">
          <button
            type="button"
            onClick={() => setTab('details')}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors ${
              tab === 'details'
                ? 'bg-[var(--gp-accent)] text-[#081018]'
                : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
            }`}
          >
            {isFa ? 'کاور و مشخصات' : 'Cover & Info'}
          </button>
          <button
            type="button"
            onClick={() => setTab('lyrics')}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors ${
              tab === 'lyrics'
                ? 'bg-[var(--gp-accent)] text-[#081018]'
                : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
            }`}
          >
            <FileText size={13} />
            {isFa ? 'متن آهنگ' : 'Lyrics'}
          </button>
        </div>

        {tab === 'details' ? (
          <div className="space-y-4">
            {/* Live Cover Preview + Image/Video Upload Buttons */}
            <div className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] p-4">
              <div className="relative shrink-0">
                <AlbumArt
                  artwork={previewCoverUrl}
                  videoUrl={previewVideoUrl}
                  gradient={track.artworkGradient}
                  alt={title || track.title}
                  className="h-24 w-24 shadow-lg"
                  roundedClass="rounded-2xl"
                  isPlaying
                />
                <CoverStickerBadge
                  sticker={coverSticker !== 'none' ? coverSticker : showPinkBow ? 'bow' : 'none'}
                  size="sm"
                  className="absolute -top-2.5 -right-2.5 rotate-[14deg]"
                />
              </div>

              <div className="flex flex-1 flex-col gap-2 w-full">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={processingMedia || saving}
                    onClick={() => imageInputRef.current?.click()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] disabled:opacity-60"
                  >
                    <ImagePlus size={14} className="text-[var(--gp-accent)]" />
                    {processingMedia
                      ? isFa
                        ? 'در حال بارگذاری...'
                        : 'Loading...'
                      : isFa
                        ? 'انتخاب عکس کاور'
                        : 'Change Cover'}
                  </button>

                  <button
                    type="button"
                    disabled={processingMedia || saving}
                    onClick={() => videoInputRef.current?.click()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] disabled:opacity-60"
                  >
                    <Film size={14} className="text-[var(--gp-accent)]" />
                    {previewVideoUrl
                      ? isFa
                        ? 'تعویض ویدیو'
                        : 'Replace Video'
                      : isFa
                        ? 'ویدیو کاور'
                        : 'Video Cover'}
                  </button>

                  {previewCoverUrl && !previewVideoUrl && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setShowPhotoCropper((prev) => !prev)}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                        showPhotoCropper
                          ? 'border-[var(--gp-accent)] bg-[var(--gp-accent)]/15 text-[var(--gp-accent)]'
                          : 'border-[var(--gp-border)] bg-[var(--gp-surface)] text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]'
                      }`}
                    >
                      <Crop size={14} />
                      {isFa ? 'برش عکس' : 'Crop Photo'}
                    </button>
                  )}
                </div>

                <p dir={isFa ? 'rtl' : 'ltr'} className="text-[11px] text-[var(--gp-text-muted)]">
                  {isFa
                    ? 'با انتخاب کاور یا ویدیوی جدید، کاور قبلی آهنگ پاک می‌شود و انتخاب شما جایگزین می‌گردد.'
                    : 'Selecting a new photo or video cover removes the previous cover and replaces it cleanly.'}
                </p>

                {mediaError && (
                  <p className="text-[11px] font-medium text-rose-400">
                    {mediaError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  {previewCoverUrl && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleRemoveCover}
                      className="inline-flex w-fit items-center gap-1 text-[11px] font-medium text-rose-400 hover:underline disabled:opacity-50"
                    >
                      <Trash2 size={12} /> {isFa ? 'حذف کاور قبلی' : 'Remove Previous Cover'}
                    </button>
                  )}

                  {previewVideoUrl && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleRemoveVideo}
                      className="inline-flex w-fit items-center gap-1 text-[11px] font-medium text-rose-400 hover:underline disabled:opacity-50"
                    >
                      <Trash2 size={12} /> {isFa ? 'حذف ویدیو کاور' : 'Remove Video Cover'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Interactive Photo Cover Cropper */}
            {previewCoverUrl && !previewVideoUrl && showPhotoCropper && (
              <div
                dir={isFa ? 'rtl' : 'ltr'}
                className="rounded-2xl border border-[var(--gp-accent)]/30 bg-[var(--gp-surface)] p-3.5 space-y-2.5 animate-gp-in"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--gp-text)]">
                  <Crop size={14} className="text-[var(--gp-accent)]" />
                  <span>{isFa ? 'کادربندی و برش عکس کاور' : 'Crop & Frame Cover Photo'}</span>
                </div>
                <CoverCropper
                  mediaType="image"
                  src={previewCoverUrl}
                  crop={coverCrop}
                  onChange={setCoverCrop}
                  isFa={isFa}
                />
              </div>
            )}

            {/* Interactive Video Cover Cropper & Time Trimmer */}
            {previewVideoUrl && (
              <div
                dir={isFa ? 'rtl' : 'ltr'}
                className="rounded-2xl border border-[var(--gp-accent)]/30 bg-[var(--gp-surface)] p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--gp-text)]">
                    <Scissors size={14} className="text-[var(--gp-accent)]" />
                    <span>
                      {isFa ? 'کادربندی و برش ویدیو کاور' : 'Crop & Trim Video Cover'}
                    </span>
                  </div>
                  {videoDuration > 0 && (
                    <span className="font-mono-num text-[11px] text-[var(--gp-accent)] font-semibold">
                      {isFa ? 'طول انتخابی: ' : 'Clip: '}
                      {formatTrimTime(clipDuration)}
                    </span>
                  )}
                </div>

                {/* Live Cropped Square Video Preview */}
                <CoverCropper
                  mediaType="video"
                  src={previewVideoUrl}
                  crop={videoCrop}
                  onChange={setVideoCrop}
                  isFa={isFa}
                  videoRef={trimVideoRef}
                  onVideoLoadedMetadata={(e) => {
                    const d = e.currentTarget.duration;
                    if (Number.isFinite(d) && d > 0) {
                      setVideoDuration(d);
                      setTrimStart(0);
                      setTrimEnd(d);
                      setTrimCurrent(0);
                    }
                  }}
                  onVideoTimeUpdate={(e) => {
                    const el = e.currentTarget;
                    const cur = el.currentTime;
                    setTrimCurrent(cur);
                    if (trimEnd > trimStart && (cur >= trimEnd || cur < trimStart - 0.15)) {
                      el.currentTime = trimStart;
                      if (trimPlaying && el.paused) {
                        void el.play().catch(() => {});
                      }
                    }
                  }}
                  onVideoPlay={() => setTrimPlaying(true)}
                  onVideoPause={() => setTrimPlaying(false)}
                  overlay={
                    <>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTrimPreviewPlay();
                        }}
                        aria-label={
                          trimPlaying
                            ? isFa
                              ? 'توقف پیش‌نمایش'
                              : 'Pause preview'
                            : isFa
                              ? 'پخش پیش‌نمایش'
                              : 'Play preview'
                        }
                        className="absolute bottom-2 left-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white border border-white/20 hover:bg-black/80 backdrop-blur-sm"
                      >
                        {trimPlaying ? <Pause size={14} /> : <Play size={14} className="ml-0.5" />}
                      </button>
                      <span className="pointer-events-none absolute bottom-2 right-2 rounded-lg bg-black/65 px-2 py-0.5 font-mono-num text-[10px] text-white/90">
                        {formatTrimTime(trimCurrent)} / {formatTrimTime(videoDuration)}
                      </span>
                    </>
                  }
                />

                {videoDuration > 0.6 && (
                  <div className="space-y-3 pt-1">
                    {/* Visual Range Bar */}
                    <div
                      dir="ltr"
                      className="relative h-2.5 w-full rounded-full bg-[var(--gp-surface-subtle)] border border-[var(--gp-border)] overflow-hidden"
                    >
                      <div
                        className="absolute top-0 bottom-0 bg-[var(--gp-accent)]/45 border-x-2 border-[var(--gp-accent)]"
                        style={{
                          left: `${startPct}%`,
                          width: `${Math.max(2, widthPct)}%`,
                        }}
                      />
                      {videoDuration > 0 && (
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-white shadow"
                          style={{
                            left: `${Math.min(100, Math.max(0, (trimCurrent / videoDuration) * 100))}%`,
                          }}
                        />
                      )}
                    </div>

                    {/* Start & End Sliders */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" dir="ltr">
                      <label className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[var(--gp-text-secondary)]">
                            {isFa ? 'شروع' : 'Start'}
                          </span>
                          <span className="font-mono-num font-semibold text-[var(--gp-text)]">
                            {formatTrimTime(trimStart)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0, videoDuration - 0.5)}
                          step={0.1}
                          value={trimStart}
                          onChange={(e) => handleTrimStartChange(Number(e.target.value))}
                          className="w-full accent-[var(--gp-accent)]"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[var(--gp-text-secondary)]">
                            {isFa ? 'پایان' : 'End'}
                          </span>
                          <span className="font-mono-num font-semibold text-[var(--gp-text)]">
                            {formatTrimTime(trimEnd)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={Math.min(videoDuration, 0.5)}
                          max={videoDuration}
                          step={0.1}
                          value={trimEnd}
                          onChange={(e) => handleTrimEndChange(Number(e.target.value))}
                          className="w-full accent-[var(--gp-accent)]"
                        />
                      </label>
                    </div>

                    {/* Quick Clip Presets */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleQuickClipLength(null)}
                        className="rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]"
                      >
                        {isFa ? 'کل ویدیو' : 'Full Video'}
                      </button>
                      {[5, 10, 15].map((sec) =>
                        videoDuration > sec ? (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => handleQuickClipLength(sec)}
                            className="rounded-lg border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]"
                          >
                            {isFa ? `${sec} ثانیه` : `${sec}s`}
                          </button>
                        ) : null,
                      )}
                    </div>

                    {trimProgress !== null && (
                      <div className="space-y-1 pt-1">
                        <div className="flex items-center justify-between text-[11px] text-[var(--gp-accent)] font-medium">
                          <span>
                            {isFa
                              ? 'در حال برش و ذخیره ویدیو...'
                              : 'Cropping & saving video...'}
                          </span>
                          <span className="font-mono-num">{trimProgress}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--gp-surface-subtle)]">
                          <div
                            className="h-full rounded-full bg-[var(--gp-accent)] transition-all duration-150"
                            style={{ width: `${Math.max(4, trimProgress)}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Metadata Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-xs font-medium text-[var(--gp-text-secondary)]">
                  {isFa ? 'عنوان' : 'Title'}
                </span>
                <input
                  type="text"
                  dir="auto"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3 py-2 text-sm text-[var(--gp-text)] focus:border-[var(--gp-accent)] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs font-medium text-[var(--gp-text-secondary)]">
                  {isFa ? 'خواننده' : 'Artist'}
                </span>
                <input
                  type="text"
                  dir="auto"
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  className="w-full rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3 py-2 text-sm text-[var(--gp-text)] focus:border-[var(--gp-accent)] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs font-medium text-[var(--gp-text-secondary)]">
                  {isFa ? 'آلبوم' : 'Album'}
                </span>
                <input
                  type="text"
                  dir="auto"
                  value={album}
                  onChange={(e) => setAlbum(e.target.value)}
                  className="w-full rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3 py-2 text-sm text-[var(--gp-text)] focus:border-[var(--gp-accent)] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs font-medium text-[var(--gp-text-secondary)]">
                  {isFa ? 'ژانر' : 'Genre'}
                </span>
                <input
                  type="text"
                  dir="auto"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3 py-2 text-sm text-[var(--gp-text)] focus:border-[var(--gp-accent)] focus:outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs font-medium text-[var(--gp-text-secondary)]">
                  {isFa ? 'سال' : 'Year'}
                </span>
                <input
                  type="number"
                  min={1900}
                  max={2100}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="2025"
                  className="w-full rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3 py-2 text-sm font-mono-num text-[var(--gp-text)] focus:border-[var(--gp-accent)] focus:outline-none"
                />
              </label>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[var(--gp-text-muted)]">
              <span>
                {isFa
                  ? 'متن ساده یا همگام‌شده با تایم (مثل [00:15] خط متن) وارد کنید'
                  : 'Paste plain lyrics or synced lines like [00:15] Line'}
              </span>
              {lyrics && (
                <button
                  type="button"
                  onClick={() => setLyrics('')}
                  className="text-rose-400 hover:underline font-medium"
                >
                  {isFa ? 'پاک کردن' : 'Clear'}
                </button>
              )}
            </div>
            <textarea
              dir="auto"
              value={lyrics}
              onChange={(e) => setLyrics(e.target.value)}
              rows={9}
              placeholder={
                isFa
                  ? '[00:05] متن آهنگ را اینجا بنویسید...\nیا متن ساده بدون تایم را قرار دهید'
                  : '[00:05] Write song lyrics here...\nOr paste plain lyrics without timestamps'
              }
              className="w-full rounded-2xl border border-[var(--gp-border)] bg-[var(--gp-surface)] p-3.5 text-sm leading-relaxed text-[var(--gp-text)] placeholder:text-[var(--gp-text-muted)] focus:border-[var(--gp-accent)] focus:outline-none glass-scroll"
            />
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--gp-border)]">
          <div>
            {hasOverride && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  await onReset(track.id);
                  onClose();
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--gp-border)] px-3 text-xs font-medium text-[var(--gp-text-secondary)] hover:text-rose-400 disabled:opacity-50"
              >
                <RotateCcw size={13} /> {isFa ? 'بازگردانی نسخه اصلی' : 'Reset Original'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-[40px] rounded-xl border border-[var(--gp-border)] px-4 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)] disabled:opacity-50"
            >
              {isFa ? 'انصراف' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={saving || processingMedia}
              onClick={() => void handleSave()}
              className="min-h-[40px] rounded-xl bg-[var(--gp-accent)] px-5 text-xs font-semibold text-[#081018] hover:opacity-90 disabled:opacity-60"
            >
              {saving
                ? trimProgress !== null
                  ? isFa
                    ? `برش ویدیو (${trimProgress}%)`
                    : `Cropping (${trimProgress}%)`
                  : isFa
                    ? 'در حال ذخیره...'
                    : 'Saving...'
                : isVideoModified || isPhotoCropModified
                  ? isFa
                    ? 'برش و ذخیره'
                    : 'Crop & Save'
                  : isFa
                    ? 'ذخیره تغییرات'
                    : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
