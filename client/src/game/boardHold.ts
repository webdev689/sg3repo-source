// The Court and standalone review use the same hold clock. Only a fresh press can arm it.
export const BOARD_SECONDS = 1.25;

export class BoardHold {
  private elapsed = -1;

  get active(): boolean {
    return this.elapsed >= 0;
  }

  get progress(): number {
    return Math.max(0, this.elapsed) / BOARD_SECONDS;
  }

  begin(): void {
    if (!this.active) this.elapsed = 0;
  }

  cancel(): void {
    this.elapsed = -1;
  }

  /** Use real frame seconds, independent of the movement cap. A blocked frame consumes the press. */
  advance(seconds: number, allowed: boolean): boolean {
    if (!allowed) this.cancel();
    if (!this.active || !Number.isFinite(seconds) || seconds < 0) return false;
    this.elapsed += seconds;
    if (this.elapsed + 1e-9 < BOARD_SECONDS) return false;
    this.cancel();
    return true;
  }
}
