/** Judge delivered frames, including the GPU queue wait. A tab switch, region load or single busy
 * frame cannot change the picture. Recovery is deliberately slower than shedding detail. */
export type VisualTier = 0 | 1 | 2;
export class FieldPace {
  tier: VisualTier = 2;
  private at = NaN;
  private target = 0;
  private count = 0;
  private bad = 0;
  private late = 0;
  private fast = 0;
  private clean = 0;
  /** The shortest wait between frames of late: a 50 Hz screen on time is not a slow one. */
  private beat = 1000 / 60;
  private least = Infinity;
  /** The clean windows before more detail is tried, twice as many after each try that failed. */
  private wait = 9;
  private tried = false;
  private reset() {
    this.count = this.late = this.clean = 0;
    this.least = Infinity;
  }
  sample(now: number, cap: number | null = null) {
    const dt = now - this.at;
    this.at = now;
    const budget = 1000 / (cap ?? 60);
    if (!(dt > 0) || dt > 500 || this.target !== budget) {
      this.target = this.beat = budget;
      this.reset();
      this.fast = this.bad = 0;
      return this.tier;
    }
    this.least = Math.min(this.least, dt);
    if (dt > budget * 1.33) this.late++;
    if (dt <= this.beat * 1.08) this.clean++;
    const window = cap === 30 ? 24 : 36;
    if (++this.count < window) return this.tier;
    this.bad = this.late >= Math.ceil(window * 0.2) ? this.bad + 1 : 0;
    this.fast = this.clean >= Math.ceil(window * 0.94) && this.late <= 1 ? this.fast + 1 : 0;
    if (this.bad >= 2) {
      this.tier = Math.max(0, this.tier - 1) as VisualTier;
      if (this.tried) this.wait = Math.min(288, this.wait * 2);
      this.tried = false;
      this.fast = this.bad = 0;
    } else if (this.fast >= this.wait) {
      this.tried = this.tier < 2;
      this.tier = Math.min(2, this.tier + 1) as VisualTier;
      this.fast = 0;
    }
    this.beat = Math.max(budget, Math.min(budget * 1.2, this.least));
    this.reset();
    return this.tier;
  }
}
export const fieldPace = new FieldPace();
