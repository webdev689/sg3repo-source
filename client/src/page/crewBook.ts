// The crew as the counters and the Commander ID read it, and how a counter's order is done: in this browser's storage
// for a commander who plays alone, by the accounts online, whose word on each commander's crew the page keeps here.
import { type CrewOrder, runOrder } from '../../../shared/crew/crewOrder.ts';
import type { CrewOwner } from '../../../shared/crew/crewOwner.ts';
import type { RecruitStore } from '../../../shared/crew/recruitSave.ts';
import { crewKeys } from '../../../shared/crew/starfarer.ts';
import type { CrewSaid } from '../platform/crewSaid.ts';
import type { Choice } from '../platform/messages.ts';

export interface CrewBook {
  /** The crew as it was last read. Throws while it was not. */
  readonly open: () => RecruitStore;
  /** Reads the crew again, after doing `order` where one is given. Fails with why not, in words. */
  readonly ask: (order?: CrewOrder) => Promise<void>;
  /** Calls `update` each time the crew is written elsewhere or read again, until what it answers is called. */
  readonly watch: (update: () => void) => () => void;
  /** The time by the clock of whoever keeps the crew, which the desks' day and an injury's end are by. */
  readonly now: () => number;
}

/** Whether a crew has been read, there or not. */
export function crewSaid(open: CrewBook['open']): boolean {
  try {
    open();
    return true;
  } catch {
    return false;
  }
}

/** Whose crew is read, and whether this browser keeps it (`localCrew`) or the accounts do. */
export interface CrewReader extends Pick<CrewOwner, 'alias' | 'survivor'> {
  readonly localCrew: boolean;
}

const deviceCrew = (open: () => RecruitStore, owner: CrewReader): CrewBook => ({
  open,
  ask: (order) => new Promise((done) => done(order && runOrder(open, owner, order, Date.now()))),
  watch: (update) => {
    // Another tab of the browser wrote it.
    window.addEventListener('storage', update);
    return () => window.removeEventListener('storage', update);
  },
  now: () => Date.now(),
});

export class CrewBooks {
  private readonly choose: (choice: Choice) => void;
  /** The crews as the accounts said them, by their commander's slot. */
  private readonly crews = new Map<number, string | null>();
  private readonly waiting = new Map<number, (refused: string | null) => void>();
  private readonly updates = new Set<() => void>();
  private asks = 0;
  /** How far the accounts' clock is ahead of this device's, milliseconds. */
  private ahead = 0;

  constructor(choose: (choice: Choice) => void) {
    this.choose = choose;
  }

  heard({ slot, crew, now, ask, refused }: CrewSaid): void {
    if (now !== undefined) this.ahead = now - Date.now();
    if (crew !== undefined && crew !== this.crews.get(slot)) {
      this.crews.set(slot, crew);
      // A copy: a watcher may stop and watch again while it is called, and the set would come round to it for ever.
      for (const update of [...this.updates]) update();
    }
    if (ask === undefined) return;
    this.waiting.get(ask)?.(refused);
    this.waiting.delete(ask);
  }

  /** The crew of `owner`, the commander in `slot` the game plays, whose storage in this browser is `kept`. */
  book(owner: CrewReader, slot: number, kept: () => RecruitStore): CrewBook {
    if (owner.localCrew) return deviceCrew(kept, owner);
    const { primary } = crewKeys(owner.alias);
    return {
      open: () => {
        const crew = this.crews.get(slot);
        if (crew === undefined) throw Error('The accounts have not said this crew yet.');
        return {
          getItem: (key) => (key === primary ? crew : null),
          setItem: () => {
            throw Error('Only the accounts write this crew.');
          },
        };
      },
      ask: (order) =>
        new Promise((done, failed) => {
          const ask = ++this.asks;
          this.waiting.set(ask, (refused) => (refused === null ? done() : failed(Error(refused))));
          this.choose({ kind: 'crew', ask, ...(order && { order }) });
        }),
      watch: (update) => {
        this.updates.add(update);
        return () => this.updates.delete(update);
      },
      now: () => Date.now() + this.ahead,
    };
  }
}
