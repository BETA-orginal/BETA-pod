import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Square,
  Video,
  X,
} from 'lucide-react';
import {
  AppSettings,
  COVER_ANIMATIONS,
  CoverAnimation,
  CoverSticker,
  RECORDER_TEMPLATES,
  RecorderTemplate,
  Track,
  VISUALIZER_MODES,
  VisualizerMode,
} from '../types/music';
import { formatDuration, isRtlText } from '../utils/text';
import { BeatDetector, type BeatFrame } from '../utils/beatDetector';

interface VideoRecorderModalProps {
  open: boolean;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  analyser: AnalyserNode | null;
  visualizerMode?: VisualizerMode;
  accentHex: string;
  settings: AppSettings;
  getAudioStream: () => MediaStream | null;
  onPlayPause: () => void;
  onSeek: (seconds: number) => void;
  onStartFromBeginning: (track: Track) => Promise<void>;
  onEditLyrics: (track: Track) => void;
  onClose: () => void;
}

type AspectPreset = '16:9' | '9:16';

const LRC_LINE_RE = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;

interface ParsedLyricLine {
  time: number | null;
  text: string;
}

function parseLyrics(raw: string): { isSynced: boolean; lines: ParsedLyricLine[] } {
  const rows = raw.split(/\r?\n/);
  let syncedCount = 0;
  const lines: ParsedLyricLine[] = rows
    .map((row) => {
      const match = row.trim().match(LRC_LINE_RE);
      if (match) {
        syncedCount += 1;
        const mins = Number(match[1]);
        const secs = Number(match[2]);
        const ms = match[3] ? Number(match[3].padEnd(3, '0')) / 1000 : 0;
        return { time: mins * 60 + secs + ms, text: match[4].trim() };
      }
      return { time: null, text: row.trim() };
    })
    .filter((l) => l.text.length > 0);
  return { isSynced: syncedCount > 0, lines };
}

