import { EQ_BAND_FREQS, ReverbPreset, Track } from '../types/music';
import { loadLocalAudioBlob } from './storage';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface EngineCallbacks {
  onTimeUpdate: (time: number, duration: number) => void;
  onEnded: () => void;
  onError: (message: string) => void;
}

/**
 * Dual-source real audio engine:
 * - Plays imported local files (MP3, WAV, FLAC, AAC, M4A, OGG) via HTMLAudioElement
 * - Synthesizes musical multi-voice audio for starter tracks via Web Audio API
 * - Routes both sources through a shared AnalyserNode for live frequency/waveform visualization
 */
export class GlassPodAudioEngine {
  private ctx: AudioContext | null = null;
  private bassFilter: BiquadFilterNode | null = null;
  private bassPunchFilter: BiquadFilterNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private lofiFilter: BiquadFilterNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private reverbBuffers: Partial<Record<Exclude<ReverbPreset, 'off'>, AudioBuffer>> = {};
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private htmlAudio: HTMLAudioElement | null = null;
  private mediaSourceNode: MediaElementAudioSourceNode | null = null;
  private currentObjectUrl: string | null = null;

  private activeTrack: Track | null = null;
  private isPlaying = false;
  private volume = 0.78;
  private playbackRate = 1;
  private preservePitch = true;
  private bassBoostDb = 0;
  private eqBands: number[] = [0, 0, 0, 0, 0];
  private reverbPreset: ReverbPreset = 'off';
  private reverbMix = 35;
  private callbacks: EngineCallbacks;

  // Synth playback scheduler state
  private synthTimer: number | null = null;
  private rafProgressTimer: number | null = null;
  private synthStartCtxTime = 0;
  private synthOffsetSeconds = 0;
  private synthStep = 0;
  private synthNodes: Set<AudioNode> = new Set();

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.bassFilter = this.ctx.createBiquadFilter();
      this.bassFilter.type = 'lowshelf';
      this.bassFilter.frequency.value = 85;
      this.bassFilter.gain.value = this.bassBoostDb * 0.9;

      this.bassPunchFilter = this.ctx.createBiquadFilter();
      this.bassPunchFilter.type = 'peaking';
      this.bassPunchFilter.frequency.value = 120;
      this.bassPunchFilter.Q.value = 0.85;
      this.bassPunchFilter.gain.value = this.bassBoostDb * 0.6;

      // 5-band Equalizer
      this.eqFilters = EQ_BAND_FREQS.map((freq, idx) => {
        const filter = this.ctx!.createBiquadFilter();
        filter.type =
          idx === 0 ? 'lowshelf' : idx === EQ_BAND_FREQS.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.0;
        filter.gain.value = this.eqBands[idx] ?? 0;
        return filter;
      });

      // Lo-Fi warmth lowpass filter
      this.lofiFilter = this.ctx.createBiquadFilter();
      this.lofiFilter.type = 'lowpass';
      this.lofiFilter.frequency.value = this.reverbPreset === 'lofi' ? 3200 : 22050;
      this.lofiFilter.Q.value = this.reverbPreset === 'lofi' ? 0.9 : 0.7;

      // Procedural stereo reverb convolver (parallel dry/wet)
      this.reverbNode = this.ctx.createConvolver();
      this.dryGain = this.ctx.createGain();
      this.wetGain = this.ctx.createGain();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -2;
      this.limiter.knee.value = 5;
      this.limiter.ratio.value = 15;
      this.limiter.attack.value = 0.002;
      this.limiter.release.value = 0.14;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.52;

      this.bassFilter.connect(this.bassPunchFilter);
      let chainNode: AudioNode = this.bassPunchFilter;
      for (const eqFilter of this.eqFilters) {
        chainNode.connect(eqFilter);
        chainNode = eqFilter;
      }
      chainNode.connect(this.lofiFilter);

      // Dry path
      this.lofiFilter.connect(this.dryGain);
      this.dryGain.connect(this.masterGain);

