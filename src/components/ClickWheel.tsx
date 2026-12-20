import React, { useRef, useState } from 'react';
import { SensitivityLevel } from '../types/music';
import { triggerHaptic } from '../utils/text';

interface ClickWheelProps {
  isPlaying: boolean;
  sensitivity: SensitivityLevel;
  hapticsEnabled: boolean;
  onScrollStep: (direction: 1 | -1) => void;
  onMenu: () => void;
  onSelect: () => void;
  onPrev: () => void;
  onNext: () => void;
  onPlayPause: () => void;
  onTickSound?: () => void;
  size?: 'md' | 'lg';
  wheelGlow?: boolean;
}

const DEG_PER_STEP: Record<SensitivityLevel, number> = {
  low: 34,
  medium: 22,
  high: 14,
};

export function ClickWheel({
  isPlaying,
  sensitivity,
  hapticsEnabled,
  onScrollStep,
  onMenu,
  onSelect,
  onPrev,
  onNext,
  onPlayPause,
  onTickSound,
  size = 'lg',
  wheelGlow = false,
}: ClickWheelProps) {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const trackingRef = useRef<{
    active: boolean;
    pointerId: number;
    lastAngle: number;
    accumulatedDeg: number;
    totalAbsDeg: number;
    startZone: 'top' | 'right' | 'bottom' | 'left' | null;
  }>({
    active: false,
    pointerId: -1,
    lastAngle: 0,
    accumulatedDeg: 0,
    totalAbsDeg: 0,
    startZone: null,
  });

  const [activeAngleDeg, setActiveAngleDeg] = useState<number | null>(null);
  const [pressedZone, setPressedZone] = useState<string | null>(null);
  const [isCenterPressed, setIsCenterPressed] = useState(false);

  const getGeometry = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const radius = rect.width / 2;
    const dist = Math.hypot(dx, dy);
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    return { dx, dy, dist, radius, angleDeg };
  };

  const detectZone = (angleDeg: number): 'top' | 'right' | 'bottom' | 'left' => {
    if (angleDeg >= -135 && angleDeg < -45) return 'top';
    if (angleDeg >= -45 && angleDeg < 45) return 'right';
    if (angleDeg >= 45 && angleDeg < 135) return 'bottom';
    return 'left';
  };

  const fireZoneAction = (zone: 'top' | 'right' | 'bottom' | 'left') => {
    triggerHaptic(hapticsEnabled, 12);
    onTickSound?.();
    if (zone === 'top') onMenu();
    else if (zone === 'right') onNext();
    else if (zone === 'left') onPrev();
    else onPlayPause();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const geo = getGeometry(e.clientX, e.clientY);
    if (!geo) return;

    // Ignore clicks inside the center select button (handled directly by the button)
    if (geo.dist < geo.radius * 0.37) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const zone = detectZone(geo.angleDeg);

    trackingRef.current = {
      active: true,
      pointerId: e.pointerId,
      lastAngle: geo.angleDeg,
      accumulatedDeg: 0,
      totalAbsDeg: 0,
      startZone: zone,
    };

    setPressedZone(zone);
    setActiveAngleDeg(geo.angleDeg);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = trackingRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const geo = getGeometry(e.clientX, e.clientY);
    if (!geo) return;

    let delta = geo.angleDeg - st.lastAngle;
    // Unwrap across -180 / +180 seam
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    st.lastAngle = geo.angleDeg;
    st.accumulatedDeg += delta;
    st.totalAbsDeg += Math.abs(delta);
    setActiveAngleDeg(geo.angleDeg);

    if (st.totalAbsDeg > 10 && pressedZone) {
      setPressedZone(null);
    }

    const threshold = DEG_PER_STEP[sensitivity];
    while (st.accumulatedDeg >= threshold) {
      st.accumulatedDeg -= threshold;
      triggerHaptic(hapticsEnabled, 6);
      onTickSound?.();
      onScrollStep(1);
    }
    while (st.accumulatedDeg <= -threshold) {
      st.accumulatedDeg += threshold;
      triggerHaptic(hapticsEnabled, 6);
      onTickSound?.();
      onScrollStep(-1);
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = trackingRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    // If user didn't rotate significantly, treat as directional click/tap
    if (st.totalAbsDeg < 11 && st.startZone) {
      fireZoneAction(st.startZone);
    }

    st.active = false;
    st.pointerId = -1;
    st.startZone = null;
    setPressedZone(null);
    setActiveAngleDeg(null);
  };

  const dimClass = size === 'lg' ? 'w-[228px] h-[228px]' : 'w-[188px] h-[188px]';
  const centerClass = size === 'lg' ? 'w-[80px] h-[80px]' : 'w-[66px] h-[66px]';

  return (
    <div className="flex flex-col items-center select-none">
      <div
        ref={wheelRef}
        role="group"
        aria-label="iPod Click Wheel Navigation"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className={`glass-wheel relative ${dimClass} rounded-full touch-none cursor-grab active:cursor-grabbing flex items-center justify-center transition-transform duration-150 ${
          wheelGlow ? (isPlaying ? 'wheel-glow-ring wheel-glow-ring-playing' : 'wheel-glow-ring') : ''
        }`}
      >
        {/* Rotating radial luminous highlight tracking thumb angle */}
        {activeAngleDeg !== null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full transition-opacity duration-150"
            style={{
              background: `conic-gradient(from ${activeAngleDeg + 90 - 26}deg, transparent 0deg, var(--gp-accent-glow) 26deg, transparent 52deg)`,
              WebkitMaskImage: 'radial-gradient(circle, transparent 36%, black 37%, black 98%, transparent 100%)',
              maskImage: 'radial-gradient(circle, transparent 36%, black 37%, black 98%, transparent 100%)',
            }}
          />
        )}

        {/* Top: MENU */}
        <button
          type="button"
          aria-label="Menu"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => fireZoneAction('top')}
          className={`absolute top-2.5 left-1/2 -translate-x-1/2 flex h-10 min-w-[74px] items-center justify-center rounded-full font-display text-[13px] font-bold tracking-[0.06em] transition-all duration-150 ${
            pressedZone === 'top'
              ? 'text-[var(--gp-accent)] scale-95'
              : 'text-[var(--gp-wheel-glyph)] hover:opacity-100 opacity-90'
          }`}
        >
          MENU
        </button>

        {/* Left: Classic iPod Rewind / Previous Glyph (|◀◀) */}
        <button
          type="button"
          aria-label="Previous Track"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => fireZoneAction('left')}
          className={`absolute left-2.5 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full transition-all duration-150 ${
            pressedZone === 'left'
              ? 'text-[var(--gp-accent)] scale-90'
              : 'text-[var(--gp-wheel-glyph)] hover:opacity-100 opacity-90'
          }`}
        >
          <svg width="20" height="12" viewBox="0 0 20 12" fill="currentColor" aria-hidden="true">
            <rect x="0" y="1" width="2.2" height="10" rx="0.5" />
            <polygon points="10.5,1 10.5,11 2.4,6" />
            <polygon points="19,1 19,11 10.9,6" />
          </svg>
        </button>

        {/* Right: Classic iPod Forward / Next Glyph (▶▶|) */}
        <button
          type="button"
          aria-label="Next Track"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => fireZoneAction('right')}
          className={`absolute right-2.5 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full transition-all duration-150 ${
            pressedZone === 'right'
              ? 'text-[var(--gp-accent)] scale-90'
              : 'text-[var(--gp-wheel-glyph)] hover:opacity-100 opacity-90'
          }`}
        >
          <svg width="20" height="12" viewBox="0 0 20 12" fill="currentColor" aria-hidden="true">
            <polygon points="1,1 1,11 9.1,6" />
            <polygon points="9.5,1 9.5,11 17.6,6" />
            <rect x="17.8" y="1" width="2.2" height="10" rx="0.5" />
          </svg>
        </button>

        {/* Bottom: Classic iPod Play / Pause Combined Glyph (▶ II) */}
        <button
          type="button"
          aria-label={isPlaying ? 'Pause' : 'Play'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => fireZoneAction('bottom')}
          className={`absolute bottom-2.5 left-1/2 -translate-x-1/2 flex h-10 min-w-[64px] items-center justify-center rounded-full transition-all duration-150 ${
            pressedZone === 'bottom'
              ? 'text-[var(--gp-accent)] scale-90'
              : 'text-[var(--gp-wheel-glyph)] hover:opacity-100 opacity-90'
          }`}
        >
          <svg width="22" height="12" viewBox="0 0 22 12" fill="currentColor" aria-hidden="true">
            <polygon points="1,1 1,11 9.5,6" />
            <rect x="12.5" y="1.2" width="2.6" height="9.6" rx="0.6" />
            <rect x="17.2" y="1.2" width="2.6" height="9.6" rx="0.6" />
          </svg>
        </button>

        {/* Center Recessed Smooth Metallic / Frosted Glass Select Button */}
        <button
          type="button"
          aria-label="Select"
          onPointerDown={(e) => {
            e.stopPropagation();
            setIsCenterPressed(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            setIsCenterPressed(false);
          }}
          onPointerLeave={() => setIsCenterPressed(false)}
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic(hapticsEnabled, 14);
            onTickSound?.();
            onSelect();
          }}
          className={`glass-wheel-center relative z-10 ${centerClass} rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gp-accent)] transition-transform duration-150 ${
            isCenterPressed ? 'scale-[0.94]' : 'hover:scale-[1.015]'
          }`}
        />
      </div>
    </div>
  );
}
