import { useId } from 'react';
import { CoverSticker } from '../types/music';

interface PinkBowProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_MAP: Record<NonNullable<PinkBowProps['size']>, { w: number; h: number }> = {
  sm: { w: 28, h: 20 },
  md: { w: 40, h: 28 },
  lg: { w: 50, h: 36 },
};

/**
 * Refined satin pink ribbon bow ornament pinned near the corner of album covers.
 */
export function PinkBow({ className = '', size = 'md' }: PinkBowProps) {
  const { w, h } = SIZE_MAP[size];
  const uid = useId().replace(/:/g, '');
  const leftId = `${uid}-left`;
  const rightId = `${uid}-right`;
  const tailId = `${uid}-tail`;
  const knotId = `${uid}-knot`;

  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 64 46"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none drop-shadow-[0_4px_8px_rgba(244,114,182,0.45)] ${className}`}
    >
      <defs>
        <linearGradient id={leftId} x1="8" y1="6" x2="32" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fbcfe8" />
          <stop offset="52%" stopColor="#f472b6" />
          <stop offset="100%" stopColor="#db2777" />
        </linearGradient>
        <linearGradient id={rightId} x1="56" y1="6" x2="32" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fce7f3" />
          <stop offset="48%" stopColor="#f472b6" />
          <stop offset="100%" stopColor="#be185d" />
        </linearGradient>
        <linearGradient id={tailId} x1="32" y1="22" x2="32" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f472b6" />
          <stop offset="100%" stopColor="#db2777" />
        </linearGradient>
        <radialGradient id={knotId} cx="38%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#fdf2f8" />
          <stop offset="45%" stopColor="#f472b6" />
          <stop offset="100%" stopColor="#be185d" />
        </radialGradient>
      </defs>

      {/* Ribbon tails */}
      <path
        d="M28 24 C23 30 16 36 10 42 L18 41 L21 45 C25 38 29 31 31 25 Z"
        fill={`url(#${tailId})`}
      />
      <path
        d="M36 24 C41 30 48 36 54 42 L46 41 L43 45 C39 38 35 31 33 25 Z"
        fill={`url(#${tailId})`}
      />

      {/* Left loop */}
      <path
        d="M30 20 C24 9 11 4 6 12 C2 19 8 27 17 26 C23 25 27 23 30 21 Z"
        fill={`url(#${leftId})`}
      />
      {/* Left inner fold shadow */}
      <path
        d="M27 20 C21 15 14 14 11 16 C15 19 21 21 27 21 Z"
        fill="#9d174d"
        fillOpacity="0.28"
      />

      {/* Right loop */}
      <path
        d="M34 20 C40 9 53 4 58 12 C62 19 56 27 47 26 C41 25 37 23 34 21 Z"
        fill={`url(#${rightId})`}
      />
      {/* Right inner fold shadow */}
      <path
        d="M37 20 C43 15 50 14 53 16 C49 19 43 21 37 21 Z"
        fill="#9d174d"
        fillOpacity="0.28"
      />

      {/* Glossy top highlights */}
      <path
        d="M11 11 C15 8 22 10 26 16"
        stroke="white"
        strokeOpacity="0.6"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M53 11 C49 8 42 10 38 16"
        stroke="white"
        strokeOpacity="0.6"
        strokeWidth="1.8"
        strokeLinecap="round"
      />

      {/* Center knot */}
      <rect x="26" y="14" width="12" height="12" rx="5.5" fill={`url(#${knotId})`} />
      <ellipse cx="30" cy="17.5" rx="2.4" ry="1.4" fill="white" fillOpacity="0.55" />
    </svg>
  );
}

interface CoverStickerBadgeProps {
  sticker: CoverSticker;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function CoverStickerBadge({ sticker, className = '', size = 'md' }: CoverStickerBadgeProps) {
  const uid = useId().replace(/:/g, '');
  if (!sticker || sticker === 'none') return null;
  if (sticker === 'bow') {
    return <PinkBow size={size} className={className} />;
  }

  const dim = size === 'sm' ? 24 : size === 'lg' ? 40 : 32;

  if (sticker === 'heart') {
    return (
      <svg
        width={dim}
        height={dim}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className={`pointer-events-none select-none drop-shadow-[0_4px_10px_rgba(244,63,94,0.5)] ${className}`}
      >
        <defs>
          <linearGradient id={`${uid}-heart`} x1="6" y1="6" x2="34" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fda4af" />
            <stop offset="48%" stopColor="#fb7185" />
            <stop offset="100%" stopColor="#e11d48" />
          </linearGradient>
        </defs>
        <path
          d="M20 35C20 35 5 25.4 5 14.5C5 9.8 8.7 6 13.3 6C16.1 6 18.6 7.4 20 9.6C21.4 7.4 23.9 6 26.7 6C31.3 6 35 9.8 35 14.5C35 25.4 20 35 20 35Z"
          fill={`url(#${uid}-heart)`}
          stroke="rgba(255,255,255,0.65)"
          strokeWidth="1.2"
        />
        <ellipse cx="13.5" cy="12.5" rx="3.2" ry="1.8" transform="rotate(-24 13.5 12.5)" fill="white" fillOpacity="0.6" />
      </svg>
    );
  }

  if (sticker === 'star') {
    return (
      <svg
        width={dim}
        height={dim}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className={`pointer-events-none select-none drop-shadow-[0_4px_10px_rgba(251,191,36,0.5)] ${className}`}
      >
        <defs>
          <linearGradient id={`${uid}-star`} x1="8" y1="4" x2="32" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="50%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
        </defs>
        <path
          d="M20 3.5L24.9 13.5L35.9 15.1L27.9 22.9L29.8 33.8L20 28.6L10.2 33.8L12.1 22.9L4.1 15.1L15.1 13.5L20 3.5Z"
          fill={`url(#${uid}-star)`}
          stroke="rgba(255,255,255,0.75)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // Vinyl Tag sticker
  return (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none drop-shadow-[0_4px_10px_rgba(0,0,0,0.55)] ${className}`}
    >
      <circle cx="20" cy="20" r="17" fill="#111318" stroke="rgba(255,255,255,0.5)" strokeWidth="1.3" />
      <circle cx="20" cy="20" r="13" stroke="rgba(255,255,255,0.16)" strokeWidth="0.8" />
      <circle cx="20" cy="20" r="10" stroke="rgba(255,255,255,0.14)" strokeWidth="0.8" />
      <circle cx="20" cy="20" r="6.5" fill="#83BFFF" />
      <circle cx="20" cy="20" r="2.1" fill="#0b0d12" />
    </svg>
  );
}