      // Wet reverb path
      this.lofiFilter.connect(this.reverbNode);
      this.reverbNode.connect(this.wetGain);
      this.wetGain.connect(this.masterGain);

      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.applyReverbState();

      if (typeof this.ctx.createMediaStreamDestination === 'function') {
        this.recordDest = this.ctx.createMediaStreamDestination();
        this.limiter.connect(this.recordDest);
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private applyHtmlPlaybackRate(audio: HTMLAudioElement): void {
    audio.playbackRate = this.playbackRate;
    const vendorAudio = audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    if ('preservesPitch' in vendorAudio) vendorAudio.preservesPitch = this.preservePitch;
    if ('mozPreservesPitch' in vendorAudio) vendorAudio.mozPreservesPitch = this.preservePitch;
    if ('webkitPreservesPitch' in vendorAudio) vendorAudio.webkitPreservesPitch = this.preservePitch;
  }

  private ensureHtmlAudio(): HTMLAudioElement {
    if (!this.htmlAudio) {
      const audio = new Audio();
      audio.crossOrigin = 'anonymous';
      audio.preload = 'auto';

      audio.addEventListener('timeupdate', () => {
        if (this.activeTrack?.sourceType === 'local' && this.isPlaying) {
          this.callbacks.onTimeUpdate(
            audio.currentTime || 0,
            Number.isFinite(audio.duration) ? audio.duration : this.activeTrack.duration,
          );
        }
      });

      audio.addEventListener('ended', () => {
        if (this.activeTrack?.sourceType === 'local') {
          this.isPlaying = false;
          this.callbacks.onEnded();
        }
      });

      audio.addEventListener('error', () => {
        if (this.activeTrack?.sourceType === 'local') {
          this.isPlaying = false;
          this.callbacks.onError('Unable to decode this audio format in the browser.');
        }
      });

      this.htmlAudio = audio;
    }

    this.applyHtmlPlaybackRate(this.htmlAudio);

    if (this.ctx && this.bassFilter && !this.mediaSourceNode) {
      try {
        this.mediaSourceNode = this.ctx.createMediaElementSource(this.htmlAudio);
        this.mediaSourceNode.connect(this.bassFilter);
      } catch {
        // Element may already be connected
      }
    }

    return this.htmlAudio;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getAudioStream(): MediaStream | null {
    try {
      this.ensureContext();
      return this.recordDest?.stream ?? null;
    } catch {
      return null;
    }
  }

  public playWheelClick(): void {
    try {
      const ctx = this.ensureContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = ctx.currentTime;
      osc.frequency.setValueAtTime(1650, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.018);
      gain.gain.setValueAtTime(0.055 * Math.max(0.2, this.volume), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.025);
    } catch {
      // Ignore if audio context cannot start yet
    }
  }

  public setVolume(next: number): void {
    this.volume = Math.max(0, Math.min(1, next));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
    if (this.htmlAudio) {
      this.htmlAudio.volume = 1; // Controlled via masterGain when routed
    }
  }

  public setBassBoost(db: number): void {
    this.bassBoostDb = Math.max(0, Math.min(24, db));
    if (this.bassFilter && this.ctx) {
      this.bassFilter.gain.setTargetAtTime(this.bassBoostDb * 0.9, this.ctx.currentTime, 0.04);
    }
    if (this.bassPunchFilter && this.ctx) {
      this.bassPunchFilter.gain.setTargetAtTime(this.bassBoostDb * 0.6, this.ctx.currentTime, 0.04);
    }
  }

  public setEqBands(bands: number[]): void {
    this.eqBands = EQ_BAND_FREQS.map((_, idx) => {
      const val = bands[idx];
      return typeof val === 'number' && Number.isFinite(val) ? Math.max(-12, Math.min(12, val)) : 0;
    });
    if (this.ctx && this.eqFilters.length === this.eqBands.length) {
      const now = this.ctx.currentTime;
      this.eqFilters.forEach((filter, idx) => {
        filter.gain.setTargetAtTime(this.eqBands[idx] ?? 0, now, 0.03);
      });
    }
  }

  private createImpulseResponse(
    ctx: AudioContext,
    preset: Exclude<ReverbPreset, 'off'>,
  ): AudioBuffer {
    const cached = this.reverbBuffers[preset];
    if (cached && cached.sampleRate === ctx.sampleRate) {
      return cached;
    }
    const seconds = preset === 'room' ? 0.95 : preset === 'hall' ? 2.45 : 1.75;
    const decay = preset === 'room' ? 3.2 : preset === 'hall' ? 2.1 : 2.8;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    // Deterministic-ish smooth velvet decay
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let seed = 1337 + ch * 7919 + preset.length * 101;
      const nextRand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed / 2147483647) * 2 - 1;
      };
      let lp = 0;
      const lpCoef = preset === 'lofi' ? 0.22 : preset === 'room' ? 0.55 : 0.42;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        const sample = nextRand() * env;
        lp = lp + lpCoef * (sample - lp);
        data[i] = lp;
      }
    }
    this.reverbBuffers[preset] = buffer;
    return buffer;
  }

  private applyReverbState(): void {
    if (!this.ctx || !this.reverbNode || !this.dryGain || !this.wetGain || !this.lofiFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.reverbPreset === 'off') {
      this.dryGain.gain.setTargetAtTime(1, now, 0.04);
      this.wetGain.gain.setTargetAtTime(0, now, 0.04);
      this.lofiFilter.frequency.setTargetAtTime(22050, now, 0.05);
      this.lofiFilter.Q.setTargetAtTime(0.7, now, 0.05);
      return;
    }

    const mix = Math.max(0, Math.min(1, this.reverbMix / 100));
    try {
      this.reverbNode.buffer = this.createImpulseResponse(this.ctx, this.reverbPreset);
    } catch {
      // Ignore buffer creation errors
    }

    // Equal-power-inspired wet/dry balance so volume stays full
    const dry = 1 - mix * 0.35;
    const wet = mix * (this.reverbPreset === 'hall' ? 0.85 : this.reverbPreset === 'lofi' ? 0.72 : 0.65);
    this.dryGain.gain.setTargetAtTime(dry, now, 0.05);
    this.wetGain.gain.setTargetAtTime(wet, now, 0.05);

    if (this.reverbPreset === 'lofi') {
      this.lofiFilter.frequency.setTargetAtTime(3200, now, 0.06);
      this.lofiFilter.Q.setTargetAtTime(0.9, now, 0.06);
    } else {
      this.lofiFilter.frequency.setTargetAtTime(22050, now, 0.06);
      this.lofiFilter.Q.setTargetAtTime(0.7, now, 0.06);
    }
  }

  public setReverb(preset: ReverbPreset, mixPercent: number): void {
    this.reverbPreset = preset;
    this.reverbMix = Math.max(0, Math.min(100, mixPercent));
    this.applyReverbState();
  }

  public setPlaybackRate(rate: number, preservePitch: boolean): void {
    const nextRate = Math.max(0.5, Math.min(2.0, rate));
    const rateChanged = Math.abs(nextRate - this.playbackRate) > 0.001;
    const pitchChanged = preservePitch !== this.preservePitch;

    if (
      this.isPlaying &&
      this.activeTrack?.sourceType === 'synth' &&
      this.ctx &&
      (rateChanged || pitchChanged)
    ) {
      this.synthOffsetSeconds +=
        Math.max(0, this.ctx.currentTime - this.synthStartCtxTime) * this.playbackRate;
      this.synthStartCtxTime = this.ctx.currentTime;
    }

    this.playbackRate = nextRate;
    this.preservePitch = preservePitch;

    if (this.htmlAudio) {
      this.applyHtmlPlaybackRate(this.htmlAudio);
    }

    if (
      this.isPlaying &&
      this.activeTrack?.sourceType === 'synth' &&
      (rateChanged || pitchChanged)
    ) {
      this.startSynthScheduler(this.activeTrack);
    }
  }

  private stopSynth(): void {
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    if (this.rafProgressTimer !== null) {
      window.clearInterval(this.rafProgressTimer);
      this.rafProgressTimer = null;
    }
    this.synthNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Already stopped
      }
    });
    this.synthNodes.clear();
  }

  private revokeObjectUrl(): void {
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
  }

  public stop(): void {
    this.isPlaying = false;
    this.stopSynth();
    if (this.htmlAudio) {
      this.htmlAudio.pause();
    }
  }

  public async loadAndPlay(track: Track, startTime = 0): Promise<void> {
    this.stopSynth();
    if (this.htmlAudio) {
      this.htmlAudio.pause();
    }

    this.activeTrack = track;
    this.synthOffsetSeconds = Math.max(0, Math.min(startTime, Math.max(0, track.duration - 0.5)));

    const ctx = this.ensureContext();

    if (track.sourceType === 'local') {
      this.revokeObjectUrl();
      const blob = await loadLocalAudioBlob(track.id);
      if (!blob) {
        this.isPlaying = false;
        this.callbacks.onError('Local audio file was not found in browser storage.');
        return;
      }
      const audio = this.ensureHtmlAudio();
      const url = URL.createObjectURL(blob);
      this.currentObjectUrl = url;
      audio.src = url;
      this.applyHtmlPlaybackRate(audio);
      audio.currentTime = startTime;
      try {
        await audio.play();
        this.applyHtmlPlaybackRate(audio);
        this.isPlaying = true;
      } catch {
        this.isPlaying = false;
        this.callbacks.onError('Tap Play to start audio playback.');
      }
      this.updateMediaSession(track);
      return;
    }

    // Synth track playback
    this.synthStartCtxTime = ctx.currentTime;
    this.synthStep = Math.floor(startTime / (60 / (track.synthRecipe?.bpm || 80)));
    this.isPlaying = true;
    this.startSynthScheduler(track);
    this.updateMediaSession(track);
  }

  public async resume(): Promise<void> {
    if (!this.activeTrack) return;
    const ctx = this.ensureContext();
    if (this.activeTrack.sourceType === 'local') {
      const audio = this.ensureHtmlAudio();
      if (!audio.src) {
        await this.loadAndPlay(this.activeTrack, this.synthOffsetSeconds);
        return;
      }
      try {
        this.applyHtmlPlaybackRate(audio);
        await audio.play();
        this.isPlaying = true;
      } catch {
        this.callbacks.onError('Unable to resume playback.');
      }
      return;
    }

    this.synthStartCtxTime = ctx.currentTime;
    this.isPlaying = true;
    this.startSynthScheduler(this.activeTrack);
  }

  public pause(): void {
    if (!this.activeTrack || !this.isPlaying) return;
    if (this.activeTrack.sourceType === 'local') {
      this.htmlAudio?.pause();
      this.isPlaying = false;
      return;
    }
    if (this.ctx) {
      this.synthOffsetSeconds +=
        Math.max(0, this.ctx.currentTime - this.synthStartCtxTime) * this.playbackRate;
    }
    this.stopSynth();
    this.isPlaying = false;
  }

  public seek(seconds: number): void {
    if (!this.activeTrack) return;
    const clamped = Math.max(0, Math.min(seconds, this.activeTrack.duration));
    if (this.activeTrack.sourceType === 'local') {
      if (this.htmlAudio) {
        this.htmlAudio.currentTime = clamped;
      }
      this.callbacks.onTimeUpdate(clamped, this.activeTrack.duration);
      return;
    }
    this.synthOffsetSeconds = clamped;
    if (this.ctx) {
      this.synthStartCtxTime = this.ctx.currentTime;
    }
    this.callbacks.onTimeUpdate(clamped, this.activeTrack.duration);
  }

  private startSynthScheduler(track: Track): void {
    this.stopSynth();
    const recipe = track.synthRecipe;
    const outNode = this.bassFilter ?? this.masterGain;
    if (!recipe || !this.ctx || !outNode) return;

    const rate = this.playbackRate;
    const pitchMult = this.preservePitch ? 1 : rate;
    const beatSec = 60 / (recipe.bpm * rate);
    const beatMs = Math.max(120, beatSec * 1000);

    const triggerStep = () => {
      if (!this.isPlaying || !this.ctx || !outNode) return;
      const now = this.ctx.currentTime;
      const barIndex = Math.floor(this.synthStep / 4) % recipe.chordProgressions.length;
      const beatInBar = this.synthStep % 4;
      const chord = recipe.chordProgressions[barIndex];

      // Lush warm chord pad every bar
      if (beatInBar === 0) {
        const padFilter = this.ctx.createBiquadFilter();
        padFilter.type = 'lowpass';
        padFilter.frequency.setValueAtTime(recipe.filterCutoff * 0.65 * pitchMult, now);
        padFilter.frequency.linearRampToValueAtTime(recipe.filterCutoff * pitchMult, now + beatSec * 1.8);
        padFilter.frequency.linearRampToValueAtTime(recipe.filterCutoff * 0.55 * pitchMult, now + beatSec * 4.2);

        const padGain = this.ctx.createGain();
        padGain.gain.setValueAtTime(0.0001, now);
        padGain.gain.linearRampToValueAtTime(0.095, now + beatSec * 0.85);
        padGain.gain.exponentialRampToValueAtTime(0.0001, now + beatSec * 4.4);

        padFilter.connect(padGain);
        padGain.connect(outNode);

        chord.slice(0, 3).forEach((interval, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          osc.type = recipe.wavePad;
          osc.frequency.setValueAtTime(midiToFreq(recipe.rootMidi + interval) * pitchMult, now);
          osc.detune.setValueAtTime((idx - 1) * 5.5, now);
          osc.connect(padFilter);
          osc.start(now);
          osc.stop(now + beatSec * 4.5);
          this.synthNodes.add(osc);
          osc.onended = () => {
            this.synthNodes.delete(osc);
          };
        });

        // Deep subtle sub-bass anchor
        const bassOsc = this.ctx.createOscillator();
        const bassGain = this.ctx.createGain();
        bassOsc.type = 'sine';
        bassOsc.frequency.setValueAtTime(midiToFreq(recipe.rootMidi + chord[0] - 12) * pitchMult, now);
        bassGain.gain.setValueAtTime(0.0001, now);
        bassGain.gain.linearRampToValueAtTime(0.16, now + 0.14);
        bassGain.gain.exponentialRampToValueAtTime(0.0001, now + beatSec * 3.8);
        bassOsc.connect(bassGain);
        bassGain.connect(outNode);
        bassOsc.start(now);
        bassOsc.stop(now + beatSec * 4.0);
        this.synthNodes.add(bassOsc);
        bassOsc.onended = () => this.synthNodes.delete(bassOsc);
      }

      // Soft warm pulse kick on beats 0 and 2
      if (recipe.pulseStrength > 0.1 && (beatInBar === 0 || beatInBar === 2)) {
        const kick = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(118 * pitchMult, now);
        kick.frequency.exponentialRampToValueAtTime(Math.max(24, 42 * pitchMult), now + 0.18);
        kGain.gain.setValueAtTime(recipe.pulseStrength * 0.45, now);
        kGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
        kick.connect(kGain);
        kGain.connect(outNode);
        kick.start(now);
        kick.stop(now + 0.32);
        this.synthNodes.add(kick);
        kick.onended = () => this.synthNodes.delete(kick);
      }

      // Glassy melodic plucked arpeggio notes
      if (Math.random() < recipe.sparkleDensity || beatInBar === 1 || beatInBar === 3) {
        const noteDelay = beatInBar === 2 ? beatSec * 0.5 : 0;
        const pickIdx = (this.synthStep * 3 + barIndex) % recipe.scaleIntervals.length;
        const octaveLift = beatInBar === 3 ? 24 : 12;
        const noteMidi = recipe.rootMidi + recipe.scaleIntervals[pickIdx] + octaveLift;

        const lead = this.ctx.createOscillator();
        const lFilter = this.ctx.createBiquadFilter();
        const lGain = this.ctx.createGain();

        lead.type = recipe.waveLead;
        lead.frequency.setValueAtTime(midiToFreq(noteMidi) * pitchMult, now + noteDelay);

        lFilter.type = 'lowpass';
        lFilter.frequency.setValueAtTime(recipe.filterCutoff * 2.1 * pitchMult, now + noteDelay);
        lFilter.frequency.exponentialRampToValueAtTime(
          Math.max(120, recipe.filterCutoff * 0.6 * pitchMult),
          now + noteDelay + 0.9,
        );

        lGain.gain.setValueAtTime(0.0001, now + noteDelay);
        lGain.gain.linearRampToValueAtTime(0.068, now + noteDelay + 0.025);
        lGain.gain.exponentialRampToValueAtTime(0.0001, now + noteDelay + beatSec * 1.45);

        lead.connect(lFilter);
        lFilter.connect(lGain);
        lGain.connect(outNode);

        lead.start(now + noteDelay);
        lead.stop(now + noteDelay + beatSec * 1.5);
        this.synthNodes.add(lead);
        lead.onended = () => this.synthNodes.delete(lead);
      }

      // Soft airy glass chime echo on beat 3
      if (beatInBar === 3 && recipe.sparkleDensity > 0.52) {
        const chime = this.ctx.createOscillator();
        const cGain = this.ctx.createGain();
        const hiInterval = chord[chord.length - 1] ?? 12;
        chime.type = 'sine';
        chime.frequency.setValueAtTime(midiToFreq(recipe.rootMidi + hiInterval + 24) * pitchMult, now + 0.12);
        cGain.gain.setValueAtTime(0.0001, now + 0.12);
        cGain.gain.linearRampToValueAtTime(0.028, now + 0.14);
        cGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
        chime.connect(cGain);
        cGain.connect(outNode);
        chime.start(now + 0.12);
        chime.stop(now + 1.2);
        this.synthNodes.add(chime);
        chime.onended = () => this.synthNodes.delete(chime);
      }

      this.synthStep += 1;
    };

    triggerStep();
    this.synthTimer = window.setInterval(triggerStep, beatMs);

    this.rafProgressTimer = window.setInterval(() => {
      if (!this.isPlaying || !this.ctx || !this.activeTrack) return;
      const elapsed =
        this.synthOffsetSeconds +
        Math.max(0, this.ctx.currentTime - this.synthStartCtxTime) * this.playbackRate;
      if (elapsed >= this.activeTrack.duration) {
        this.stopSynth();
        this.isPlaying = false;
        this.callbacks.onTimeUpdate(this.activeTrack.duration, this.activeTrack.duration);
        this.callbacks.onEnded();
      } else {
        this.callbacks.onTimeUpdate(elapsed, this.activeTrack.duration);
      }
    }, 120);
  }

  private updateMediaSession(track: Track): void {
    try {
      if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album,
        artwork: track.artwork ? [{ src: track.artwork, sizes: '512x512', type: 'image/jpeg' }] : [],
      });
    } catch {
      // MediaMetadata not supported
    }
  }

  public bindMediaSessionHandlers(handlers: {
    onPlay: () => void;
    onPause: () => void;
    onPrev: () => void;
    onNext: () => void;
    onSeek: (time: number) => void;
  }): void {
    try {
      if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
      navigator.mediaSession.setActionHandler('play', handlers.onPlay);
      navigator.mediaSession.setActionHandler('pause', handlers.onPause);
      navigator.mediaSession.setActionHandler('previoustrack', handlers.onPrev);
      navigator.mediaSession.setActionHandler('nexttrack', handlers.onNext);
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') handlers.onSeek(details.seekTime);
      });
    } catch {
      // Ignore unsupported handlers
    }
  }

  public destroy(): void {
    this.stop();
    this.revokeObjectUrl();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