function pickBestMimeType(fps: 30 | 60): { mimeType: string; ext: 'mp4' | 'webm' } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', ext: 'webm' };
  }
  const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> =
    fps === 60
      ? [
          { mime: 'video/mp4;codecs=avc1.640028,mp4a.40.2', ext: 'mp4' },
          { mime: 'video/mp4;codecs=avc1.4D4020,mp4a.40.2', ext: 'mp4' },
          { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
          { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
          { mime: 'video/mp4', ext: 'mp4' },
          { mime: 'video/webm', ext: 'webm' },
        ]
      : [
          { mime: 'video/mp4;codecs=avc1.4D4020,mp4a.40.2', ext: 'mp4' },
          { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
          { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
          { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
          { mime: 'video/mp4', ext: 'mp4' },
          { mime: 'video/webm', ext: 'webm' },
        ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mime)) {
        return { mimeType: c.mime, ext: c.ext };
      }
    } catch {
      // Skip unsupported mime query
    }
  }
  return { mimeType: '', ext: 'webm' };
}

function sampleSpectrum(freqData: Uint8Array, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  // Logarithmic curve gives bass/mids richer resolution across visualizers
  const usableMax = Math.max(4, Math.floor(freqData.length * 0.72));
  const idx = Math.min(freqData.length - 1, Math.floor(Math.pow(clamped, 1.45) * usableMax));
  const prev = Math.max(0, idx - 1);
  const next = Math.min(freqData.length - 1, idx + 1);
  return (freqData[prev] * 0.25 + freqData[idx] * 0.5 + freqData[next] * 0.25) / 255;
}

/**
 * Sample an evenly-spaced point and outward unit normal along a rounded rectangle
 * centered at (0, 0) starting at top-center and progressing clockwise.
 */
function sampleRoundedRectPoint(
  fraction: number,
  halfW: number,
  halfH: number,
  cornerRadius: number,
): { x: number; y: number; nx: number; ny: number } {
  const r = Math.max(0, Math.min(cornerRadius, halfW, halfH));
  const straightW = Math.max(0, (halfW - r) * 2);
  const straightH = Math.max(0, (halfH - r) * 2);
  const arcLen = (Math.PI / 2) * r;
  const totalLen = 2 * straightW + 2 * straightH + 4 * arcLen;
  if (totalLen <= 0.001) return { x: 0, y: -halfH, nx: 0, ny: -1 };

  let s = (((fraction % 1) + 1) % 1) * totalLen;
  const halfStraightW = straightW / 2;

  // 1. Top-right straight edge (top-center -> top-right arc start)
  if (s <= halfStraightW) {
    return { x: s, y: -halfH, nx: 0, ny: -1 };
  }
  s -= halfStraightW;

  // 2. Top-right corner arc (-PI/2 -> 0)
  if (s <= arcLen) {
    const a = -Math.PI / 2 + (r > 0 ? s / r : 0);
    return { x: halfW - r + Math.cos(a) * r, y: -halfH + r + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
  }
  s -= arcLen;

  // 3. Right straight edge
  if (s <= straightH) {
    return { x: halfW, y: -halfH + r + s, nx: 1, ny: 0 };
  }
  s -= straightH;

  // 4. Bottom-right corner arc (0 -> PI/2)
  if (s <= arcLen) {
    const a = r > 0 ? s / r : 0;
    return { x: halfW - r + Math.cos(a) * r, y: halfH - r + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
  }
  s -= arcLen;

  // 5. Bottom straight edge
  if (s <= straightW) {
    return { x: halfW - r - s, y: halfH, nx: 0, ny: 1 };
  }
  s -= straightW;

  // 6. Bottom-left corner arc (PI/2 -> PI)
  if (s <= arcLen) {
    const a = Math.PI / 2 + (r > 0 ? s / r : 0);
    return { x: -halfW + r + Math.cos(a) * r, y: halfH - r + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
  }
  s -= arcLen;

  // 7. Left straight edge
  if (s <= straightH) {
    return { x: -halfW, y: halfH - r - s, nx: -1, ny: 0 };
  }
  s -= straightH;

  // 8. Top-left corner arc (PI -> 3*PI/2)
  if (s <= arcLen) {
    const a = Math.PI + (r > 0 ? s / r : 0);
    return { x: -halfW + r + Math.cos(a) * r, y: -halfH + r + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
  }
  s -= arcLen;

  // 9. Top-left straight edge back to top-center
  return { x: -halfW + r + s, y: -halfH, nx: 0, ny: -1 };
}

function drawRadialPerimeter(
  ctx: CanvasRenderingContext2D,
  opts: {
    cx: number;
    cy: number;
    isCircle: boolean;
    w: number;
    h: number;
    cornerRadius: number;
    rotation: number;
    scale: number;
    gap: number;
    bins: Uint8Array | null;
    beat: BeatFrame;
    accent: string;
    now: number;
    dt: number;
    isPlaying: boolean;
    smoothed: Float32Array;
  },
) {
  const {
    cx,
    cy,
    isCircle,
    w,
    h,
    cornerRadius,
    rotation,
    scale,
    gap,
    bins,
    beat,
    accent,
    now,
    dt,
    isPlaying,
    smoothed,
  } = opts;
  const rays = 64;
  const halfW = w / 2 + gap;
  const halfH = h / 2 + gap;
  const rCorner = isCircle ? halfW : cornerRadius + gap;
  const attack = Math.min(1, dt * 28);
  const decay = Math.min(1, dt * 11);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  if (rotation !== 0) {
    ctx.rotate(rotation);
  }

  // Soft beat-reactive perimeter halo ring
  ctx.save();
  if (isCircle) {
    ctx.beginPath();
    ctx.arc(0, 0, halfW, 0, Math.PI * 2);
  } else {
    traceRoundedRect(ctx, -halfW, -halfH, halfW * 2, halfH * 2, rCorner);
  }
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.22 + beat.pulse * 0.42;
  ctx.lineWidth = 2 + beat.pulse * 2.2;
  ctx.stroke();
  ctx.restore();

  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';

  for (let i = 0; i < rays; i += 1) {
    const mirror = i < rays / 2 ? i : rays - i;
    const t = mirror / (rays / 2);
    const target = bins
      ? sampleSpectrum(bins, t)
      : isPlaying
        ? 0.22 + 0.34 * Math.abs(Math.sin(now / 240 + mirror * 0.32))
        : 0.05;

    const prev = smoothed[i] ?? 0;
    const next = target > prev ? prev + (target - prev) * attack : prev + (target - prev) * decay;
    smoothed[i] = next;

    const beatBoost = beat.pulse * (0.45 + 0.55 * (1 - t)) * 13;
    const len = 4 + next * 28 + beatBoost;

    let x0: number;
    let y0: number;
    let nx: number;
    let ny: number;

    if (isCircle) {
      const angle = (i / rays) * Math.PI * 2 - Math.PI / 2;
      nx = Math.cos(angle);
      ny = Math.sin(angle);
      x0 = nx * halfW;
      y0 = ny * halfW;
    } else {
      const pt = sampleRoundedRectPoint(i / rays, halfW, halfH, rCorner);
      x0 = pt.x;
      y0 = pt.y;
      nx = pt.nx;
      ny = pt.ny;
    }

    ctx.strokeStyle = i % 2 === 0 ? accent : 'rgba(255,255,255,0.72)';
    ctx.globalAlpha = Math.min(1, 0.52 + next * 0.48 + beat.pulse * 0.2);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + nx * len, y0 + ny * len);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  ctx.restore();
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function traceCoverShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  shape: AppSettings['coverShape'],
) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  const r = size / 2;
  if (shape === 'square') {
    ctx.beginPath();
    ctx.rect(x, y, size, size);
    ctx.closePath();
  } else if (shape === 'circle') {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
  } else if (shape === 'squircle') {
    traceRoundedRect(ctx, x, y, size, size, size * 0.28);
  } else if (shape === 'arch') {
    ctx.beginPath();
    ctx.arc(cx, y + r, r, Math.PI, 0, false);
    ctx.lineTo(x + size, y + size - size * 0.08);
    ctx.quadraticCurveTo(x + size, y + size, x + size - size * 0.08, y + size);
    ctx.lineTo(x + size * 0.08, y + size);
    ctx.quadraticCurveTo(x, y + size, x, y + size - size * 0.08);
    ctx.closePath();
  } else if (shape === 'hexagon') {
    ctx.beginPath();
    ctx.moveTo(x + size * 0.25, y + size * 0.04);
    ctx.lineTo(x + size * 0.75, y + size * 0.04);
    ctx.lineTo(x + size * 0.98, cy);
    ctx.lineTo(x + size * 0.75, y + size * 0.96);
    ctx.lineTo(x + size * 0.25, y + size * 0.96);
    ctx.lineTo(x + size * 0.02, cy);
    ctx.closePath();
  } else {
    traceRoundedRect(ctx, x, y, size, size, size * 0.1);
  }
}

function drawCoverImageFit(
  ctx: CanvasRenderingContext2D,
  media: HTMLImageElement | HTMLVideoElement,
  dx: number,
  dy: number,
  dSize: number,
) {
  const sw =
    media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
  const sh =
    media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
  if (!sw || !sh) return;
  const scale = Math.max(dSize / sw, dSize / sh);
  const cropW = dSize / scale;
  const cropH = dSize / scale;
  const sx = (sw - cropW) / 2;
  const sy = (sh - cropH) / 2;
  ctx.drawImage(media, sx, sy, cropW, cropH, dx, dy, dSize, dSize);
}

function drawPinkBowOnCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale = 1,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(0.24);
  ctx.scale(scale, scale);

  // Drop shadow
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;

  // Ribbon tails
  ctx.fillStyle = '#e8689f';
  ctx.beginPath();
  ctx.moveTo(-4, 4);
  ctx.quadraticCurveTo(-18, 22, -26, 36);
  ctx.lineTo(-14, 34);
  ctx.lineTo(-10, 40);
  ctx.quadraticCurveTo(-4, 24, 0, 8);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(4, 4);
  ctx.quadraticCurveTo(18, 22, 26, 36);
  ctx.lineTo(14, 34);
  ctx.lineTo(10, 40);
  ctx.quadraticCurveTo(4, 24, 0, 8);
  ctx.closePath();
  ctx.fill();

  // Left & right satin loops
  const gradL = ctx.createRadialGradient(-18, -6, 2, -16, -2, 24);
  gradL.addColorStop(0, '#ffd3e6');
  gradL.addColorStop(0.55, '#f27ab0');
  gradL.addColorStop(1, '#c9437e');
  ctx.fillStyle = gradL;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-16, -22, -38, -14, -36, 4);
  ctx.bezierCurveTo(-34, 18, -14, 14, 0, 4);
  ctx.closePath();
  ctx.fill();

  const gradR = ctx.createRadialGradient(18, -6, 2, 16, -2, 24);
  gradR.addColorStop(0, '#ffd3e6');
  gradR.addColorStop(0.55, '#f27ab0');
  gradR.addColorStop(1, '#c9437e');
  ctx.fillStyle = gradR;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(16, -22, 38, -14, 36, 4);
  ctx.bezierCurveTo(34, 18, 14, 14, 0, 4);
  ctx.closePath();
  ctx.fill();

  // Center knot
  ctx.fillStyle = '#d94d89';
  ctx.beginPath();
  ctx.ellipse(0, 1, 7.5, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 224, 238, 0.7)';
  ctx.beginPath();
  ctx.ellipse(-2, -1, 3, 2, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCoverStickerOnCanvas(
  ctx: CanvasRenderingContext2D,
  sticker: CoverSticker,
  cx: number,
  cy: number,
  scale = 1,
  accent = '#83BFFF',
) {
  if (!sticker || sticker === 'none') return;
  if (sticker === 'bow') {
    drawPinkBowOnCanvas(ctx, cx, cy, scale);
    return;
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;

  if (sticker === 'heart') {
    const g = ctx.createLinearGradient(-20, -20, 20, 20);
    g.addColorStop(0, '#fda4af');
    g.addColorStop(0.5, '#fb7185');
    g.addColorStop(1, '#e11d48');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 18);
    ctx.bezierCurveTo(-24, 2, -24, -20, -10, -20);
    ctx.bezierCurveTo(-3, -20, 0, -13, 0, -11);
    ctx.bezierCurveTo(0, -13, 3, -20, 10, -20);
    ctx.bezierCurveTo(24, -20, 24, 2, 0, 18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (sticker === 'star') {
    const g = ctx.createLinearGradient(0, -22, 0, 22);
    g.addColorStop(0, '#fef08a');
    g.addColorStop(0.55, '#fbbf24');
    g.addColorStop(1, '#d97706');
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? 22 : 10;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else {
    // Mini vinyl tag
    ctx.fillStyle = '#111318';
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0a0c10';
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCassetteTape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angle: number,
  accent: string,
  title: string,
  artist: string,
  pct: number,
  coverMedia: HTMLImageElement | HTMLVideoElement | null,
  bodyFont: string,
) {
  ctx.save();
  ctx.translate(cx, cy);
  const x = -w / 2;
  const y = -h / 2;

  // Outer cassette shell shadow + body
  ctx.shadowColor = 'rgba(0,0,0,0.68)';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 16;
  const shellGrad = ctx.createLinearGradient(x, y, x, y + h);
  shellGrad.addColorStop(0, '#2a2f3a');
  shellGrad.addColorStop(0.5, '#171a21');
  shellGrad.addColorStop(1, '#0e1015');
  ctx.fillStyle = shellGrad;
  traceRoundedRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, x, y, w, h, 22);
  ctx.stroke();

  // Inner label sticker
  const lx = x + w * 0.06;
  const ly = y + h * 0.09;
  const lw = w * 0.88;
  const lh = h * 0.64;
  ctx.save();
  traceRoundedRect(ctx, lx, ly, lw, lh, 14);
  ctx.clip();
  if (coverMedia) {
    ctx.globalAlpha = 0.28;
    drawCoverImageFit(ctx, coverMedia, lx, ly - (lw - lh) / 2, lw);
    ctx.globalAlpha = 1;
  }
  const labelGrad = ctx.createLinearGradient(lx, ly, lx + lw, ly + lh);
  labelGrad.addColorStop(0, `${accent}55`);
  labelGrad.addColorStop(0.5, 'rgba(15,18,24,0.82)');
  labelGrad.addColorStop(1, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = labelGrad;
  ctx.fillRect(lx, ly, lw, lh);

  // Classic cassette color stripes
  ctx.fillStyle = accent;
  ctx.fillRect(lx, ly + lh * 0.78, lw, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(lx, ly + lh * 0.85, lw, 3);
  ctx.restore();

  // Label top text
  ctx.direction = isRtlText(title) ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(h * 0.088)}px ${bodyFont}`;
  const shortT = title.length > 26 ? `${title.slice(0, 24)}…` : title;
  ctx.fillText(shortT, 0, ly + lh * 0.2, lw - 24);
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = `500 ${Math.round(h * 0.056)}px ${bodyFont}`;
  ctx.fillText(artist, 0, ly + lh * 0.34, lw - 24);

  // Center dark tape window
  const ww = lw * 0.68;
  const wh = lh * 0.38;
  const wy = ly + lh * 0.43;
  ctx.fillStyle = '#090b0f';
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 1.5;
  traceRoundedRect(ctx, -ww / 2, wy, ww, wh, wh * 0.22);
  ctx.fill();
  ctx.stroke();

  // Reels inside window (left shrinks, right grows slightly with pct)
  const reelR = wh * 0.36;
  const leftX = -ww * 0.28;
  const rightX = ww * 0.28;
  const reelY = wy + wh / 2;

  const drawReel = (rx: number, tapeScale: number) => {
    ctx.save();
    ctx.translate(rx, reelY);
    // Magnetic tape spool ring
    ctx.fillStyle = '#1f1613';
    ctx.beginPath();
    ctx.arc(0, 0, reelR * (1 + tapeScale * 0.52), 0, Math.PI * 2);
    ctx.fill();
    // Hub rotating
    ctx.rotate(angle);
    ctx.fillStyle = '#e5e9f0';
    ctx.beginPath();
    ctx.arc(0, 0, reelR * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b0d12';
    ctx.beginPath();
    ctx.arc(0, 0, reelR * 0.42, 0, Math.PI * 2);
    ctx.fill();
    // 6 teeth
    ctx.fillStyle = '#0b0d12';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.fillRect(-2.2, -reelR * 0.94, 4.4, reelR * 0.36);
      ctx.restore();
    }
    ctx.restore();
  };

  drawReel(leftX, Math.max(0.05, 1 - pct));
  drawReel(rightX, Math.max(0.05, pct));

  // Bottom trapezoidal tape head bay
  const trapW = w * 0.58;
  const trapH = h * 0.16;
  const trapY = y + h - trapH - 2;
  ctx.fillStyle = '#0c0e13';
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-trapW * 0.5, trapY + trapH);
  ctx.lineTo(-trapW * 0.4, trapY);
  ctx.lineTo(trapW * 0.4, trapY);
  ctx.lineTo(trapW * 0.5, trapY + trapH);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Four corner screws
  const screwOffsets = [
    [x + 18, y + 18],
    [x + w - 18, y + 18],
    [x + 18, y + h - 18],
    [x + w - 18, y + h - 18],
  ];
  for (const [sx, sy] of screwOffsets) {
    ctx.fillStyle = '#5a6270';
    ctx.beginPath();
    ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const result: string[] = [];
  let line = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const test = `${line} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      result.push(line);
      line = words[i];
      if (result.length >= maxLines - 1) {
        const rest = words.slice(i).join(' ');
        result.push(rest.length > 48 ? `${rest.slice(0, 45)}…` : rest);
        return result;
      }
    }
  }
  result.push(line);
  return result;
}

export function VideoRecorderModal({
  open,
  track,
  isPlaying,
  currentTime,
  duration,
  analyser,
  visualizerMode = 'bars',
  accentHex,
  settings,
  getAudioStream,
  onPlayPause,
  onSeek,
  onStartFromBeginning,
  onEditLyrics,
  onClose,
}: VideoRecorderModalProps) {
  const isFa = settings.language === 'fa';
  const [aspect, setAspect] = useState<AspectPreset>('16:9');
  const [fps, setFps] = useState<30 | 60>(30);
  const [template, setTemplate] = useState<RecorderTemplate>('modern');
  const [recVizMode, setRecVizMode] = useState<VisualizerMode>(visualizerMode);
  const [recCoverShape, setRecCoverShape] = useState<'circle' | 'square'>(() =>
    settings.coverShape === 'circle' || settings.coverAnimation === 'gramophone'
      ? 'circle'
      : 'square',
  );
  const [recAnimation, setRecAnimation] = useState<CoverAnimation>(
    () => settings.coverAnimation || 'gramophone',
  );
  const [showLyrics, setShowLyrics] = useState(true);
  const [restartOnRecord, setRestartOnRecord] = useState(true);
  const [autoSave, setAutoSave] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedRecSec, setElapsedRecSec] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedExt, setRecordedExt] = useState<'mp4' | 'webm'>('webm');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [canShareFile, setCanShareFile] = useState(false);
  const [recorderError, setRecorderError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setRecCoverShape(
      settings.coverShape === 'circle' || settings.coverAnimation === 'gramophone'
        ? 'circle'
        : 'square',
    );
    setRecAnimation(settings.coverAnimation || 'gramophone');
    setRecVizMode(visualizerMode);
  }, [open, settings.coverShape, settings.coverAnimation, visualizerMode]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const coverImgRef = useRef<HTMLImageElement | null>(null);
  const appIconImgRef = useRef<HTMLImageElement | null>(null);
  const coverVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordedBlobRef = useRef<Blob | null>(null);
  const recordedMimeRef = useRef<string>('video/webm');
  const recordedFileNameRef = useRef<string>('BETA_POD_video.webm');
  const autoSaveRef = useRef<boolean>(autoSave);
  useEffect(() => {
    autoSaveRef.current = autoSave;
  }, [autoSave]);
  const recTimerRef = useRef<number | null>(null);
  const recStartRef = useRef<number>(0);
  const spinAngleRef = useRef<number>(0);
  const tonearmAngleRef = useRef<number>(-0.28);
  const smoothLyricPosRef = useRef<number>(0);
  const lastFrameRef = useRef<number>(performance.now());
  const freqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const beatRef = useRef<BeatDetector>(new BeatDetector());
  const smoothedBarsRef = useRef<Float32Array>(new Float32Array(72));
  const smoothedRaysRef = useRef<Float32Array>(new Float32Array(72));
  const bgCacheCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgCacheKeyRef = useRef<string>('');
  const bgCacheUpdatedAtRef = useRef<number>(0);
  const cachedFontsRef = useRef<{ display: string; body: string }>({
    display: '"Outfit", "Vazirmatn", sans-serif',
    body: '"Manrope", "Vazirmatn", sans-serif',
  });
  const framePumpTimerRef = useRef<number | null>(null);
  const framePumpActiveRef = useRef<boolean>(false);
  const activeVideoTrackRef = useRef<(MediaStreamTrack & { requestFrame?: () => void }) | null>(null);
  const drawFrameRef = useRef<((now: number) => void) | null>(null);

  // Latest reactive props stored in ref for smooth 30/60 FPS canvas rendering
  const liveRef = useRef({
    track,
    isPlaying,
    currentTime,
    duration,
    analyser,
    accentHex,
    settings,
    aspect,
    template,
    recVizMode,
    recCoverShape,
    recAnimation,
    showLyrics,
    isRecording,
  });

  useEffect(() => {
    liveRef.current = {
      track,
      isPlaying,
      currentTime,
      duration,
      analyser,
      accentHex,
      settings,
      aspect,
      template,
      recVizMode,
      recCoverShape,
      recAnimation,
      showLyrics,
      isRecording,
    };
  }, [
    track,
    isPlaying,
    currentTime,
    duration,
    analyser,
    accentHex,
    settings,
    aspect,
    template,
    recVizMode,
    recCoverShape,
    recAnimation,
    showLyrics,
    isRecording,
  ]);

  const parsedLyrics = useMemo(
    () => (track?.lyrics?.trim() ? parseLyrics(track.lyrics) : null),
    [track?.lyrics],
  );
  const parsedLyricsRef = useRef(parsedLyrics);
  useEffect(() => {
    parsedLyricsRef.current = parsedLyrics;
  }, [parsedLyrics]);

  const width = aspect === '16:9' ? 1280 : 720;
  const height = aspect === '16:9' ? 720 : 1280;

  // Cache computed font families when modal opens or font changes (avoids per-frame style reflow)
  useEffect(() => {
    if (!open) return;
    const computed = getComputedStyle(document.documentElement);
    cachedFontsRef.current = {
      display:
        computed.getPropertyValue('--font-display').trim() || '"Outfit", "Vazirmatn", sans-serif',
      body:
        computed.getPropertyValue('--font-body').trim() || '"Manrope", "Vazirmatn", sans-serif',
    };
  }, [open, settings.fontFamily]);

  // Load app icon once for canvas branding watermark
  useEffect(() => {
    if (!open) return;
    const icon = new Image();
    icon.crossOrigin = 'anonymous';
    icon.src = '/app-icon.png';
    icon.onload = () => {
      appIconImgRef.current = icon;
    };
  }, [open]);

  // Load active track cover image for canvas
  useEffect(() => {
    if (!open || !track?.artwork) {
      coverImgRef.current = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = track.artwork;
    img.onload = () => {
      coverImgRef.current = img;
    };
    img.onerror = () => {
      coverImgRef.current = null;
    };
  }, [open, track?.artwork]);

  // Load muted looping video cover if track has one
  useEffect(() => {
    if (!open || !track?.videoUrl) {
      if (coverVideoRef.current) {
        coverVideoRef.current.pause();
        coverVideoRef.current = null;
      }
      return;
    }
    const vid = document.createElement('video');
    vid.src = track.videoUrl;
    vid.muted = true;
    vid.loop = true;
    vid.playsInline = true;
    vid.crossOrigin = 'anonymous';
    void vid.play().catch(() => {});
    coverVideoRef.current = vid;
    return () => {
      vid.pause();
      vid.src = '';
    };
  }, [open, track?.videoUrl]);

  // Cleanup recorded blob URL when unmounting or replacing
  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const stopFramePump = useCallback(() => {
    framePumpActiveRef.current = false;
    if (framePumpTimerRef.current !== null) {
      window.clearTimeout(framePumpTimerRef.current);
      framePumpTimerRef.current = null;
    }
    activeVideoTrackRef.current = null;
  }, []);

  const stopRecording = useCallback(() => {
    stopFramePump();
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') {
      try {
        mr.requestData();
      } catch {
        // Ignore if browser does not accept requestData before stop
      }
      try {
        mr.stop();
      } catch {
        // Ignore stop race
      }
    }
    setIsRecording(false);
  }, [stopFramePump]);

  const triggerDownload = useCallback((url: string, fileName: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      document.body.removeChild(a);
    }, 300);
  }, []);

  // Stop recording if modal closes
  useEffect(() => {
    if (!open) {
      stopRecording();
      setRecorderError(null);
      setSavedNotice(null);
    }
  }, [open, stopRecording]);

  const handleStartRecording = useCallback(async () => {
    setRecorderError(null);
    setSavedNotice(null);
    setCanShareFile(false);
    if (!track || !canvasRef.current) return;
    if (typeof MediaRecorder === 'undefined' || !('captureStream' in canvasRef.current)) {
      setRecorderError(
        isFa
          ? 'مرورگر شما از ضبط ویدیو پشتیبانی نمی‌کند. لطفاً از Chrome یا Edge استفاده کنید.'
          : 'Your browser does not support video recording. Please use Chrome or Edge.',
      );
      return;
    }

    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    recordedBlobRef.current = null;

    try {
      stopFramePump();
      beatRef.current.reset();

      if (restartOnRecord) {
        await onStartFromBeginning(track);
      } else if (!isPlaying) {
        onPlayPause();
      }

      // Wait two animation frames so canvas definitely holds a fresh frame 0
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );

      const canvasEl = canvasRef.current;
      if (!canvasEl) return;

      // Prefer manual frame pump via captureStream(0) + requestFrame() for true 30 Hz / 60 Hz pacing
      let canvasStream = canvasEl.captureStream(0);
      let videoTrack = canvasStream.getVideoTracks()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined;
      const supportsManualFrame = typeof videoTrack?.requestFrame === 'function';

      if (!supportsManualFrame) {
        canvasStream.getTracks().forEach((t) => t.stop());
        canvasStream = canvasEl.captureStream(fps);
        videoTrack = canvasStream.getVideoTracks()[0] as
          | (MediaStreamTrack & { requestFrame?: () => void })
          | undefined;
      }

      const audioStream = getAudioStream();
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
      if (audioStream) {
        audioStream.getAudioTracks().forEach((t) => tracks.push(t));
      }
      const combined = new MediaStream(tracks);

      const { mimeType, ext } = pickBestMimeType(fps);
      const safeTitle =
        track.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 48) || 'track';
      const fileName = `BETA_POD_${safeTitle}_${fps}fps.${ext}`;
      setRecordedExt(ext);
      recordedMimeRef.current = mimeType || 'video/webm';
      recordedFileNameRef.current = fileName;
      chunksRef.current = [];

      const recorderOptions: MediaRecorderOptions = {
        videoBitsPerSecond: fps === 60 ? 10_000_000 : 5_500_000,
        audioBitsPerSecond: 192_000,
      };
      if (mimeType) recorderOptions.mimeType = mimeType;

      const recorder = new MediaRecorder(combined, recorderOptions);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stopFramePump();
        const type = mimeType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type });
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          recordedBlobRef.current = blob;
          setRecordedUrl(url);

          try {
            const testFile = new File([blob], fileName, { type });
            setCanShareFile(
              typeof navigator !== 'undefined' &&
                typeof navigator.canShare === 'function' &&
                navigator.canShare({ files: [testFile] }),
            );
          } catch {
            setCanShareFile(false);
          }

          if (autoSaveRef.current) {
            triggerDownload(url, fileName);
            setSavedNotice(
              isFa
                ? `در فایل‌های دستگاه (Downloads) ذخیره شد: ${fileName}`
                : `Saved to device files (Downloads): ${fileName}`,
            );
          }
        }
        canvasStream.getTracks().forEach((t) => t.stop());
      };

      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      recStartRef.current = Date.now();
      setElapsedRecSec(0);
      setIsRecording(true);

      // Start drift-corrected frame pump at exact target interval (33.33ms for 30 Hz, 16.67ms for 60 Hz)
      if (supportsManualFrame && videoTrack?.requestFrame) {
        activeVideoTrackRef.current = videoTrack;
        framePumpActiveRef.current = true;
        const intervalMs = 1000 / fps;
        let nextTick = performance.now();

        const pump = () => {
          if (!framePumpActiveRef.current) return;
          const now = performance.now();
          drawFrameRef.current?.(now);
          try {
            activeVideoTrackRef.current?.requestFrame?.();
          } catch {
            // Track closed
          }
          nextTick += intervalMs;
          // If heavily behind, resync instead of burst-catching up
          if (nextTick < now - intervalMs * 2) {
            nextTick = now + intervalMs;
          }
          const delay = Math.max(1, nextTick - performance.now());
          framePumpTimerRef.current = window.setTimeout(pump, delay);
        };
        pump();
      }

      recTimerRef.current = window.setInterval(() => {
        setElapsedRecSec(Math.floor((Date.now() - recStartRef.current) / 1000));
      }, 250);
    } catch {
      stopFramePump();
      setRecorderError(
        isFa
          ? 'شروع ضبط ناموفق بود. دوباره تلاش کنید.'
          : 'Could not start recording. Please try again.',
      );
      setIsRecording(false);
    }
  }, [
    isFa,
    fps,
    track,
    recordedUrl,
    restartOnRecord,
    isPlaying,
    onStartFromBeginning,
    onPlayPause,
    getAudioStream,
    triggerDownload,
    stopFramePump,
  ]);

  const handleDownload = useCallback(async () => {
    const blob = recordedBlobRef.current;
    const fileName = recordedFileNameRef.current;
    const mimeType = recordedMimeRef.current;
    if (!recordedUrl || !blob) return;

    // Prefer native Save File Picker when supported so user can choose exact device folder
    const savePicker = (
      window as unknown as {
        showSaveFilePicker?: (opts?: {
          suggestedName?: string;
          types?: Array<{
            description?: string;
            accept: Record<string, string[]>;
          }>;
        }) => Promise<{
          createWritable: () => Promise<{
            write: (data: Blob) => Promise<void>;
            close: () => Promise<void>;
          }>;
        }>;
      }
    ).showSaveFilePicker;

    if (typeof savePicker === 'function') {
      try {
        const cleanMime = mimeType.split(';')[0] || 'video/webm';
        const handle = await savePicker({
          suggestedName: fileName,
          types: [
            {
              description: 'BETA POD Video',
              accept: { [cleanMime]: [`.${recordedExt}`] },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        setSavedNotice(
          isFa
            ? `ذخیره شد در فایل‌های دستگاه: ${fileName}`
            : `Saved to device files: ${fileName}`,
        );
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        // Fallback to direct download below
      }
    }

    triggerDownload(recordedUrl, fileName);
    setSavedNotice(
      isFa
        ? `در فایل‌های دستگاه (Downloads) ذخیره شد: ${fileName}`
        : `Saved to device files (Downloads): ${fileName}`,
    );
  }, [isFa, recordedUrl, recordedExt, triggerDownload]);

  const handleShareVideo = useCallback(async () => {
    const blob = recordedBlobRef.current;
    if (!blob) return;
    const fileName = recordedFileNameRef.current;
    const type = (recordedMimeRef.current || 'video/webm').split(';')[0];
    try {
      const file = new File([blob], fileName, { type });
      await navigator.share({
        files: [file],
        title: track ? `${track.title} — BETA POD` : 'BETA POD',
      });
    } catch {
      // User cancelled share sheet
    }
  }, [track]);

  // Real-time Canvas Renderer (runs while modal is open)
  useEffect(() => {
    if (!open) return;
    let rafId = 0;

    const drawFrame = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;

      const dt = Math.max(0.001, Math.min(0.1, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      const s = liveRef.current;
      const W = canvas.width;
      const H = canvas.height;
      const isWide = s.aspect === '16:9';
      const palette = s.track?.artworkGradient ?? ['#1c2e48', '#090c14', '#83bfff'];
      const accent = s.accentHex || '#83bfff';

      const displayFont = cachedFontsRef.current.display;
      const bodyFont = cachedFontsRef.current.body;

      // Read live audio spectrum & update adaptive beat detector once per frame
      let bins: Uint8Array<ArrayBuffer> | null = null;
      if (s.analyser) {
        if (!freqDataRef.current || freqDataRef.current.length !== s.analyser.frequencyBinCount) {
          freqDataRef.current = new Uint8Array(s.analyser.frequencyBinCount);
        }
        s.analyser.getByteFrequencyData(freqDataRef.current);
        bins = freqDataRef.current;
      }
      const beat = beatRef.current.update(
        bins,
        s.analyser?.context.sampleRate ?? 44100,
        s.analyser?.fftSize ?? 512,
        s.isPlaying,
        now,
        dt,
      );

      // Advance animation state smoothly
      const isSpinningAnim =
        s.recAnimation === 'spin' || s.recAnimation === 'gramophone';
      if (s.isPlaying && isSpinningAnim) {
        const speedMult = s.recAnimation === 'gramophone' ? 0.58 : 0.36;
        spinAngleRef.current += dt * speedMult;
      }
      const targetArm = s.isPlaying && s.recAnimation === 'gramophone' ? 0.28 : -0.28;
      tonearmAngleRef.current += (targetArm - tonearmAngleRef.current) * Math.min(1, dt * 6);

      // Background base
      ctx.save();
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, '#07090e');
      bgGrad.addColorStop(0.5, palette[1] || '#0e1320');
      bgGrad.addColorStop(1, '#05060a');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Fast pre-blurred ambient album cover glow using cached low-res offscreen canvas
      const isVideoCover = Boolean(coverVideoRef.current && coverVideoRef.current.readyState >= 2);
      const activeCoverMedia = isVideoCover ? coverVideoRef.current : coverImgRef.current;

      if (activeCoverMedia) {
        const cw = isWide ? 240 : 135;
        const ch = isWide ? 135 : 240;
        const cacheKey = `${s.track?.id ?? ''}_${s.aspect}_${isVideoCover ? 'v' : 'i'}_${s.track?.artwork?.slice(-24) ?? ''}`;
        if (!bgCacheCanvasRef.current) {
          bgCacheCanvasRef.current = document.createElement('canvas');
        }
        const bgCanvas = bgCacheCanvasRef.current;
        if (bgCanvas.width !== cw || bgCanvas.height !== ch) {
          bgCanvas.width = cw;
          bgCanvas.height = ch;
          bgCacheKeyRef.current = '';
        }
        const needsRefresh =
          bgCacheKeyRef.current !== cacheKey ||
          (isVideoCover && now - bgCacheUpdatedAtRef.current > 150);

        if (needsRefresh) {
          const bctx = bgCanvas.getContext('2d');
          if (bctx) {
            bctx.save();
            bctx.clearRect(0, 0, cw, ch);
            bctx.filter = 'blur(12px)';
            drawCoverImageFit(bctx, activeCoverMedia, -16, -16, Math.max(cw, ch) + 32);
            bctx.restore();
          }
          bgCacheKeyRef.current = cacheKey;
          bgCacheUpdatedAtRef.current = now;
        }

        ctx.save();
        ctx.globalAlpha = 0.24 + beat.pulse * 0.1;
        ctx.drawImage(bgCanvas, 0, 0, W, H);
        ctx.restore();
      }

      // Soft colored radial glow pulsing subtly with the beat
      const glowRadius = (isWide ? 480 : 420) + beat.pulse * 65;
      const glow = ctx.createRadialGradient(
        isWide ? W * 0.28 : W * 0.5,
        isWide ? H * 0.45 : H * 0.3,
        40,
        isWide ? W * 0.28 : W * 0.5,
        isWide ? H * 0.45 : H * 0.3,
        glowRadius,
      );
      const centerAlpha = Math.round((0.26 + beat.pulse * 0.16) * 255)
        .toString(16)
        .padStart(2, '0');
      glow.addColorStop(0, `${accent}${centerAlpha}`);
      glow.addColorStop(0.6, `${palette[2] || accent}18`);
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      // Subtle dark vignette for crisp text readability
      const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, Math.max(W, H) * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0.08)');
      vig.addColorStop(1, 'rgba(0,0,0,0.58)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);

      // === Mandatory BETA POD Brand Header ===
      const padX = isWide ? 56 : 46;
      const topY = isWide ? 36 : 48;
      const iconSize = isWide ? 40 : 44;

      if (appIconImgRef.current && appIconImgRef.current.complete) {
        ctx.save();
        traceRoundedRect(ctx, padX, topY, iconSize, iconSize, 10);
        ctx.clip();
        ctx.drawImage(appIconImgRef.current, padX, topY, iconSize, iconSize);
        ctx.restore();
      } else {
        ctx.fillStyle = accent;
        traceRoundedRect(ctx, padX, topY, iconSize, iconSize, 10);
        ctx.fill();
      }

      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${isWide ? 24 : 26}px ${displayFont}`;
      ctx.fillText('BETA POD', padX + iconSize + 14, topY + iconSize / 2 - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      ctx.font = `500 ${isWide ? 11 : 12}px "JetBrains Mono", monospace`;
      ctx.fillText('CLASSIC SOUL · FUTURE SOUND', padX + iconSize + 14, topY + iconSize / 2 + 13);

      // Subtle top-right pill badge inside video frame
      const badgeLabel = s.isRecording ? '● REC' : 'NOW PLAYING';
      ctx.font = `600 13px "JetBrains Mono", monospace`;
      const bw = ctx.measureText(badgeLabel).width + 26;
      const bx = W - padX - bw;
      const by = topY + 6;
      ctx.fillStyle = s.isRecording ? 'rgba(244,63,94,0.28)' : 'rgba(255,255,255,0.1)';
      ctx.strokeStyle = s.isRecording ? 'rgba(244,63,94,0.7)' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1.5;
      traceRoundedRect(ctx, bx, by, bw, 30, 15);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = s.isRecording ? '#fda4af' : 'rgba(255,255,255,0.88)';
      ctx.textAlign = 'center';
      ctx.fillText(badgeLabel, bx + bw / 2, by + 15);

      // === Cover Artwork / Template Stage ===
      const showLyricPanel = s.showLyrics && Boolean(parsedLyricsRef.current?.lines.length);
      const isCassette = s.template === 'cassette';
      const isMinimal = s.template === 'minimal';
      const coverSize = isWide
        ? showLyricPanel
          ? isMinimal
            ? 220
            : 310
          : isMinimal
            ? 250
            : 350
        : showLyricPanel
          ? isMinimal
            ? 230
            : 320
          : isMinimal
            ? 290
            : 390;
      const coverCenterX = isWide ? (showLyricPanel ? 290 : W / 2) : W / 2;
      const coverCenterY = isWide ? H * 0.44 : showLyricPanel ? 318 : 450;

      // Apply beat-reactive pulse / float transform on cover container
      let offsetY = 0;
      let scaleMod = 1;
      if (s.isPlaying && s.recAnimation === 'float') {
        offsetY = Math.sin(now / 520) * 10 - beat.pulse * 4;
      } else if (s.isPlaying && s.recAnimation === 'pulse') {
        scaleMod = 1 + beat.pulse * 0.085 + Math.sin(now / 320) * 0.015;
      } else if (s.isPlaying) {
        scaleMod = 1 + beat.pulse * 0.032;
      }

      const trackTitle = s.track?.title ?? 'BETA POD';
      const trackArtist =
        s.track?.artist ??
        (s.settings.language === 'fa' ? 'خواننده ناشناس' : 'Unknown Artist');
      const pct = s.duration > 0 ? Math.min(1, Math.max(0, s.currentTime / s.duration)) : 0;

      const useGramophone =
        s.template === 'vinyl' || (!isCassette && !isMinimal && s.recAnimation === 'gramophone');

      // Pre-compute cover geometry so Radial visualizer hugs EVERY shape accurately
      const tapeW = isWide ? (showLyricPanel ? 420 : 560) : Math.min(540, W - padX * 2);
      const tapeH = tapeW * 0.63;
      const isSquareCover = isMinimal ? true : s.recCoverShape === 'square';
      const effectiveCoverSize =
        isSquareCover && s.recAnimation === 'spin' ? coverSize * 0.78 : coverSize;

      // Draw shape-hugging Radial (circular) visualizer behind the cover/cassette edge
      if (s.recVizMode === 'circular') {
        const radialIsCircle = !isCassette && (useGramophone || !isSquareCover);
        const radialW = isCassette ? tapeW : effectiveCoverSize;
        const radialH = isCassette ? tapeH : effectiveCoverSize;
        const radialRadius = isCassette
          ? 22
          : radialIsCircle
            ? radialW / 2
            : effectiveCoverSize * 0.1;
        const radialRot =
          !isCassette && !isMinimal && !useGramophone && s.recAnimation === 'spin'
            ? spinAngleRef.current
            : 0;
        const radialGap = useGramophone ? 12 : isCassette ? 10 : 9;
        drawRadialPerimeter(ctx, {
          cx: coverCenterX,
          cy: coverCenterY + (isCassette ? offsetY * 0.5 : offsetY),
          isCircle: radialIsCircle,
          w: radialW,
          h: radialH,
          cornerRadius: radialRadius,
          rotation: radialRot,
          scale: isCassette ? 1 + beat.pulse * 0.022 : scaleMod,
          gap: radialGap,
          bins,
          beat,
          accent,
          now,
          dt,
          isPlaying: s.isPlaying,
          smoothed: smoothedRaysRef.current,
        });
      }

      if (isCassette) {
        ctx.save();
        ctx.translate(coverCenterX, coverCenterY + offsetY * 0.5);
        const cassetteScale = 1 + beat.pulse * 0.022;
        ctx.scale(cassetteScale, cassetteScale);
        drawCassetteTape(
          ctx,
          0,
          0,
          tapeW,
          tapeH,
          spinAngleRef.current,
          accent,
          trackTitle,
          trackArtist,
          pct,
          activeCoverMedia,
          bodyFont,
        );
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(coverCenterX, coverCenterY + offsetY);
        ctx.scale(scaleMod, scaleMod);

        // Soft shadow beneath cover
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = isMinimal ? 26 : 42;
        ctx.shadowOffsetY = isMinimal ? 12 : 18;

        if (useGramophone) {
          const outerR = coverSize / 2;
          // Platter ring
          const platterGrad = ctx.createRadialGradient(-30, -30, 20, 0, 0, outerR);
          platterGrad.addColorStop(0, '#2f343e');
          platterGrad.addColorStop(0.65, '#111419');
          platterGrad.addColorStop(1, '#07080b');
          ctx.fillStyle = platterGrad;
          ctx.beginPath();
          ctx.arc(0, 0, outerR + 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;

          // Rotating vinyl record
          ctx.save();
          ctx.rotate(spinAngleRef.current);
          ctx.beginPath();
          ctx.arc(0, 0, outerR, 0, Math.PI * 2);
          ctx.fillStyle = '#0c0e12';
          ctx.fill();
          ctx.clip();

          // Grooves
          for (let r = outerR * 0.68; r < outerR; r += 6) {
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.06)';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
          // Conic sheen wedges
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, outerR, 0.3, 0.85);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, outerR, Math.PI + 0.3, Math.PI + 0.85);
          ctx.closePath();
          ctx.fill();

          // Inner circular album art label
          const labelR = outerR * 0.66;
          ctx.beginPath();
          ctx.arc(0, 0, labelR, 0, Math.PI * 2);
          ctx.save();
          ctx.clip();
          if (activeCoverMedia) {
            drawCoverImageFit(ctx, activeCoverMedia, -labelR, -labelR, labelR * 2);
          } else {
            const g = ctx.createLinearGradient(-labelR, -labelR, labelR, labelR);
            g.addColorStop(0, palette[0]);
            g.addColorStop(1, palette[1]);
            ctx.fillStyle = g;
            ctx.fillRect(-labelR, -labelR, labelR * 2, labelR * 2);
          }
          ctx.restore();

          // Label ring + center spindle hole
          ctx.strokeStyle = 'rgba(0,0,0,0.65)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, labelR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = '#15181f';
          ctx.beginPath();
          ctx.arc(0, 0, outerR * 0.085, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.restore();

          // Pivoting metallic tonearm
          ctx.save();
          const pivotX = outerR * 0.92;
          const pivotY = -outerR * 0.85;
          ctx.translate(pivotX, pivotY);
          ctx.rotate(tonearmAngleRef.current);
          ctx.strokeStyle = '#d7deea';
          ctx.lineWidth = 8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-18, outerR * 0.86);
          ctx.lineTo(-48, outerR * 1.18);
          ctx.stroke();

          // Headshell
          ctx.save();
          ctx.translate(-52, outerR * 1.21);
          ctx.rotate(0.65);
          ctx.fillStyle = '#1c212b';
          ctx.strokeStyle = '#e2e7f0';
          ctx.lineWidth = 2;
          traceRoundedRect(ctx, -10, -14, 20, 30, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(0, 14, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Pivot cap
          ctx.fillStyle = '#cbd2de';
          ctx.beginPath();
          ctx.arc(0, 0, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#252b36';
          ctx.beginPath();
          ctx.arc(0, 0, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          // Direct Recorder Cover Shape: Circle or Rounded Square
          const isSquare = isMinimal ? true : s.recCoverShape === 'square';
          const effectiveSize =
            isSquare && s.recAnimation === 'spin' ? coverSize * 0.78 : coverSize;
          const drawShape = isSquare ? 'rounded' : 'circle';

          if (!isMinimal && s.recAnimation === 'spin') {
            ctx.rotate(spinAngleRef.current);
          }
          traceCoverShape(
            ctx,
            -effectiveSize / 2,
            -effectiveSize / 2,
            effectiveSize,
            drawShape,
          );
          ctx.save();
          ctx.fillStyle = palette[0];
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
          ctx.clip();
          if (activeCoverMedia) {
            drawCoverImageFit(
              ctx,
              activeCoverMedia,
              -effectiveSize / 2,
              -effectiveSize / 2,
              effectiveSize,
            );
          } else {
            const g = ctx.createLinearGradient(
              -effectiveSize / 2,
              -effectiveSize / 2,
              effectiveSize / 2,
              effectiveSize / 2,
            );
            g.addColorStop(0, palette[0]);
            g.addColorStop(1, palette[1]);
            ctx.fillStyle = g;
            ctx.fillRect(
              -effectiveSize / 2,
              -effectiveSize / 2,
              effectiveSize,
              effectiveSize,
            );
          }
          ctx.restore();

          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
          traceCoverShape(
            ctx,
            -effectiveSize / 2,
            -effectiveSize / 2,
            effectiveSize,
            drawShape,
          );
          ctx.strokeStyle = isMinimal ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.22)';
          ctx.lineWidth = isMinimal ? 1.5 : 3;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Cover Sticker ornament pinned beside the cover (never spinning!)
      const activeSticker: CoverSticker =
        s.settings.coverSticker !== 'none'
          ? s.settings.coverSticker
          : s.settings.showPinkBow
            ? 'bow'
            : 'none';
      if (activeSticker !== 'none' && !isCassette) {
        drawCoverStickerOnCanvas(
          ctx,
          activeSticker,
          coverCenterX + coverSize * 0.42,
          coverCenterY - coverSize * 0.42 + offsetY,
          isWide ? 1.15 : 1.2,
          accent,
        );
      }

      // === Track Metadata ===
      const infoCenterX = coverCenterX;
      const infoMaxW = isWide ? (showLyricPanel ? 430 : 760) : W - padX * 2;
      const extraRadialGap = s.recVizMode === 'circular' ? 16 : 0;
      const titleY = coverCenterY + coverSize / 2 + (isWide ? 48 : 50) + extraRadialGap;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.direction = isRtlText(trackTitle) ? 'rtl' : 'ltr';
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${isMinimal ? (isWide ? 34 : 38) : isWide ? 30 : 34}px ${displayFont}`;
      const truncatedTitle =
        trackTitle.length > 32 ? `${trackTitle.slice(0, 30)}…` : trackTitle;
      ctx.fillText(truncatedTitle, infoCenterX, titleY, infoMaxW);

      ctx.direction = isRtlText(trackArtist) ? 'rtl' : 'ltr';
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = `500 ${isWide ? 19 : 22}px ${bodyFont}`;
      ctx.fillText(trackArtist, infoCenterX, titleY + (isWide ? 34 : 38), infoMaxW);

      // === Live Visualizer (bars / waveform / neon; circular is drawn around cover perimeter above) ===
      const vizW = isWide ? (showLyricPanel ? 380 : 620) : W - padX * 2 - 40;
      const vizH = isWide ? 44 : 50;
      const vizX = infoCenterX - vizW / 2;
      const vizY = titleY + (isWide ? 58 : 66);
      const barAttack = Math.min(1, dt * 26);
      const barDecay = Math.min(1, dt * 11);

      if (s.recVizMode === 'waveform') {
        const samples = 56;
        const midY = vizY + vizH / 2;
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= samples; i++) {
          const t = i / samples;
          const bx = vizX + t * vizW;
          const spec = bins
            ? sampleSpectrum(bins, Math.abs(t - 0.5) * 2)
            : s.isPlaying
              ? 0.25 + 0.35 * Math.abs(Math.sin(now / 260 + i * 0.32))
              : 0.04;
          const amp = (spec * 0.9 + beat.pulse * 0.45) * (vizH * 0.5);
          const wave = Math.sin(now / 135 + i * 0.52) * amp * Math.sin(t * Math.PI);
          if (i === 0) ctx.moveTo(bx, midY + wave);
          else ctx.lineTo(bx, midY + wave);
        }
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3.2 + beat.pulse * 1.4;
        ctx.lineCap = 'round';
        ctx.shadowColor = accent;
        ctx.shadowBlur = 10 + beat.pulse * 10;
        ctx.stroke();
        ctx.restore();
      } else if (s.recVizMode === 'neon') {
        const barCount = 34;
        const gap = 4;
        const barW = (vizW - gap * (barCount - 1)) / barCount;
        const midY = vizY + vizH / 2;
        ctx.save();
        ctx.shadowColor = accent;
        ctx.shadowBlur = 12 + beat.pulse * 12;
        for (let i = 0; i < barCount; i += 1) {
          const distFromCenter = Math.abs(i - (barCount - 1) / 2) / (barCount / 2);
          const target = bins
            ? sampleSpectrum(bins, distFromCenter)
            : s.isPlaying
              ? 0.25 + 0.42 * Math.abs(Math.sin(now / 240 + i * 0.38))
              : 0.08;
          const prev = smoothedBarsRef.current[i] ?? 0;
          const next = target > prev ? prev + (target - prev) * barAttack : prev + (target - prev) * barDecay;
          smoothedBarsRef.current[i] = next;
          const beatBoost = beat.pulse * (1 - distFromCenter * 0.5) * 0.32;
          const bh = Math.max(4, Math.min(1, next + beatBoost) * vizH);
          const bxPos = vizX + i * (barW + gap);
          const grad = ctx.createLinearGradient(0, midY - bh / 2, 0, midY + bh / 2);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.3, accent);
          grad.addColorStop(0.7, accent);
          grad.addColorStop(1, '#ffffff');
          ctx.fillStyle = grad;
          traceRoundedRect(ctx, bxPos, midY - bh / 2, barW, bh, barW / 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (s.recVizMode === 'bars') {
        const barCount = 32;
        const gap = 5;
        const barW = (vizW - gap * (barCount - 1)) / barCount;
        for (let i = 0; i < barCount; i += 1) {
          const t = i / (barCount - 1);
          const target = bins
            ? sampleSpectrum(bins, t)
            : s.isPlaying
              ? 0.25 + 0.35 * Math.abs(Math.sin(now / 260 + i * 0.45))
              : 0.08;
          const prev = smoothedBarsRef.current[i] ?? 0;
          const next = target > prev ? prev + (target - prev) * barAttack : prev + (target - prev) * barDecay;
          smoothedBarsRef.current[i] = next;
          const beatBoost = beat.pulse * (1 - t * 0.45) * 0.3;
          const level = Math.min(1, next + beatBoost);
          const bh = Math.max(4, level * vizH);
          const bxPos = vizX + i * (barW + gap);
          const byPos = vizY + (vizH - bh) / 2;
          ctx.fillStyle = accent;
          ctx.globalAlpha = 0.48 + level * 0.52;
          traceRoundedRect(ctx, bxPos, byPos, barW, bh, barW / 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else {
        // Subtle compact baseline accent bar beneath metadata when radial mode surrounds the cover
        const barCount = 24;
        const gap = 6;
        const compactW = vizW * 0.55;
        const startX = infoCenterX - compactW / 2;
        const barW = (compactW - gap * (barCount - 1)) / barCount;
        const midY = vizY + vizH / 2;
        for (let i = 0; i < barCount; i += 1) {
          const dist = Math.abs(i - (barCount - 1) / 2) / (barCount / 2);
          const level = Math.min(
            1,
            (bins ? sampleSpectrum(bins, dist) : 0.14) * 0.55 + beat.pulse * (1 - dist * 0.5) * 0.38,
          );
          const bh = Math.max(3, level * (vizH * 0.42));
          ctx.fillStyle = accent;
          ctx.globalAlpha = 0.32 + level * 0.48;
          traceRoundedRect(ctx, startX + i * (barW + gap), midY - bh / 2, barW, bh, barW / 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // === Progress Bar ===
      const progY = vizY + vizH + (isWide ? 18 : 22);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      traceRoundedRect(ctx, vizX, progY, vizW, 6, 3);
      ctx.fill();
      ctx.fillStyle = accent;
      traceRoundedRect(ctx, vizX, progY, Math.max(6, vizW * pct), 6, 3);
      ctx.fill();

      ctx.direction = 'ltr';
      ctx.font = `500 13px "JetBrains Mono", monospace`;
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.textAlign = 'left';
      ctx.fillText(formatDuration(s.currentTime), vizX, progY + 20);
      ctx.textAlign = 'right';
      ctx.fillText(formatDuration(s.duration), vizX + vizW, progY + 20);

      // === Lyrics Panel (Beside Cover on 16:9, Below Cover on 9:16) ===
      if (showLyricPanel && parsedLyricsRef.current) {
        const lyrics = parsedLyricsRef.current;
        const boxX = isWide ? 548 : padX;
        const boxY = isWide ? 106 : progY + 46;
        const boxW = isWide ? W - boxX - padX : W - padX * 2;
        const boxH = isWide ? H - boxY - 82 : H - boxY - 82;

        // Subtle frosted card behind lyrics
        ctx.fillStyle = 'rgba(255,255,255,0.055)';
        ctx.strokeStyle = 'rgba(255,255,255,0.11)';
        ctx.lineWidth = 1.5;
        traceRoundedRect(ctx, boxX, boxY, boxW, boxH, 24);
        ctx.fill();
        ctx.stroke();

        // Determine active line index (synced LRC or smooth progress scroll)
        let activeIdx = 0;
        if (lyrics.isSynced) {
          for (let i = 0; i < lyrics.lines.length; i += 1) {
            const t = lyrics.lines[i].time;
            if (t !== null && s.currentTime >= t) activeIdx = i;
          }
        } else if (lyrics.lines.length > 1 && s.duration > 0) {
          activeIdx = Math.min(
            lyrics.lines.length - 1,
            Math.floor((s.currentTime / s.duration) * lyrics.lines.length),
          );
        }

        // Smoothly interpolate lyric scroll position instead of snapping
        const lerpRate = Math.min(1, dt * 7.5);
        smoothLyricPosRef.current += (activeIdx - smoothLyricPosRef.current) * lerpRate;
        const smoothPos = smoothLyricPosRef.current;

        // Clip inside lyrics card
        ctx.save();
        traceRoundedRect(ctx, boxX + 8, boxY + 12, boxW - 16, boxH - 24, 18);
        ctx.clip();

        const centerLineY = boxY + boxH / 2;
        const lineStep = isWide ? 62 : 60;
        const range = 5;

        // Soft glowing rounded pill anchored behind active center lyric line
        const pillPadX = 22;
        const pillH = isWide ? 62 : 60;
        const breathe = s.isPlaying ? 0.5 + 0.5 * Math.sin(now / 360) : 0;
        ctx.save();
        ctx.fillStyle = `${accent}${Math.round((0.12 + breathe * 0.08) * 255)
          .toString(16)
          .padStart(2, '0')}`;
        ctx.strokeStyle = `${accent}${Math.round((0.28 + breathe * 0.16) * 255)
          .toString(16)
          .padStart(2, '0')}`;
        ctx.lineWidth = 1.5;
        ctx.shadowColor = `${accent}55`;
        ctx.shadowBlur = 18 + breathe * 10;
        traceRoundedRect(
          ctx,
          boxX + pillPadX,
          centerLineY - pillH / 2,
          boxW - pillPadX * 2,
          pillH,
          18,
        );
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        const baseIdx = Math.round(smoothPos);
        for (let offset = -range; offset <= range; offset += 1) {
          const idx = baseIdx + offset;
          if (idx < 0 || idx >= lyrics.lines.length) continue;
          const entry = lyrics.lines[idx];
          const delta = idx - smoothPos;
          const dist = Math.abs(delta);
          const focus = Math.max(0, 1 - dist);
          const alpha = Math.max(0.14, 1 - dist * 0.28);
          const yPos = centerLineY + delta * lineStep;
          const scaleFactor =
            1 - Math.min(dist, 3) * 0.08 + focus * (s.isPlaying ? 0.025 * Math.sin(now / 360) : 0);

          const rtl = isRtlText(entry.text);
          const lyricAlign = s.settings.lyricsAlign === 'start' ? (rtl ? 'right' : 'left') : 'center';
          const textX =
            s.settings.lyricsAlign === 'start'
              ? rtl
                ? boxX + boxW - 38
                : boxX + 38
              : boxX + boxW / 2;
          const sizeOffset = s.settings.lyricsSize === 'sm' ? -4 : s.settings.lyricsSize === 'lg' ? 5 : 0;
          const glowBoost = s.settings.lyricsGlow === 'strong' ? 26 : s.settings.lyricsGlow === 'minimal' ? 4 : 16;
          ctx.save();
          ctx.translate(textX, yPos);
          ctx.scale(scaleFactor, scaleFactor);
          ctx.direction = rtl ? 'rtl' : 'ltr';
          ctx.textAlign = lyricAlign;
          ctx.textBaseline = 'middle';
          const baseSize = (isWide ? 27 : 26) + sizeOffset;
          ctx.font = `${focus > 0.5 ? '700' : '500'} ${baseSize}px ${bodyFont}`;

          if (focus > 0.45) {
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = Math.min(1, alpha + focus * 0.25);
            ctx.shadowColor = `${accent}bb`;
            ctx.shadowBlur = glowBoost * focus;
          } else {
            ctx.fillStyle = '#ffffff';
            // Soft depth fade without costly per-line canvas filter blur so 60 Hz stays locked
            const blurDim = s.settings.lyricsBlur > 0 ? Math.min(0.45, dist * 0.08 * (s.settings.lyricsBlur / 6)) : 0;
            ctx.globalAlpha = Math.max(0.12, alpha - blurDim);
            ctx.shadowBlur = 0;
          }

          const wrapped = wrapLines(ctx, entry.text, boxW - 72, 2);
          if (wrapped.length === 1) {
            ctx.fillText(wrapped[0], 0, 0, boxW - 68);
          } else {
            ctx.fillText(wrapped[0], 0, -14, boxW - 68);
            ctx.fillText(wrapped[1], 0, 15, boxW - 68);
          }
          ctx.restore();
        }
        ctx.restore();
      }

      // === Mandatory BETA POD Footer Watermark ===
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${isWide ? 14 : 15}px "JetBrains Mono", monospace`;
      ctx.fillStyle = 'rgba(255,255,255,0.52)';
      ctx.fillText('BETA POD  ·  @BETA_PLAYLIST', W / 2, H - 30);

      ctx.restore();
    };

    drawFrameRef.current = drawFrame;

    const previewLoop = (now: number) => {
      if (!framePumpActiveRef.current) {
        drawFrame(now);
      }
      rafId = requestAnimationFrame(previewLoop);
    };

    lastFrameRef.current = performance.now();
    rafId = requestAnimationFrame(previewLoop);
    return () => {
      cancelAnimationFrame(rafId);
      drawFrameRef.current = null;
    };
  }, [open, width, height]);

  if (!open || !track) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={isFa ? 'ضبط موزیک ویدیو بتا پاد' : 'BETA POD Music Video Recorder'}
    >
      <div className="glass-device w-full max-w-4xl rounded-3xl overflow-hidden shadow-2xl border border-white/15 flex flex-col max-h-[95vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--gp-border)] shrink-0" dir={isFa ? 'rtl' : 'ltr'}>
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/app-icon.png"
              alt="BETA POD"
              className="h-9 w-9 rounded-xl shadow shrink-0"
              draggable={false}
            />
            <div className="min-w-0">
              <h3 className="font-display text-sm sm:text-base font-bold text-[var(--gp-text)] truncate">
                {isFa ? 'بتا پاد · ضبط ویدیو' : 'BETA POD · Video Recorder'}
              </h3>
              <p dir={isFa ? 'rtl' : 'ltr'} className="text-[11px] text-[var(--gp-text-muted)] truncate">
                {isFa
                  ? 'ضبط ویدیو از موزیک همراه با کاور، ویژوالایزر و متن آهنگ'
                  : 'Record a music video with cover art, visualizer, and lyrics'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isRecording && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 border border-rose-500/40 px-3 py-1 font-mono-num text-xs font-semibold text-rose-300">
                <span className="h-2 w-2 rounded-full bg-rose-400 animate-pulse" />
                {formatDuration(elapsedRecSec)}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                stopRecording();
                onClose();
              }}
              aria-label={isFa ? 'بستن ضبط ویدیو' : 'Close recorder'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto glass-scroll space-y-4">
          {/* Preview stage */}
          <div className="relative flex items-center justify-center rounded-2xl bg-black/60 border border-white/10 p-2 sm:p-3 overflow-hidden">
            {recordedUrl ? (
              <video
                src={recordedUrl}
                controls
                playsInline
                className={`rounded-xl shadow-2xl bg-black ${
                  aspect === '16:9'
                    ? 'w-full max-h-[52vh] aspect-video'
                    : 'h-[50vh] max-h-[520px] aspect-[9/16]'
                }`}
              />
            ) : (
              <canvas
                ref={canvasRef}
                width={width}
                height={height}
                className={`rounded-xl shadow-2xl block ${
                  aspect === '16:9'
                    ? 'w-full max-h-[52vh] aspect-video object-contain'
                    : 'h-[50vh] max-h-[520px] aspect-[9/16] object-contain'
                }`}
              />
            )}
            {/* Keep hidden canvas mounted while showing recorded video so re-recording works seamlessly */}
            {recordedUrl && (
              <canvas
                ref={canvasRef}
                width={width}
                height={height}
                className="hidden"
                aria-hidden="true"
              />
            )}
          </div>

          {recorderError && (
            <p
              dir={isFa ? 'rtl' : 'ltr'}
              className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {recorderError}
            </p>
          )}

          {/* Options row */}
          <div className="flex flex-wrap items-center justify-between gap-3" dir={isFa ? 'rtl' : 'ltr'}>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] p-1">
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => setAspect('16:9')}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    aspect === '16:9'
                      ? 'bg-[var(--gp-accent)] text-[#081018]'
                      : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                  }`}
                >
                  {isFa ? '16:9 عریض' : '16:9 Wide'}
                </button>
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => setAspect('9:16')}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    aspect === '9:16'
                      ? 'bg-[var(--gp-accent)] text-[#081018]'
                      : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                  }`}
                >
                  {isFa ? '9:16 استوری' : '9:16 Story'}
                </button>
              </div>

              <div className="flex items-center gap-1 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] p-1" dir="ltr">
                {([30, 60] as const).map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    disabled={isRecording}
                    onClick={() => setFps(rate)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-mono-num font-semibold transition-colors disabled:opacity-50 ${
                      fps === rate
                        ? 'bg-[var(--gp-accent)] text-[#081018]'
                        : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                    }`}
                  >
                    {rate} FPS
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] p-1">
                {RECORDER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={isRecording}
                    onClick={() => setTemplate(tpl.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap ${
                      template === tpl.id
                        ? 'bg-[var(--gp-accent)] text-[#081018]'
                        : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                    }`}
                  >
                    {isFa ? tpl.faLabel : tpl.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] p-1">
                {VISUALIZER_MODES.map((vz) => (
                  <button
                    key={vz.id}
                    type="button"
                    onClick={() => setRecVizMode(vz.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      recVizMode === vz.id
                        ? 'bg-[var(--gp-accent)] text-[#081018]'
                        : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                    }`}
                  >
                    {isFa ? vz.faLabel : vz.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] p-1">
                <button
                  type="button"
                  onClick={() => setRecCoverShape('circle')}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    recCoverShape === 'circle'
                      ? 'bg-[var(--gp-accent)] text-[#081018]'
                      : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                  }`}
                >
                  {isFa ? 'دایره' : 'Circle'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecCoverShape('square');
                    if (recAnimation === 'gramophone') setRecAnimation('spin');
                  }}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    recCoverShape === 'square'
                      ? 'bg-[var(--gp-accent)] text-[#081018]'
                      : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                  }`}
                >
                  {isFa ? 'مربع' : 'Square'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] p-1">
                {COVER_ANIMATIONS.map((anim) => (
                  <button
                    key={anim.id}
                    type="button"
                    onClick={() => {
                      setRecAnimation(anim.id);
                      if (anim.id === 'gramophone') setRecCoverShape('circle');
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      recAnimation === anim.id
                        ? 'bg-[var(--gp-accent)] text-[#081018]'
                        : 'text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]'
                    }`}
                  >
                    {isFa ? anim.faLabel : anim.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowLyrics((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  showLyrics
                    ? 'border-[var(--gp-accent)] bg-[var(--gp-accent-soft)] text-[var(--gp-accent)]'
                    : 'border-[var(--gp-border)] bg-[var(--gp-surface)] text-[var(--gp-text-secondary)]'
                }`}
              >
                <FileText size={13} />
                {isFa
                  ? showLyrics
                    ? 'متن روشن'
                    : 'متن خاموش'
                  : showLyrics
                    ? 'Lyrics On'
                    : 'Lyrics Off'}
              </button>

              {!parsedLyrics?.lines.length && (
                <button
                  type="button"
                  onClick={() => {
                    stopRecording();
                    onClose();
                    onEditLyrics(track);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-3 py-2 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]"
                >
                  {isFa ? '+ افزودن متن' : '+ Add Lyrics'}
                </button>
              )}

              <label className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] px-3 py-2 text-xs text-[var(--gp-text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={restartOnRecord}
                  disabled={isRecording}
                  onChange={(e) => setRestartOnRecord(e.target.checked)}
                  className="accent-[var(--gp-accent)]"
                />
                {isFa ? 'پخش از ۰:۰۰' : 'Play from 0:00'}
              </label>

              <label className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface-subtle)] px-3 py-2 text-xs text-[var(--gp-text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoSave}
                  disabled={isRecording}
                  onChange={(e) => setAutoSave(e.target.checked)}
                  className="accent-[var(--gp-accent)]"
                />
                {isFa ? 'ذخیره خودکار' : 'Auto-save'}
              </label>
            </div>

            {/* Playback mini scrub control */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onPlayPause}
                aria-label={
                  isPlaying
                    ? isFa
                      ? 'توقف'
                      : 'Pause'
                    : isFa
                      ? 'پخش'
                      : 'Play'
                }
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]"
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} className="ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => onSeek(0)}
                aria-label={isFa ? 'شروع مجدد آهنگ' : 'Restart track'}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] text-[var(--gp-text-secondary)] hover:text-[var(--gp-text)]"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>

          {savedNotice && (
            <div
              dir={isFa ? 'rtl' : 'ltr'}
              className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-2 text-xs font-medium text-emerald-200"
            >
              <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />
              <span className="truncate">{savedNotice}</span>
            </div>
          )}

          {/* Primary Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--gp-border)]" dir={isFa ? 'rtl' : 'ltr'}>
            <p className="text-[11px] text-[var(--gp-text-muted)] font-mono-num">
              {isFa
                ? `همراه با واترمارک بتا پاد · ${aspect === '16:9' ? '1280×720' : '720×1280'} · ${fps} FPS`
                : `BETA POD watermark included · ${aspect === '16:9' ? '1280×720' : '720×1280'} · ${fps} FPS`}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              {recordedUrl ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(recordedUrl);
                      recordedBlobRef.current = null;
                      setRecordedUrl(null);
                      setSavedNotice(null);
                      setCanShareFile(false);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-4 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]"
                  >
                    <RotateCcw size={14} /> {isFa ? 'ضبط مجدد' : 'Record Again'}
                  </button>
                  {canShareFile && (
                    <button
                      type="button"
                      onClick={() => void handleShareVideo()}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--gp-border)] bg-[var(--gp-surface)] px-4 text-xs font-semibold text-[var(--gp-text)] hover:bg-[var(--gp-surface-hover)]"
                    >
                      <Share2 size={14} /> {isFa ? 'اشتراک / گالری' : 'Share / Save'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDownload()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--gp-accent)] px-4 text-xs font-semibold text-[#081018] hover:opacity-90"
                  >
                    <Download size={14} /> {isFa ? `ذخیره در فایل‌ها (.${recordedExt})` : `Save to Files (.${recordedExt})`}
                  </button>
                </>
              ) : isRecording ? (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-rose-500 px-5 text-xs font-semibold text-white shadow-lg hover:bg-rose-600 transition-colors"
                >
                  <Square size={14} fill="currentColor" />{' '}
                  {isFa
                    ? `توقف ضبط (${formatDuration(elapsedRecSec)})`
                    : `Stop Recording (${formatDuration(elapsedRecSec)})`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleStartRecording()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[var(--gp-accent)] px-5 text-xs font-semibold text-[#081018] shadow-lg hover:opacity-90 transition-opacity"
                >
                  <Video size={15} /> {isFa ? 'شروع ضبط' : 'Start Recording'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
