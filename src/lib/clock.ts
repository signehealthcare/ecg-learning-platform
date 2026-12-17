// A shared playback clock so the ECG, the live monitor and the 3D heart stay in step.
export class Clock {
  private base = 0;
  private startedAt = performance.now();
  private _speed = 1;
  private _paused = false;
  loop: number | null = null;

  constructor(opts: { loop?: number; paused?: boolean; start?: number } = {}) {
    this.loop = opts.loop ?? null;
    this.base = opts.start ?? 0;
    this._paused = !!opts.paused;
  }
  get paused() { return this._paused; }
  get speed() { return this._speed; }
  /** Unwrapped time (seconds of ECG time). */
  raw(): number {
    return this._paused ? this.base : this.base + ((performance.now() - this.startedAt) / 1000) * this._speed;
  }
  now(): number {
    const t = this.raw();
    return this.loop ? ((t % this.loop) + this.loop) % this.loop : t;
  }
  setSpeed(s: number) { this.base = this.raw(); this.startedAt = performance.now(); this._speed = s; }
  pause() { if (!this._paused) { this.base = this.raw(); this._paused = true; } }
  play() { if (this._paused) { this.startedAt = performance.now(); this._paused = false; } }
  toggle() { if (this._paused) this.play(); else this.pause(); }
  seek(t: number) { this.base = t; this.startedAt = performance.now(); }
}
