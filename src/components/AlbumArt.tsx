import { useEffect, useId, useRef, useState } from 'react';
import { Disc3 } from 'lucide-react';
import { CoverAnimation, CoverShape, Track } from '../types/music';

interface AlbumArtProps {
  track?: Track | null;
  artwork?: string;
  videoUrl?: string;
  gradient?: [string, string, string];
  alt?: string;
  className?: string;
  roundedClass?: string;
  shape?: CoverShape;
  animation?: CoverAnimation;
  iconSize?: number;
  spin?: boolean;
  isPlaying?: boolean;
}

export function getShapeClassesAndStyle(shape?: CoverShape, fallbackRounded = 'rounded-xl'): {
  rounded: string;
  clipPath?: string;
} {
  switch (shape) {
    case 'square':
      return { rounded: 'rounded-none' };
    case 'circle':
      return { rounded: 'rounded-full' };
    case 'squircle':
      return { rounded: 'rounded-[28%]' };
    case 'arch':
      return { rounded: 'rounded-t-full rounded-b-xl' };
    case 'hexagon':
      return {
        rounded: 'rounded-none',
        clipPath: 'polygon(25% 4%, 75% 4%, 98% 50%, 75% 96%, 25% 96%, 2% 50%)',
      };
    case 'rounded':
      return { rounded: 'rounded-xl' };
    default:
      return { rounded: fallbackRounded };
  }
}

