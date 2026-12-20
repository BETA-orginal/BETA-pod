import React, { useMemo, useRef, useState } from 'react';
import { EdgeScriptMode, SensitivityLevel } from '../types/music';
import { getAlphabetForMode, triggerHaptic } from '../utils/text';

interface NiagaraEdgeScrollerProps {
  availableBuckets: Set<string>;
  scriptMode: EdgeScriptMode;
  sensitivity: SensitivityLevel;
  hapticsEnabled: boolean;
  onSelectLetter: (letter: string) => void;
  onChangeScriptMode?: (mode: EdgeScriptMode) => void;
  visible?: boolean;
}

/**
 * Niagara Launcher-inspired right-edge alphabetical navigation scrubber.
 * Supports touch/pointer drag, English A-Z, Persian آ-ی, and # buckets,
 * with a floating frosted-glass letter indicator bubble beside the finger.
 */
export function NiagaraEdgeScroller({
  availableBuckets,
  scriptMode,
  sensitivity,
  hapticsEnabled,
  onSelectLetter,
  visible = true,
}: NiagaraEdgeScrollerProps) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const lastLetterRef = useRef<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [activeLetter, setActiveLetter] = useState<string | null>(null);
  const [bubbleTopPct, setBubbleTopPct] = useState(50);

  const letters = useMemo(
    () => getAlphabetForMode(scriptMode, availableBuckets),
    [scriptMode, availableBuckets],
  );

  if (!visible || letters.length === 0) return null;

  const pickLetterAtY = (clientY: number) => {
    const rail = railRef.current;
    if (!rail) return;
    const rect = rail.getBoundingClientRect();
    const rawRatio = (clientY - rect.top) / Math.max(1, rect.height);
    const padFactor = sensitivity === 'high' ? 0.94 : sensitivity === 'low' ? 1.0 : 0.98;
    const clamped = Math.max(0, Math.min(1, 0.5 + (rawRatio - 0.5) * padFactor));
    const idx = Math.min(letters.length - 1, Math.max(0, Math.floor(clamped * letters.length)));
    const letter = letters[idx];

    setBubbleTopPct(Math.max(8, Math.min(92, clamped * 100)));
    setActiveLetter(letter);

    if (letter !== lastLetterRef.current) {
      lastLetterRef.current = letter;
      if (availableBuckets.has(letter)) {
        triggerHaptic(hapticsEnabled, 7);
        onSelectLetter(letter);
      } else {
        // Still jump to nearest available bucket after this letter
        for (let i = idx + 1; i < letters.length; i++) {
          if (availableBuckets.has(letters[i])) {
            triggerHaptic(hapticsEnabled, 4);
            onSelectLetter(letters[i]);
            return;
          }
        }
        for (let i = idx - 1; i >= 0; i--) {
          if (availableBuckets.has(letters[i])) {
            triggerHaptic(hapticsEnabled, 4);
            onSelectLetter(letters[i]);
            return;
          }
        }
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    lastLetterRef.current = null;
    pickLetterAtY(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.preventDefault();
    pickLetterAtY(e.clientY);
  };

  const handlePointerUp = () => {
    setDragging(false);
    lastLetterRef.current = null;
    window.setTimeout(() => {
      setActiveLetter(null);
    }, 180);
  };

  return (
    <div className="pointer-events-none absolute right-1 top-2 bottom-2 z-30 flex items-center">
      {/* Floating Glass Bubble Indicator */}
      {activeLetter && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute right-10 flex h-16 w-16 -translate-y-1/2 items-center justify-center rounded-2xl glass-device border border-[var(--gp-border-strong)] shadow-2xl transition-[top,opacity] duration-75"
          style={{ top: `${bubbleTopPct}%` }}
        >
          <span className="font-display text-3xl font-semibold text-[var(--gp-accent)]">
            {activeLetter}
          </span>
        </div>
      )}

      {/* Interactive Slim Vertical Rail */}
      <div
        ref={railRef}
        role="slider"
        aria-label="Alphabetical quick scroll"
        aria-valuetext={activeLetter ?? undefined}
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`pointer-events-auto touch-none select-none flex h-full w-6 flex-col items-center justify-between rounded-full py-1.5 transition-all duration-150 ${
          dragging
            ? 'bg-[var(--gp-surface-hover)] border border-[var(--gp-border-strong)] backdrop-blur-xl scale-x-110'
            : 'bg-transparent hover:bg-[var(--gp-surface-subtle)]'
        }`}
      >
        {letters.map((letter) => {
          const isAvailable = availableBuckets.has(letter);
          const isCurrent = activeLetter === letter;
          return (
            <span
              key={letter}
              className={`leading-none transition-all duration-100 ${
                letters.length > 28 ? 'text-[8px]' : 'text-[9.5px]'
              } ${
                isCurrent
                  ? 'font-bold text-[var(--gp-accent)] scale-125'
                  : isAvailable
                    ? 'font-semibold text-[var(--gp-text-secondary)]'
                    : 'font-normal text-[var(--gp-text-muted)] opacity-35'
              }`}
            >
              {letter}
            </span>
          );
        })}
      </div>
    </div>
  );
}
