// A selection starts a new session even when a different account uses the same slot and callsign.
// The room serializes CrewSaid replies. Compare only its committed crew, never predicted mission pay.
import { recruitFile, reportedRoster, type RecruitStore } from '../../../shared/crew/recruitSave.ts';
import type { Roster } from '../../../shared/crew/recruitRoster.ts';
import { type Promotion, promotions } from './promotionRecord.ts';

function read(open: () => RecruitStore, alias: string) {
  try {
    return recruitFile(open, alias).crew;
  } catch {
    // The desk owns the storage error. An unreadable baseline cannot prove a promotion.
    return null;
  }
}

export class PromotionWatch {
  private slot: number | null = 0;
  private last: Roster | null = null;
  private raw: string | null = null;
  private time = 0;
  /** An empty list dismisses only the departing commander's cards. */
  announce?: (changes: readonly Promotion[]) => void;

  select(slot: number | null) {
    this.slot = slot;
    this.last = null;
    this.raw = null;
    this.time = 0;
    try {
      this.announce?.([]);
    } catch {
      // A card that failed to dismiss must not cancel the commander's selection.
    }
  }

  online(slot: number, raw: string | null, now?: number) {
    if (!this.announce || this.slot !== slot || (now !== undefined && now < this.time)) return;
    if (now !== undefined) this.time = now;
    if (raw === this.raw) return;
    const current = raw === null ? null : reportedRoster(raw);
    // Only an explicit empty slot clears the last valid read. A malformed reply cannot establish a new baseline.
    if (raw !== null && !current) return;
    this.raw = raw;
    const before = this.last;
    this.last = current;
    this.compare(before, this.last);
  }

  /** Only a successful local write is evidence. An order that throws still fails at its own desk. */
  local<T>(slot: number, open: () => RecruitStore, alias: string, write: () => T): T {
    if (!this.announce || this.slot !== slot) return write();
    const before = read(open, alias);
    const answer = write();
    this.compare(before, read(open, alias));
    return answer;
  }

  private compare(before: Roster | null, after: Roster | null) {
    if (!before || !after) return;
    try {
      const changes = promotions(before, after);
      if (changes.length) this.announce?.(changes);
    } catch {
      // A failed notification cannot reject a committed purchase or interrupt the crew response.
    }
  }
}
