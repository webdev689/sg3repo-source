// A completed mission can leave the screen before its room reaches the accounts. Only the accounts confirm payment.
// Keep looking while the player is back aboard, independent of the lifetime of the squad socket.
interface Check {
  readonly owner: string;
  readonly slot: number;
  next: number;
  attempts: number;
  ready: boolean;
  busy: boolean;
}

export class Settlement {
  private readonly pending = new Map<string, Check>();
  private readonly owner: () => string;
  private readonly paid: (slot: number, receipt: string) => Promise<boolean>;
  private readonly refresh: () => void;

  constructor(owner: () => string, paid: (slot: number, receipt: string) => Promise<boolean>, refresh: () => void) {
    [this.owner, this.paid, this.refresh] = [owner, paid, refresh];
  }

  watch(slot: number, receipt: string) {
    if (this.pending.has(receipt)) return;
    this.pending.set(receipt, { owner: this.owner(), slot, next: 0, attempts: 0, ready: false, busy: false });
  }

  /** The room itself has said that `receipt` is paid. */
  forget(receipt: string) {
    this.pending.delete(receipt);
  }

  networkBack() {
    for (const check of this.pending.values()) check.next = 0;
  }

  frame(now: number, safe: boolean) {
    if (!this.pending.size) return;
    let refresh = false;
    for (const [receipt, check] of this.pending) {
      if (check.busy || (check.ready ? !safe : now < check.next)) continue;
      if (this.owner() !== check.owner) {
        this.pending.delete(receipt);
        continue;
      }
      if (check.ready) {
        this.pending.delete(receipt);
        refresh = true;
        continue;
      }
      // Cover the room's five-minute pause and two minutes of account retries. Failed network reads do not
      // consume the budget. Never issue a second request before the first has settled.
      if (check.attempts >= 36) {
        this.pending.delete(receipt);
        continue;
      }
      check.busy = true;
      check.next = now + Math.min(15_000, 1000 * 2 ** check.attempts);
      void this.paid(check.slot, receipt).then(
        (paid) => {
          check.ready = paid;
          check.attempts++;
          check.busy = false;
        },
        () => {
          check.next = Math.max(check.next, now + 15_000);
          check.busy = false;
        },
      );
    }
    if (refresh) this.refresh();
  }
}
