/**
 * Mature, crisp, understated wooden chess-board acoustics modeled after
 * tournament Staunton pieces on a solid walnut/maple board.
 */
class ChessAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.noiseBuffer) {
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.12);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /**
   * Short dry wooden tap: a tight damped body impulse (18-28ms)
   * layered with a crisp bandpass transient click.
   */
  private playWoodTap(
    atTime: number,
    bodyHz: number,
    bodyEndHz: number,
    clickHz: number,
    clickQ: number,
    volume: number,
    durationSec = 0.026
  ) {
    const ctx = this.ctx;
    if (!ctx) return;

    // 1. Damped wooden body thud
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(bodyHz, atTime);
    osc.frequency.exponentialRampToValueAtTime(bodyEndHz, atTime + durationSec);

    oscGain.gain.setValueAtTime(0.001, atTime);
    oscGain.gain.linearRampToValueAtTime(volume * 0.72, atTime + 0.002);
    oscGain.gain.exponentialRampToValueAtTime(0.0008, atTime + durationSec);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(atTime);
    osc.stop(atTime + durationSec + 0.005);

    // 2. Crisp dry wood click transient
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(clickHz, atTime);
      filter.Q.setValueAtTime(clickQ, atTime);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(volume * 0.65, atTime);
      noiseGain.gain.exponentialRampToValueAtTime(0.0008, atTime + 0.014);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(atTime);
      noise.stop(atTime + 0.018);
    }
  }

  /** Subtle, dry wooden piece placement tap */
  public playMove() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playWoodTap(now, 128, 72, 1380, 1.35, 0.28, 0.024);
  }

  /** Firm, sharp wooden capture snap */
  public playCapture() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playWoodTap(now, 165, 84, 2150, 1.15, 0.34, 0.028);
  }

  /** Clean double wooden tap for castling */
  public playCastle() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playWoodTap(now, 128, 72, 1350, 1.35, 0.27, 0.023);
    this.playWoodTap(now + 0.072, 136, 76, 1460, 1.35, 0.24, 0.022);
  }

  /** Crisp wooden tap + restrained low-mid check accent */
  public playCheck() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playWoodTap(now, 152, 78, 1750, 1.25, 0.3, 0.026);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(415, now);
    osc.frequency.exponentialRampToValueAtTime(370, now + 0.075);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /** Refined, warm two-tone harmonic confirmation for Brilliant (!!) */
  public playBrilliant() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playWoodTap(now, 145, 76, 1650, 1.25, 0.28, 0.025);

    [523.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const start = now + idx * 0.05;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.055, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.19);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.2);
    });
  }

  /** Soft muted low wooden knock for invalid / inaccurate puzzle move */
  public playWrong() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playWoodTap(now, 96, 62, 420, 0.9, 0.22, 0.042);
  }

  /** Calm, understated two-note warm wooden resolution for puzzle solved */
  public playSolved() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playWoodTap(now, 132, 74, 1400, 1.3, 0.24, 0.024);

    [440, 554.37].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const start = now + 0.02 + idx * 0.065;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.055, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.23);
    });
  }
}

export const audioFx = new ChessAudioEngine();
