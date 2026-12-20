import { useRef, useState } from 'react';
import { Move, RotateCcw, ZoomIn } from 'lucide-react';

export interface CoverCropState {
  zoom: number; // 1.0 to 3.0
  panX: number; // -1 to 1 (fraction of overflow width)
  panY: number; // -1 to 1 (fraction of overflow height)
}

export const DEFAULT_COVER_CROP: CoverCropState = {
  zoom: 1,
  panX: 0,
  panY: 0,
};

export function isCropModified(crop: CoverCropState): boolean {
  return crop.zoom > 1.02 || Math.abs(crop.panX) > 0.02 || Math.abs(crop.panY) > 0.02;
}

/**
 * Computes the exact source rectangle (sx, sy, sw, sh) inside a media element
 * of natural dimensions (natW, natH) that fills a 1:1 square viewport with
 * the given zoom and normalized pan offsets.
 */
export function computeSquareCropRect(
  natW: number,
  natH: number,
  crop: CoverCropState,
): { sx: number; sy: number; sw: number; sh: number } {
  const safeW = Math.max(1, natW);
  const safeH = Math.max(1, natH);
  const zoom = Math.max(1, Math.min(3, crop.zoom));

  // Base square side that fits inside the natural image (cover behavior)
  const baseSide = Math.min(safeW, safeH);
  const sw = baseSide / zoom;
  const sh = baseSide / zoom;

  const maxOffsetX = Math.max(0, (safeW - sw) / 2);
  const maxOffsetY = Math.max(0, (safeH - sh) / 2);

  const cx = safeW / 2 + Math.max(-1, Math.min(1, crop.panX)) * maxOffsetX;
  const cy = safeH / 2 + Math.max(-1, Math.min(1, crop.panY)) * maxOffsetY;

  return {
    sx: Math.max(0, Math.min(safeW - sw, cx - sw / 2)),
    sy: Math.max(0, Math.min(safeH - sh, cy - sh / 2)),
    sw,
    sh,
  };
}

/**
 * Renders the cropped square region of an image URL into a compact JPEG Blob.
 */
export async function renderCroppedImageBlob(
  sourceUrl: string,
  crop: CoverCropState,
  outputSize = 640,
): Promise<Blob> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Image load timeout')), 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Image failed to load'));
    };
    img.src = sourceUrl;
  });

  const { sx, sy, sw, sh } = computeSquareCropRect(img.naturalWidth, img.naturalHeight, crop);
  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outputSize, outputSize);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.88),
  );
  if (!blob) throw new Error('Failed to export cropped image');
  return blob;
}

interface CoverCropperProps {
  mediaType: 'image' | 'video';
  src: string;
  crop: CoverCropState;
  onChange: (next: CoverCropState) => void;
  isFa: boolean;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  onVideoLoadedMetadata?: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  onVideoTimeUpdate?: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  onVideoPlay?: () => void;
  onVideoPause?: () => void;
  overlay?: React.ReactNode;
}

/**
 * Interactive 1:1 drag-to-pan + zoom frame cropper for both cover photos and cover videos.
 */
