/** Hears two sharp claps close together. Speech, music and one bang do not count. It keeps no sound, only how loud each moment was. */
export class Claps {
  constructor(rate) { this.hop = Math.round(rate * 0.005); this.sum = 0; this.peak = 0; this.n = 0; this.t = 0; this.floor = 0.004; this.now = null; this.hits = []; this.spoilt = -1e9; }
  /** Takes samples in any amount. Answers true once, a moment after a double clap. */
  feed(x) { let yes = false; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); this.sum += v * v; if (v > this.peak) this.peak = v; if (++this.n === this.hop) { if (this.step(Math.sqrt(this.sum / this.n), this.peak)) yes = true; this.sum = this.peak = this.n = 0; } } return yes; }
  step(level, peak) {
    this.t += 5; const c = this.now;
    if (c) { c.top = Math.max(c.top, level); if (level < c.top * 0.2) { this.now = null; if (this.t - c.at <= 90) this.hits.push(c.at); else { this.hits = []; this.spoilt = this.t; } } else if (this.t - c.at > 90) { this.now = null; this.hits = []; this.spoilt = this.t; } }
    else if (peak > 0.18 && level > this.floor * 10 && level > 0.05) this.now = { at: this.t, top: level }; else this.floor = Math.min(0.08, this.floor * 0.98 + level * 0.02);
    this.hits = this.hits.filter((h) => this.t - h < 1100); if (this.hits.length > 2) { this.hits = []; this.spoilt = this.t; }
    if (this.hits.length === 2 && this.t - this.hits[1] > 350) { const gap = this.hits[1] - this.hits[0]; const first = this.hits[0]; this.hits = []; return gap >= 120 && gap <= 650 && first - this.spoilt > 400 && !this.now; } return false;
  }
}
