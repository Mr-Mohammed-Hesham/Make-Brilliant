/**
 * Realistic Chess.com / Lichess style acoustic piece-on-board sound synthesis
 * using layered filtered noise bursts + resonant wooden body impulses.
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
      const bufferSize = this.ctx.sampleRate * 0.2;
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

  private playWoodImpact(atTime: number, pitchStart: number, pitchEnd: number, noiseFreq: number, volume: number) {
    const ctx = this.ctx;
    if (!ctx) return;

    // 1. Resonant wooden board body thump
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitchStart, atTime);
    osc.frequency.exponentialRampToValueAtTime(pitchEnd, atTime + 0.045);

    oscGain.gain.setValueAtTime(0.001, atTime);
    oscGain.gain.linearRampToValueAtTime(volume, atTime + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.001, atTime + 0.065);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(atTime);
    osc.stop(atTime + 0.07);

    // 2. Crisp wooden click transient via bandpass noise
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(noiseFreq, atTime);
      filter.Q.setValueAtTime(2.2, atTime);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(volume * 0.85, atTime);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, atTime + 0.032);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(atTime);
      noise.stop(atTime + 0.035);
    }
  }

  /** Classic wooden "thock" of placing a chess piece */
  public playMove() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playWoodImpact(now, 165, 68, 920, 0.34);
  }

  /** Sharp double-transient "clack" of capturing a piece */
  public playCapture() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playWoodImpact(now, 240, 82, 1650, 0.4);
    this.playWoodImpact(now + 0.028, 190, 72, 1250, 0.25);
  }

  /** Classic two-piece castling thud */
  public playCastle() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playWoodImpact(now, 160, 66, 880, 0.32);
    this.playWoodImpact(now + 0.095, 175, 70, 960, 0.32);
  }

  /** Check alert: wooden impact + bright metallic ping */
  public playCheck() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playWoodImpact(now, 195, 78, 1300, 0.32);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.16);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  /** Signature Brilliant Move (!!) crystalline chime + impact */
  public playBrilliant() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playWoodImpact(now, 220, 85, 1450, 0.32);

    const chord = [587.33, 880, 1174.66, 1760]; // D5 - A5 - D6 - A6
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const start = now + idx * 0.04;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.44);
    });
  }

  /** Wrong move low muted thud */
  public playWrong() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(105, now + 0.17);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  /** Puzzle solved victory fanfare */
  public playSolved() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }
}

export const audioFx = new ChessAudioEngine();
