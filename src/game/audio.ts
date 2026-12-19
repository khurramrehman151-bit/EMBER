class EmberAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('ember-muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem('ember-muted', this.muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    return this.muted;
  }

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // ignore audio unlock errors
    }
  }

  public beep(
    freq: number,
    dur: number,
    type: OscillatorType = 'triangle',
    vol = 0.04,
    endFreq?: number
  ): void {
    if (this.muted) return;
    try {
      this.unlock();
      const ac = this.ctx;
      if (!ac) return;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), ac.currentTime + dur);
      }
      gain.gain.setValueAtTime(vol, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    } catch {
      // ignore audio playback errors
    }
  }

  public jump(doubleJump: boolean): void {
    if (doubleJump) {
      this.beep(480, 0.14, 'triangle', 0.06, 680);
    } else {
      this.beep(310, 0.13, 'triangle', 0.06, 460);
    }
  }

  public slide(): void {
    this.beep(210, 0.16, 'sawtooth', 0.035, 110);
  }

  public coin(combo: number): void {
    this.beep(880 + (combo % 6) * 65, 0.1, 'square', 0.03);
  }

  public gem(): void {
    this.beep(1040, 0.12, 'triangle', 0.05);
    setTimeout(() => this.beep(1320, 0.18, 'triangle', 0.05), 65);
  }

  public powerup(): void {
    this.beep(540, 0.14, 'triangle', 0.06);
    setTimeout(() => this.beep(720, 0.16, 'triangle', 0.06), 75);
    setTimeout(() => this.beep(960, 0.22, 'triangle', 0.055), 150);
  }

  public checkpoint(): void {
    this.beep(440, 0.26, 'triangle', 0.07);
    setTimeout(() => this.beep(554, 0.28, 'triangle', 0.065), 110);
    setTimeout(() => this.beep(659, 0.42, 'triangle', 0.075), 220);
  }

  public hurt(): void {
    this.beep(140, 0.36, 'sawtooth', 0.07, 55);
  }

  public shieldBreak(): void {
    this.beep(520, 0.22, 'triangle', 0.06, 220);
  }

  public crowCaw(): void {
    this.beep(620, 0.14, 'sawtooth', 0.022, 390);
  }

  public thunder(): void {
    this.beep(68, 0.85, 'sawtooth', 0.03, 32);
  }

  public roundClear(): void {
    this.beep(523, 0.22, 'triangle', 0.07);
    setTimeout(() => this.beep(659, 0.24, 'triangle', 0.07), 140);
    setTimeout(() => this.beep(784, 0.36, 'triangle', 0.075), 290);
  }

  public fireBolt(): void {
    this.beep(640, 0.16, 'sawtooth', 0.055, 190);
  }

  public clawWave(): void {
    this.beep(460, 0.22, 'triangle', 0.065, 980);
    setTimeout(() => this.beep(280, 0.24, 'sawtooth', 0.04, 120), 60);
  }

  public ashDash(): void {
    this.beep(240, 0.34, 'sawtooth', 0.05, 820);
  }

  public destroyObstacle(): void {
    this.beep(190, 0.16, 'square', 0.045, 70);
  }

  public select(): void {
    this.beep(580, 0.07, 'triangle', 0.035, 700);
  }
}

export const audio = new EmberAudio();

export function haptic(ms: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // ignore unsupported vibration API
  }
}
