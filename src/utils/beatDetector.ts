/**
 * Real-time lightweight beat & energy detector for Web Audio AnalyserNode.
 * Tracks sub-bass/kick energy against an adaptive rolling average to emit
 * snappy fast-attack, smooth-decay beat pulses synced to the music.
 */
export interface BeatFrame {
  bass: number; // 0..1 normalized low-end energy
  mid: number; // 0..1 normalized mid energy
  high: number; // 0..1 normalized high energy
  pulse: number; // 0..1 transient kick impulse envelope
  isBeat: boolean;
}

export class BeatDetector {
  private avgBass = 0.22;
  private pulse = 0;
  private lastBeatTime = 0;
  private peakBass = 0.35;

  public reset(): void {
    this.avgBass = 0.22;
    this.pulse = 0;
    this.lastBeatTime = 0;
    this.peakBass = 0.35;
  }

  public update(
    freqData: Uint8Array | null,
    sampleRate: number,
    fftSize: number,
    isPlaying: boolean,
    nowMs: number,
    dtSec: number,
  ): BeatFrame {
    const dt = Math.max(0.001, Math.min(0.1, dtSec));

    if (!isPlaying || !freqData || freqData.length === 0) {
      this.pulse *= Math.exp(-dt * 12);
      return {
        bass: 0,
        mid: 0,
        high: 0,
        pulse: this.pulse < 0.005 ? 0 : this.pulse,
        isBeat: false,
      };
    }

    const binHz = sampleRate / Math.max(64, fftSize);
    const maxBin = freqData.length - 1;
    const toBin = (hz: number) => Math.max(0, Math.min(maxBin, Math.round(hz / binHz)));

    // Sub-bass + punch kick range (38Hz - 165Hz)
    const bassStart = toBin(38);
    const bassEnd = Math.max(bassStart + 1, toBin(165));
    let bassSum = 0;
    let bassCount = 0;
    for (let i = bassStart; i <= bassEnd; i++) {
      // Slightly emphasize kick center around 60-110Hz
      const w = i <= toBin(115) ? 1.3 : 0.9;
      bassSum += (freqData[i] / 255) * w;
      bassCount += w;
    }
    const rawBass = bassCount > 0 ? bassSum / bassCount : 0;

    // Mid range (200Hz - 2200Hz)
    const midStart = toBin(200);
    const midEnd = Math.max(midStart + 1, toBin(2200));
    let midSum = 0;
    for (let i = midStart; i <= midEnd; i++) midSum += freqData[i] / 255;
    const rawMid = midSum / Math.max(1, midEnd - midStart + 1);

    // High range (2500Hz - 11000Hz)
    const highStart = toBin(2500);
    const highEnd = Math.max(highStart + 1, toBin(11000));
    let highSum = 0;
    for (let i = highStart; i <= highEnd; i++) highSum += freqData[i] / 255;
    const rawHigh = highSum / Math.max(1, highEnd - highStart + 1);

    // Auto-gain peak follower so quiet tracks & loud masters both kick cleanly
    this.peakBass = Math.max(0.28, this.peakBass * Math.exp(-dt * 0.45), rawBass);
    const normBass = Math.min(1, rawBass / this.peakBass);

    // Adaptive rolling baseline
    const avgRate = rawBass > this.avgBass ? 0.08 : 0.04;
    this.avgBass += (rawBass - this.avgBass) * Math.min(1, avgRate * (dt * 60));

    // Beat onset check with cooldown (~175ms max ~340 BPM double-time safety)
    const threshold = Math.max(0.16, this.avgBass * 1.19);
    const cooldownOk = nowMs - this.lastBeatTime > 175;
    let isBeat = false;
    if (rawBass > threshold && rawBass > this.avgBass + 0.045 && cooldownOk) {
      isBeat = true;
      this.lastBeatTime = nowMs;
      const strength = Math.min(1, Math.max(0.55, (rawBass - this.avgBass) * 3.8 + normBass * 0.45));
      this.pulse = Math.max(this.pulse, strength);
    } else {
      // Smooth exponential decay (~130ms half-life for crisp punch)
      this.pulse *= Math.exp(-dt * 9.5);
    }

    return {
      bass: normBass,
      mid: Math.min(1, rawMid * 1.35),
      high: Math.min(1, rawHigh * 1.65),
      pulse: this.pulse < 0.004 ? 0 : this.pulse,
      isBeat,
    };
  }
}
