// The crew as the counters and the Commander ID read it, and how a counter's order is done: in this browser's storage
// for a commander who plays alone, by the accounts online, whose word on each commander's crew the page keeps here.
import { type CrewOrder, runOrder } from '../../../shared/crew/crewOrder.ts';
import type { CrewOwner } from '../../../shared/crew/crewOwner.ts';
import type { RecruitStore } from '../../../shared/crew/recruitSave.ts';
import { crewKeys } from '../../../shared/crew/starfarer.ts';
import type { TitleRecord } from '../../../shared/crew/titleTasks.ts';
import type { CrewSaid } from '../platform/crewSaid.ts';
import type { Choice } from '../platform/messages.ts';
import { PromotionWatch } from './promotionWatch.ts';
import { commanderKey } from './commanderStorage.ts';

export interface CrewBook {
  /** The crew as it was last read. Throws while it was not. */
  readonly open: () => RecruitStore;
  /** Reads the crew again, after doing `order` where one is given. Fails with why not, in words. */
  readonly ask: (order?: CrewOrder) => Promise<void>;
  /** Follow changes to this slot. Timed views can also request a refresh when the account clock is corrected. */
  readonly watch: (update: () => void, followClock?: boolean) => () => void;
  /** The time by the clock of whoever keeps the crew, which the desks' day and an injury's end are by. */
  readonly now: () => number;
  /** How far their titles are, or null while the accounts have not said: only they count tasks. */
  readonly titles: () => TitleRecord | null;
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

const deviceCrew = (open: () => RecruitStore, owner: CrewReader, slot: number, watch: PromotionWatch): CrewBook => ({
  open,
  ask: (order) =>
    new Promise<void>((done) => {
      if (!order) return done();
      const submit = () => runOrder(open, owner, order, Date.now());
      if (
        (order.desk === 'workshop' && (order.order.kind === 'upgrade' || order.order.kind === 'push')) ||
        (order.desk === 'market' && order.order.key.startsWith('badge/'))
      )
        watch.local(slot, open, owner.alias, submit);
      else submit();
      done();
    }),
  watch: (update) => {
    const keys = Object.values(crewKeys(owner.alias)).map((key) => commanderKey(slot, key));
    const changed = ({ key }: StorageEvent) => {
      if (key === null || keys.includes(key)) update();
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  },
  now: () => Date.now(),
  titles: () => null,
});

export class CrewBooks {
  readonly progress = new PromotionWatch();
  private readonly choose: (choice: Choice) => void;
  /** The crews as the accounts said them, by their commander's slot. */
  private readonly crews = new Map<number, string | null>();
  private readonly records = new Map<number, TitleRecord>();
  private readonly waiting = new Map<number, (refused: string | null) => void>();
  private readonly updates = new Set<(slot: number, changed: boolean) => void>();
  private asks = 0;
  /** How far the accounts' clock is ahead of this device's, milliseconds. */
  private ahead = 0;

  constructor(choose: (choice: Choice) => void) {
    this.choose = choose;
  }

  heard({ slot, crew, titles, now, ask, refused }: CrewSaid): void {
    const ahead = now === undefined ? this.ahead : now - Date.now();
    const corrected = this.ahead !== ahead;
    this.ahead = ahead;
    const counted = !!titles && JSON.stringify(titles) !== JSON.stringify(this.records.get(slot));
    if (counted) this.records.set(slot, titles);
    const changed = (crew !== undefined && crew !== this.crews.get(slot)) || counted;
    if (crew !== undefined) {
      // A refused write can carry a null placeholder even when the crew still exists.
      if (crew !== null || refused === null) this.progress.online(slot, crew, now);
      this.crews.set(slot, crew);
    }
    // A watcher can stop and watch again while it is called.
    if (changed || corrected) for (const update of [...this.updates]) update(slot, changed);
    if (ask === undefined) return;
    this.waiting.get(ask)?.(refused);
    this.waiting.delete(ask);
  }

  /** The crew of `owner`, the commander in `slot` the game plays, whose storage in this browser is `kept`. */
  book(owner: CrewReader, slot: number, kept: () => RecruitStore): CrewBook {
    if (owner.localCrew) return deviceCrew(kept, owner, slot, this.progress);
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
      watch: (update, followClock = false) => {
        const notify = (from: number, changed: boolean) => {
          if (slot === from && (changed || followClock)) update();
        };
        this.updates.add(notify);
        return () => this.updates.delete(notify);
      },
      now: () => Date.now() + this.ahead,
      titles: () => this.records.get(slot) ?? null,
    };
  }
}