export function CoverCropper({
  mediaType,
  src,
  crop,
  onChange,
  isFa,
  videoRef,
  onVideoLoadedMetadata,
  onVideoTimeUpdate,
  onVideoPlay,
  onVideoPause,
  overlay,
}: CoverCropperProps) {
  const [natSize, setNatSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    boxSize: number;
  } | null>(null);

  const aspect = natSize.w / Math.max(1, natSize.h);
  // Base percentage dimensions so the media always covers the 1:1 square
  const baseW = aspect >= 1 ? aspect * 100 : 100;
  const baseH = aspect >= 1 ? 100 : (1 / aspect) * 100;
  const scaledW = baseW * crop.zoom;
  const scaledH = baseH * crop.zoom;
  const overflowX = Math.max(0, scaledW - 100);
  const overflowY = Math.max(0, scaledH - 100);
  const offsetX = -(overflowX / 2) * crop.panX;
  const offsetY = -(overflowY / 2) * crop.panY;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: crop.panX,
      startPanY: crop.panY,
      boxSize: Math.max(1, rect.width),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dxPct = ((e.clientX - drag.startX) / drag.boxSize) * 100;
    const dyPct = ((e.clientY - drag.startY) / drag.boxSize) * 100;

    let nextPanX = drag.startPanX;
    let nextPanY = drag.startPanY;

    if (overflowX > 0.5) {
      nextPanX = Math.max(-1, Math.min(1, drag.startPanX - dxPct / (overflowX / 2)));
    }
    if (overflowY > 0.5) {
      nextPanY = Math.max(-1, Math.min(1, drag.startPanY - dyPct / (overflowY / 2)));
    }

    onChange({ ...crop, panX: nextPanX, panY: nextPanY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      dragRef.current = null;
    }
  };

  const mediaStyle: React.CSSProperties = {
    position: 'absolute',
    width: `${scaledW}%`,
    height: `${scaledH}%`,
    maxWidth: 'none',
    maxHeight: 'none',
    left: '50%',
    top: '50%',
    transform: `translate(calc(-50% + ${offsetX}%), calc(-50% + ${offsetY}%))`,
    pointerEvents: 'none',
    userSelect: 'none',
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--gp-text-secondary)]">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Move size={13} className="text-[var(--gp-accent)]" />
          {isFa ? 'برای جابه‌جایی فریم، بکشید' : 'Drag frame to crop & position'}
        </span>
        {isCropModified(crop) && (
          <button
            type="button"
            onClick={() => onChange(DEFAULT_COVER_CROP)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--gp-accent)] hover:underline"
          >
            <RotateCcw size={11} />
            {isFa ? 'بازنشانی' : 'Reset'}
          </button>
        )}
      </div>

      {/* 1:1 Interactive Crop Frame */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative mx-auto aspect-square w-full max-w-[230px] overflow-hidden rounded-2xl bg-black border-2 border-[var(--gp-accent)]/70 shadow-lg touch-none cursor-grab active:cursor-grabbing select-none"
      >
        {mediaType === 'image' ? (
          <img
            src={src}
            alt=""
            draggable={false}
            style={mediaStyle}
            onLoad={(e) => {
              setNatSize({
                w: Math.max(1, e.currentTarget.naturalWidth),
                h: Math.max(1, e.currentTarget.naturalHeight),
              });
            }}
          />
        ) : (
          <video
            ref={videoRef}
            src={src}
            muted
            playsInline
            autoPlay
            style={mediaStyle}
            onLoadedMetadata={(e) => {
              setNatSize({
                w: Math.max(1, e.currentTarget.videoWidth || 480),
                h: Math.max(1, e.currentTarget.videoHeight || 480),
              });
              onVideoLoadedMetadata?.(e);
            }}
            onTimeUpdate={onVideoTimeUpdate}
            onPlay={onVideoPlay}
            onPause={onVideoPause}
          />
        )}

        {/* Rule-of-thirds crop guide overlay */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/25" />
          <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/25" />
          <div className="absolute top-1/3 left-0 right-0 h-px bg-white/25" />
          <div className="absolute top-2/3 left-0 right-0 h-px bg-white/25" />
        </div>

        {overlay}
      </div>

      {/* Zoom slider */}
      <label className="flex items-center gap-2.5 px-1" dir="ltr">
        <ZoomIn size={14} className="text-[var(--gp-accent)] shrink-0" />
        <input
          type="range"
          min={1}
          max={3}
          step={0.05}
          value={crop.zoom}
          onChange={(e) => onChange({ ...crop, zoom: Number(e.target.value) })}
          className="flex-1 accent-[var(--gp-accent)]"
          aria-label={isFa ? 'بزرگ‌نمایی کادر' : 'Crop zoom'}
        />
        <span className="w-10 text-right font-mono-num text-[11px] font-semibold text-[var(--gp-text)]">
          {crop.zoom.toFixed(1)}×
        </span>
      </label>
    </div>
  );
}
