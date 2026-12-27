/**
 * Subtle generative Web Audio music box & warm ethereal pad
 * Starts muted for browser autoplay rules; toggled via the Sound button.
 */
export class DreamAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.isPlaying = false;
    this.timer = null;
    this.step = 0;
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(this.ctx.destination);

    // Subtle dreamy pad chord (Fmaj7 -> Em7 -> Dm7 -> Cmaj7 vibe)
    const freqs = [174.61, 220.0, 261.63, 329.63];
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      filter.type = 'lowpass';
      filter.frequency.value = 540;
      gain.gain.value = 0.04;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start();
    });
  }

  playChime(freq, dur = 2.6, amp = 0.055) {
    if (!this.ctx || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(amp, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const h2 = this.ctx.createGain();
    h2.gain.value = 0.16;

    osc.connect(gain);
    osc2.connect(h2);
    h2.connect(gain);
    gain.connect(this.master);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + dur + 0.1);
    osc2.stop(now + dur + 0.1);
  }

  toggle() {
    this.init();
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    this.isPlaying = !this.isPlaying;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.isPlaying ? 0.55 : 0.0, now, 0.25);

    if (this.isPlaying) {
      const notes = [523.25, 659.25, 783.99, 987.77, 880.0, 698.46, 587.33, 659.25];
      this.timer = window.setInterval(() => {
        if (!this.isPlaying) return;
        const n = notes[this.step % notes.length];
        this.playChime(n, 2.8, 0.05);
        if (this.step % 4 === 0) {
          this.playChime(n * 0.5, 4.2, 0.035);
        }
        this.step++;
      }, 620);
    } else if (this.timer) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    return this.isPlaying;
  }
}