export function AlbumArt({
  track,
  artwork,
  videoUrl,
  gradient,
  alt,
  className = '',
  roundedClass = 'rounded-xl',
  shape,
  animation,
  iconSize = 22,
  spin = false,
  isPlaying = false,
}: AlbumArtProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const tonearmGradId = `gp-tonearm-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const src = artwork ?? track?.artwork;
  const vSrc = videoUrl ?? track?.videoUrl;
  const palette = gradient ?? track?.artworkGradient ?? ['#1d293f', '#0b0e16', '#83bfff'];
  const label = alt ?? track?.title ?? 'Album artwork';
  const showVideo = Boolean(vSrc) && !videoFailed;
  const showImage = !showVideo && Boolean(src) && !imgFailed;

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  useEffect(() => {
    setVideoFailed(false);
  }, [vSrc]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !showVideo) return;
    el.muted = true;
    el.defaultMuted = true;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Autoplay may be suppressed until user interaction
      });
    }
  }, [showVideo, vSrc, isPlaying]);

  const effectiveAnimation: CoverAnimation =
    animation ?? (spin ? 'spin' : 'none');

  const animClass =
    effectiveAnimation === 'spin'
      ? isPlaying
        ? 'animate-vinyl'
        : 'animate-vinyl-paused'
      : effectiveAnimation === 'pulse'
        ? isPlaying
          ? 'animate-cover-pulse'
          : 'animate-cover-pulse-paused'
        : effectiveAnimation === 'float'
          ? isPlaying
            ? 'animate-cover-float'
            : 'animate-cover-float-paused'
          : '';

  const mediaContent = showVideo ? (
    <video
      ref={videoRef}
      src={vSrc}
      poster={src}
      muted
      loop
      playsInline
      autoPlay
      preload="auto"
      onError={() => setVideoFailed(true)}
      className="h-full w-full object-cover pointer-events-none"
      aria-label={label}
    />
  ) : showImage ? (
    <img
      src={src}
      alt={label}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className="h-full w-full object-cover"
      draggable={false}
    />
  ) : (
    <div className="flex h-full w-full items-center justify-center relative">
      <div
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'radial-gradient(circle at center, transparent 36%, rgba(255,255,255,0.2) 37%, transparent 38%, transparent 58%, rgba(255,255,255,0.12) 59%, transparent 60%)',
        }}
      />
      <Disc3
        size={iconSize}
        className="text-white/75 relative z-10"
        strokeWidth={1.5}
      />
    </div>
  );

  // Special Gramophone / Turntable mode with spinning vinyl grooves & pivoting tonearm
  if (effectiveAnimation === 'gramophone') {
    const discSpinClass = isPlaying ? 'animate-vinyl-fast' : 'animate-vinyl-fast-paused';
    return (
      <div className={`relative shrink-0 select-none ${className}`}>
        {/* Outer turntable platter sheen */}
        <div
          className="relative h-full w-full rounded-full p-[3px] shadow-[inset_0_1px_3px_rgba(255,255,255,0.18),0_10px_22px_rgba(0,0,0,0.65)]"
          style={{
            background:
              'radial-gradient(circle at 35% 30%, #2d3139 0%, #101216 62%, #07080a 100%)',
          }}
        >
          {/* Spinning vinyl disc */}
          <div
            data-cover-anim="true"
            className={`relative h-full w-full rounded-full overflow-hidden ${discSpinClass}`}
          >
            {/* Grooves base */}
            <div
              className="absolute inset-0 rounded-full"
              style={{
                background:
                  'repeating-radial-gradient(circle at center, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, rgba(0,0,0,0.5) 1px, rgba(0,0,0,0.5) 3px)',
              }}
            />
            {/* Glossy diagonal vinyl light reflection */}
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full opacity-55"
              style={{
                background:
                  'conic-gradient(from 35deg, transparent 0deg, rgba(255,255,255,0.22) 28deg, transparent 62deg, transparent 180deg, rgba(255,255,255,0.16) 210deg, transparent 245deg)',
              }}
            />
            {/* Inner artwork label */}
            <div
              className="absolute inset-[17%] overflow-hidden rounded-full ring-2 ring-black/70 shadow-inner"
              style={
                !showImage && !showVideo
                  ? {
                      background: `radial-gradient(circle at 28% 24%, ${palette[2]}55 0%, transparent 56%), linear-gradient(145deg, ${palette[0]} 0%, ${palette[1]} 100%)`,
                    }
                  : undefined
              }
            >
              {mediaContent}
            </div>
            {/* Center spindle metallic dot */}
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[11%] w-[11%] min-h-[7px] min-w-[7px] rounded-full bg-[#15181f] ring-[1.5px] ring-white/55 shadow-md" />
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/15"
          />
        </div>

        {/* Animated Gramophone Tonearm */}
        <svg
          viewBox="0 0 60 72"
          aria-hidden="true"
          className="pointer-events-none absolute -top-[10%] -right-[14%] h-[82%] w-[64%] z-20 overflow-visible drop-shadow-[0_3px_5px_rgba(0,0,0,0.6)]"
        >
          <g
            data-cover-anim="true"
            style={{
              transformBox: 'view-box',
              transformOrigin: '48px 11px',
              transform: isPlaying ? 'rotate(16deg)' : 'rotate(-16deg)',
              transition: 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {/* Pivot base */}
            <circle cx="48" cy="11" r="7" fill="#cbd2de" stroke="#363c48" strokeWidth="1.5" />
            <circle cx="48" cy="11" r="3.2" fill="#232833" />
            {/* Counterweight */}
            <rect x="44.5" y="0" width="7" height="5.5" rx="2" fill="#8b93a4" />
            {/* Metallic arm */}
            <path
              d="M48 11 L43 44 L31 58"
              fill="none"
              stroke={`url(#${tonearmGradId})`}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Headshell & stylus */}
            <rect
              x="25"
              y="55"
              width="9"
              height="13"
              rx="1.8"
              transform="rotate(36 29.5 61.5)"
              fill="#1c212b"
              stroke="#dbe1ec"
              strokeWidth="0.9"
            />
            <circle cx="26.5" cy="66.5" r="1.4" fill="var(--gp-accent)" />
          </g>
          <defs>
            <linearGradient id={tonearmGradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f3f6fb" />
              <stop offset="50%" stopColor="#9aa3b2" />
              <stop offset="100%" stopColor="#e2e7f0" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    );
  }

  const { rounded, clipPath } = getShapeClassesAndStyle(shape, roundedClass);

  return (
    <div
      data-cover-anim="true"
      className={`relative overflow-hidden shrink-0 select-none ${rounded} ${className} ${animClass}`}
      style={{
        ...(clipPath ? { clipPath } : {}),
        ...(!showImage && !showVideo
          ? {
              background: `radial-gradient(circle at 28% 24%, ${palette[2]}55 0%, transparent 56%), linear-gradient(145deg, ${palette[0]} 0%, ${palette[1]} 100%)`,
            }
          : {}),
      }}
    >
      {mediaContent}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/15"
        style={{ borderRadius: 'inherit' }}
      />
    </div>
  );
}
