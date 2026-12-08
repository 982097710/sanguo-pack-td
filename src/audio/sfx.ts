/**
 * 纯 Web Audio API 程序化音效合成器（零外部音频素材）
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastHitAt = 0;
  private lastCoinAt = 0;
  private noiseBuffer: AudioBuffer | null = null;

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  }

  public close(): void {
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      this.noiseBuffer = null;
      void ctx.close().catch(() => {});
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      try {
        this.ctx = new AudioCtor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const length = Math.floor(ctx.sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(
    duration: number,
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq: number,
    volume: number,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), now + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playUiClick(): void {
    this.playTone(340, 460, 0.07, 'triangle', 0.12);
  }

  public playPackDrop(): void {
    this.playTone(520, 210, 0.16, 'sine', 0.1);
    this.playTone(170, 95, 0.09, 'triangle', 0.12, 0.12);
  }

  public playPackTap(tapStep: number): void {
    const base = 360 + Math.min(3, tapStep) * 125;
    this.playNoise(0.07, 'bandpass', 1200, 2800, 0.15);
    this.playTone(base, base * 1.25, 0.07, 'triangle', 0.13);
  }

  public playPackRip(hasFoil: boolean, isCrit = false, hasSecret = false): void {
    this.playNoise(0.24, 'bandpass', 700, 4400, 0.28);
    this.playTone(240, 120, 0.12, 'triangle', 0.12, 0.02);
    if (hasSecret) {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach((n, idx) => {
        this.playTone(n, n * 1.02, 0.34, idx % 2 === 0 ? 'triangle' : 'sine', 0.13, 0.05 + idx * 0.05);
      });
    } else if (isCrit) {
      const notes = [440, 587.33, 783.99, 1046.5, 1318.5];
      notes.forEach((n, idx) => {
        this.playTone(n, n * 1.015, 0.26, 'triangle', 0.12, 0.05 + idx * 0.042);
      });
    } else if (hasFoil) {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, idx) => {
        this.playTone(n, n * 1.01, 0.28, 'sine', 0.11, 0.07 + idx * 0.045);
      });
    } else {
      this.playTone(440, 660, 0.14, 'triangle', 0.12, 0.08);
      this.playTone(587.33, 783.99, 0.14, 'sine', 0.09, 0.14);
    }
  }

  public playSlash(hits: number): void {
    this.playNoise(0.1, 'highpass', 1800, 4600, 0.13);
    this.playTone(hits > 0 ? 780 : 540, 220, 0.1, 'sawtooth', hits > 0 ? 0.09 : 0.05);
  }

  public playHit(isCrit: boolean): void {
    const now = performance.now();
    if (!isCrit && now - this.lastHitAt < 55) return;
    this.lastHitAt = now;
    if (isCrit) {
      this.playTone(720, 1080, 0.1, 'triangle', 0.12);
    } else {
      this.playTone(220, 120, 0.05, 'triangle', 0.04);
    }
  }

  public playFireCast(): void {
    this.playNoise(0.36, 'lowpass', 1400, 260, 0.25);
    this.playTone(180, 72, 0.28, 'sawtooth', 0.12);
  }

  public playLightning(): void {
    this.playNoise(0.22, 'bandpass', 2600, 380, 0.22);
    this.playTone(880, 110, 0.22, 'sawtooth', 0.1);
  }

  public playPromote(): void {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.2, 'triangle', 0.12, idx * 0.055);
    });
  }

  public playCoin(): void {
    const now = performance.now();
    if (now - this.lastCoinAt < 65) return;
    this.lastCoinAt = now;
    this.playTone(1180, 1560, 0.075, 'sine', 0.065);
  }

  public playTentHit(): void {
    this.playTone(130, 58, 0.18, 'sawtooth', 0.15);
  }

  public playBossWarn(): void {
    this.playTone(110, 75, 0.24, 'triangle', 0.22, 0);
    this.playTone(110, 75, 0.24, 'triangle', 0.22, 0.24);
    this.playTone(146.8, 92, 0.38, 'sawtooth', 0.15, 0.48);
  }

  public playUpgrade(isSynergy = false): void {
    if (isSynergy) {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, idx) => {
        this.playTone(n, n * 1.015, 0.24, idx % 2 === 0 ? 'triangle' : 'sine', 0.12, idx * 0.05);
      });
      return;
    }
    this.playTone(440, 587.33, 0.11, 'triangle', 0.13);
    this.playTone(659.25, 880, 0.16, 'sine', 0.11, 0.07);
  }

  public playSettled(): void {
    this.playTone(260, 196, 0.25, 'sawtooth', 0.12, 0);
    this.playTone(196, 130, 0.42, 'triangle', 0.14, 0.22);
  }
}
