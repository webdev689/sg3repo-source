// The player's commanders: the file each slot keeps, which slot's the room is joined with, and one of them deleted.
// Online the accounts keep them, each account its own four; alone the game's own store does.

import { SLOTS, savedGame, slotOf } from '../../../shared/rooms/roomNames.ts';
import type { Store } from '../platform/platform.ts';
import type { AccountLink } from './accounts.ts';

/** What the slots keep: whose they are (null for a guest, or alone), whether Discord keeps them, each slot's file (its
 *  JSON, or null for a slot with no commander), and the slot last played. */
export interface KeptCommanders {
  readonly founder?: boolean;
  readonly purchases?: readonly (readonly number[])[];
  readonly username: string | null;
  readonly discord: boolean;
  readonly files: readonly (string | null)[];
  readonly last: number;
}

export interface CommanderFiles {
  /** The slot the room is joined with, from the next join on. */
  readonly slot: number;
  /** What the slots keep now. Fails as the accounts do when they give no answer. */
  list(): Promise<KeptCommanders>;
  /** Deletes the commander in `slot`, and says what the slots keep then. */
  remove(slot: number): Promise<KeptCommanders>;
  /** Joins with the commander in `slot` from now on. */
  play(slot: number): void;
}

/** The slot joined with, and the one each player last chose, which `store` remembers by whose the commanders are. */
class Chosen {
  slot = 0;
  private whose = 'alone';
  private readonly store: Store;

  constructor(store: Store) {
    this.store = store;
  }

  play(slot: number): void {
    this.slot = slot;
    void this.store.keep(`commander@${this.whose}`, slot);
  }

  async last(whose = this.whose): Promise<number> {
    this.whose = whose;
    return slotOf(await this.store.read(`commander@${whose}`)) ?? 0;
  }
}

/** The commanders the accounts keep for whoever is signed in. */
export function onlineCommanders(accounts: AccountLink, store: Store): CommanderFiles {
  const chosen = new Chosen(store);
  const heard = async (asked: ReturnType<AccountLink['commanders']>): Promise<KeptCommanders> => {
    const { id, username, discord, files, founder, purchases } = await asked;
    return {
      username,
      discord,
      files,
      ...(founder && { founder }),
      ...(purchases && { purchases }),
      last: await chosen.last(id),
    };
  };
  return {
    get slot() {
      return chosen.slot;
    },
    list: () => heard(accounts.commanders()),
    remove: (slot) => heard(accounts.deleteCommander(slot)),
    play: (slot) => chosen.play(slot),
  };
}

/** The commanders the game's own store keeps, for the game played alone. */
export function aloneCommanders(store: Store): CommanderFiles {
  const chosen = new Chosen(store);
  const list = async (): Promise<KeptCommanders> => {
    const files = await Promise.all(Array.from({ length: SLOTS }, (_none, slot) => store.read(savedGame(slot))));
    return {
      username: null,
      discord: false,
      files: files.map((file) => (typeof file === 'string' ? file : null)),
      last: await chosen.last(),
    };
  };
  return {
    get slot() {
      return chosen.slot;
    },
    list,
    remove: async (slot) => {
      await store.keep(savedGame(slot), null);
      return list();
    },
    play: (slot) => chosen.play(slot),
  };
}
