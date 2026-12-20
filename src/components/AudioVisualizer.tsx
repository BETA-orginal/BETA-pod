import { useEffect, useRef } from 'react';
import { VisualizerMode } from '../types/music';
import { BeatDetector } from '../utils/beatDetector';

interface AudioVisualizerProps {
  analyser: AnalyserNode | null;
  mode: VisualizerMode;
  isPlaying: boolean;
  accentHex: string;
  compact?: boolean;
  className?: string;
}

function sampleSpectrum(freqData: Uint8Array, t: number): number {
  if (freqData.length === 0) return 0;
  // Slightly logarithmic distribution gives bass/kick real presence without squishing highs
  const curved = Math.pow(Math.max(0, Math.min(1, t)), 1.45);
  const idx = Math.min(freqData.length - 1, Math.floor(curved * (freqData.length * 0.78)));
  const prev = Math.max(0, idx - 1);
  const next = Math.min(freqData.length - 1, idx + 1);
  return (freqData[prev] * 0.22 + freqData[idx] * 0.56 + freqData[next] * 0.22) / 255;
}

export function AudioVisualizer({
  analyser,
  mode,
  isPlaying,
  accentHex,
  compact = false,
  className = '',
}: AudioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const beatRef = useRef(new BeatDetector());

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser ? analyser.frequencyBinCount : 128;
    const freqData = new Uint8Array(bufferLength);
    const waveData = new Uint8Array(bufferLength);
    const smoothed = new Float32Array(96);

    let rafId = 0;
    let phase = 0;
    let lastNow = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.08, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) {
        rafId = window.requestAnimationFrame(draw);
        return;
      }
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const w = rect.width;
      const h = rect.height;
      ctx.clearRect(0, 0, w, h);

      let hasSignal = false;
      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(waveData);
        for (let i = 0; i < freqData.length; i++) {
          if (freqData[i] > 3) {
            hasSignal = true;
            break;
          }
        }
      }

      const beat = beatRef.current.update(
        hasSignal ? freqData : null,
        analyser?.context?.sampleRate ?? 48000,
        analyser?.fftSize ?? 512,
        isPlaying && hasSignal,
        now,
        dt,
      );

      phase += isPlaying ? dt * (2.6 + beat.pulse * 2.2) : dt * 0.8;

      const smoothLerp = Math.min(1, dt * 18);

      if (mode === 'bars') {
        const count = compact ? 22 : 42;
        const gap = compact ? 3 : 4;
        const barWidth = Math.max(2, (w - gap * (count - 1)) / count);
        const grad = ctx.createLinearGradient(0, h, 0, 0);
        grad.addColorStop(0, `${accentHex}55`);
        grad.addColorStop(0.55, accentHex);
        grad.addColorStop(1, 'rgba(255,255,255,0.95)');

        for (let i = 0; i < count; i++) {
          // Symmetrical bass-centered energy feels much tighter on beats
          const sym = Math.abs(i - (count - 1) / 2) / ((count - 1) / 2);
          let raw = 0.06;
          if (hasSignal) {
            raw = sampleSpectrum(freqData, sym);
            raw = Math.min(1, raw * 0.92 + beat.pulse * (1 - sym * 0.55) * 0.36);
          } else if (isPlaying) {
            raw = 0.14 + 0.18 * Math.abs(Math.sin(phase * 1.4 + i * 0.34));
          } else {
            raw = 0.06 + 0.03 * Math.sin(phase + i * 0.35);
          }
          const target = Math.max(0.06, raw);
          smoothed[i] = target > smoothed[i] ? target : smoothed[i] + (target - smoothed[i]) * smoothLerp;

          const barH = Math.max(3, smoothed[i] * (h - 4));
          const x = i * (barWidth + gap);
          const y = h - barH;
          const radius = Math.min(barWidth / 2, 4);

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, barH, [radius, radius, 1, 1]);
          ctx.fill();
        }
      } else if (mode === 'waveform') {
        const samples = compact ? 48 : 96;
        const midY = h / 2;
        const ampScale = h * (0.36 + beat.pulse * 0.14);

        // Soft glow fill under wave
        ctx.beginPath();
        ctx.moveTo(0, midY);
        for (let i = 0; i <= samples; i++) {
          const x = (i / samples) * w;
          let v = 0;
          if (hasSignal) {
            const idx = Math.floor((i / samples) * (waveData.length - 1));
            v = ((waveData[idx] - 128) / 128) * (1 + beat.pulse * 0.45);
          } else if (isPlaying) {
            v =
              Math.sin(phase * 2.1 + i * 0.18) * 0.28 +
              Math.sin(phase * 1.3 - i * 0.09) * 0.14;
          } else {
            v = Math.sin(phase + i * 0.14) * 0.07;
          }
          const envelope = Math.sin((i / samples) * Math.PI);
          const y = midY + v * ampScale * (0.25 + 0.75 * envelope);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, midY);
        ctx.closePath();

        const areaGrad = ctx.createLinearGradient(0, 0, 0, h);
        areaGrad.addColorStop(0, `${accentHex}${beat.pulse > 0.35 ? '66' : '44'}`);
        areaGrad.addColorStop(0.5, `${accentHex}14`);
        areaGrad.addColorStop(1, `${accentHex}${beat.pulse > 0.35 ? '66' : '44'}`);
        ctx.fillStyle = areaGrad;
        ctx.fill();

        // Crisp stroke line
        ctx.beginPath();
        for (let i = 0; i <= samples; i++) {
          const x = (i / samples) * w;
          let v = 0;
          if (hasSignal) {
            const idx = Math.floor((i / samples) * (waveData.length - 1));
            v = ((waveData[idx] - 128) / 128) * (1 + beat.pulse * 0.45);
          } else if (isPlaying) {
            v =
              Math.sin(phase * 2.1 + i * 0.18) * 0.28 +
              Math.sin(phase * 1.3 - i * 0.09) * 0.14;
          } else {
            v = Math.sin(phase + i * 0.14) * 0.07;
          }
          const envelope = Math.sin((i / samples) * Math.PI);
          const y = midY + v * ampScale * (0.25 + 0.75 * envelope);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = accentHex;
        ctx.lineWidth = (compact ? 1.8 : 2.3) + beat.pulse * 1.2;
        ctx.lineCap = 'round';
        ctx.stroke();
      } else if (mode === 'neon') {
        // Dual-mirrored glowing neon bars reacting tightly to kicks
        const count = compact ? 28 : 48;
        const gap = compact ? 2.5 : 3.5;
        const barWidth = Math.max(2, (w - gap * (count - 1)) / count);
        const midY = h / 2;
        const maxHalf = Math.max(4, h * 0.46);

        ctx.save();
        ctx.shadowBlur = (compact ? 8 : 14) + beat.pulse * 14;
        ctx.shadowColor = accentHex;

        for (let i = 0; i < count; i++) {
          const distFromCenter = Math.abs(i - (count - 1) / 2) / ((count - 1) / 2);
          let raw = 0.07;
          if (hasSignal) {
            raw = sampleSpectrum(freqData, distFromCenter);
            raw = Math.min(1, raw * 0.9 + beat.pulse * (1 - distFromCenter * 0.6) * 0.42);
          } else if (isPlaying) {
            raw = 0.2 + 0.26 * Math.abs(Math.sin(phase * 1.9 + i * 0.28));
          } else {
            raw = 0.07 + 0.03 * Math.sin(phase + i * 0.3);
          }
          const target = Math.max(0.06, raw);
          smoothed[i] = target > smoothed[i] ? target : smoothed[i] + (target - smoothed[i]) * smoothLerp;

          const halfH = Math.max(2, smoothed[i] * maxHalf);
          const x = i * (barWidth + gap);
          const grad = ctx.createLinearGradient(0, midY - halfH, 0, midY + halfH);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.28, accentHex);
          grad.addColorStop(0.5, `${accentHex}ee`);
          grad.addColorStop(0.72, accentHex);
          grad.addColorStop(1, '#ffffff');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(x, midY - halfH, barWidth, halfH * 2, barWidth / 2);
          ctx.fill();
        }
        ctx.restore();
      } else {
        // Circular radial audio spectrum pulsing with the beat
        const cx = w / 2;
        const cy = h / 2;
        const minDim = Math.min(w, h);
        const isWideSlot = w > h * 2.1;
        const baseR = Math.max(4, minDim * (isWideSlot ? 0.28 : 0.25) + beat.pulse * (isWideSlot ? 2.2 : minDim * 0.05));
        const maxExt = minDim * (isWideSlot ? 0.19 : 0.24);
        const count = compact ? 36 : 64;

        const innerR = Math.max(1, baseR - 2.5);
        ctx.beginPath();
        ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
        ctx.strokeStyle = `${accentHex}${beat.pulse > 0.35 ? 'b3' : '55'}`;
        ctx.lineWidth = 1.25 + beat.pulse * 1.1;
        ctx.stroke();

        // Crisp center dot pulsing on beat kicks
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1.8, innerR * (0.28 + beat.pulse * 0.16)), 0, Math.PI * 2);
        ctx.fillStyle = `${accentHex}${beat.pulse > 0.35 ? 'cc' : '66'}`;
        ctx.fill();

        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
          const mirrorIdx = i < count / 2 ? i : count - i;
          const t = mirrorIdx / (count / 2);
          let raw = 0.07;
          if (hasSignal) {
            raw = sampleSpectrum(freqData, t);
            raw = Math.min(1, raw * 0.88 + beat.pulse * 0.38);
          } else if (isPlaying) {
            raw = 0.18 + 0.22 * Math.abs(Math.sin(phase * 1.7 + mirrorIdx * 0.3));
          } else {
            raw = 0.07 + 0.03 * Math.sin(phase + i * 0.28);
          }
          const target = Math.max(0.06, raw);
          smoothed[i] = target > smoothed[i] ? target : smoothed[i] + (target - smoothed[i]) * smoothLerp;

          const len = 2 + smoothed[i] * maxExt;
          const x1 = cx + Math.cos(angle) * baseR;
          const y1 = cy + Math.sin(angle) * baseR;
          const x2 = cx + Math.cos(angle) * (baseR + len);
          const y2 = cy + Math.sin(angle) * (baseR + len);

          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = i % 2 === 0 ? accentHex : 'rgba(226, 232, 240, 0.8)';
          ctx.lineWidth = compact ? 1.6 : 2.2;
          ctx.lineCap = 'round';
          ctx.stroke();
        }

        // In wide compact strips, extend symmetrical beat-synced wing bars outside the central ring
        if (isWideSlot) {
          const wingGap = compact ? 3 : 4;
          const wingStart = baseR + maxExt + 8;
          const availW = Math.max(0, cx - wingStart - 4);
          const wingCount = Math.min(14, Math.floor(availW / 5));
          const barW = wingCount > 0 ? Math.max(2, (availW - wingGap * (wingCount - 1)) / wingCount) : 0;
          for (let j = 0; j < wingCount; j++) {
            const t = (j + 1) / Math.max(1, wingCount);
            let raw = 0.06;
            if (hasSignal) {
              raw = Math.min(1, sampleSpectrum(freqData, t * 0.85) * 0.85 + beat.pulse * (1 - t * 0.65) * 0.36);
            } else if (isPlaying) {
              raw = 0.12 + 0.18 * Math.abs(Math.sin(phase * 1.6 + j * 0.45));
            }
            const sIdx = 64 + j;
            const prev = smoothed[sIdx] ?? 0;
            smoothed[sIdx] = raw > prev ? raw : prev + (raw - prev) * smoothLerp;
            const halfLen = Math.max(2, smoothed[sIdx] * (h * 0.34) * (1 - t * 0.35));
            const rightX = cx + wingStart + j * (barW + wingGap);
            const leftX = cx - wingStart - barW - j * (barW + wingGap);
            ctx.fillStyle = accentHex;
            ctx.globalAlpha = Math.max(0.28, (0.85 - t * 0.45) + beat.pulse * 0.18);
            ctx.beginPath();
            ctx.roundRect(rightX, cy - halfLen, barW, halfLen * 2, barW / 2);
            ctx.roundRect(leftX, cy - halfLen, barW, halfLen * 2, barW / 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [analyser, mode, isPlaying, accentHex, compact]);

  return (
    <canvas
      ref={canvasRef}
      className={`block w-full ${className}`}
      aria-label={`Audio visualizer (${mode})`}
    />
  );
}
