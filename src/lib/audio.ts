// Web Audio API Sound Effects for Loris Online
// Pre-generates noise buffers once to avoid main-thread GC/stutter on mobile
class SoundEngine {
  private ctx: AudioContext | null = null;
  private cardNoiseBuf: AudioBuffer | null = null;
  private shuffleNoiseBuf: AudioBuffer | null = null;
  public enabled = true;

  private ensureCtx(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.buildCachedBuffers(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildCachedBuffers(ctx: AudioContext) {
    const cardLen = Math.floor(ctx.sampleRate * 0.045);
    const cBuf = ctx.createBuffer(1, cardLen, ctx.sampleRate);
    const cData = cBuf.getChannelData(0);
    for (let i = 0; i < cardLen; i++) {
      cData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (cardLen * 0.25));
    }
    this.cardNoiseBuf = cBuf;

    const shufLen = Math.floor(ctx.sampleRate * 0.034);
    const sBuf = ctx.createBuffer(1, shufLen, ctx.sampleRate);
    const sData = sBuf.getChannelData(0);
    for (let i = 0; i < shufLen; i++) {
      sData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (shufLen * 0.28));
    }
    this.shuffleNoiseBuf = sBuf;
  }

  /** Unlock audio cleanly on first user tap so mobile browsers never stall inside WS callbacks */
  unlock() {
    this.ensureCtx();
  }

  playCard() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.cardNoiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.cardNoiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playShuffle() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.shuffleNoiseBuf) return;
    const base = ctx.currentTime;
    const offsets = [0, 0.038, 0.076, 0.114, 0.154];
    const freqs = [1150, 1280, 1400, 1520, 1650];

    for (let idx = 0; idx < offsets.length; idx++) {
      const start = base + offsets[idx];
      const src = ctx.createBufferSource();
      src.buffer = this.shuffleNoiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freqs[idx], start);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.034);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(start);
    }
  }

  playTone(freqStart: number, freqEnd: number, type: OscillatorType = 'triangle', vol = 0.1) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, now + 0.075);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  playBid() {
    this.playTone(520, 680, 'triangle', 0.11);
  }

  playPass() {
    this.playTone(340, 240, 'sine', 0.08);
  }

  playChat() {
    this.playTone(620, 780, 'sine', 0.06);
  }

  playJoker() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let idx = 0; idx < notes.length; idx++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[idx], now + idx * 0.05);
      gain.gain.setValueAtTime(0.13, now + idx * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.26);
    }
  }

  playTrickWin(positive: boolean) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = positive ? [440, 554.37, 659.25] : [330, 293.66];
    for (let idx = 0; idx < notes.length; idx++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[idx], now + idx * 0.06);
      gain.gain.setValueAtTime(0.1, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.21);
    }
  }

  playFanfare(win: boolean) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = win ? [523.25, 659.25, 783.99, 1046.5] : [392, 349.23, 311.13, 261.63];
    for (let idx = 0; idx < notes.length; idx++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[idx], now + idx * 0.095);
      gain.gain.setValueAtTime(0.13, now + idx * 0.095);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.095 + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.095);
      osc.stop(now + idx * 0.095 + 0.38);
    }
  }
}

export const sound = new SoundEngine();
