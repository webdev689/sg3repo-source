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
  private reset() {
    this.count = this.late = this.clean = 0;
  }
  sample(now: number, cap: number | null = null) {
    const dt = now - this.at;
    this.at = now;
    const budget = 1000 / (cap ?? 60);
    if (!(dt > 0) || dt > 500 || this.target !== budget) {
      this.target = budget;
      this.reset();
      this.fast = this.bad = 0;
      return this.tier;
    }
    if (dt > budget * 1.33) this.late++;
    if (dt <= budget * 1.08) this.clean++;
    const window = cap === 30 ? 24 : 36;
    if (++this.count < window) return this.tier;
    this.bad = this.late >= Math.ceil(window * 0.2) ? this.bad + 1 : 0;
    this.fast = this.clean >= Math.ceil(window * 0.94) && this.late <= 1 ? this.fast + 1 : 0;
    if (this.bad >= 2 || this.fast >= 9) {
      this.tier = (this.bad >= 2 ? Math.max(0, this.tier - 1) : Math.min(2, this.tier + 1)) as VisualTier;
      this.fast = this.bad = 0;
    }
    this.reset();
    return this.tier;
  }
}
export const fieldPace = new FieldPace();
