// The player's crew online: read from the accounts as the commander's file calls for it, and what Sol Court's counters
// ask of it done there. One ask at a time, so no answer overtakes a newer.
import type { AccountLink } from '../net/accounts.ts';
import type { CrewAsk } from '../platform/crewSaid.ts';
import type { Choice, MenuSaid } from '../platform/messages.ts';
import { accountsFailed } from './accountDesk.ts';

type Accounts = Pick<AccountLink, 'crew' | 'revision'>;
const changed = { refused: 'Your commander changed, so open Crew again.' };

export class CrewDesk {
  private readonly accounts: Accounts;
  private readonly menus: (said: MenuSaid) => void;
  private last: Promise<void> = Promise.resolve();

  constructor(accounts: Accounts, menus: (said: MenuSaid) => void) {
    [this.accounts, this.menus] = [accounts, menus];
  }

  /** Reads the crew of the commander in `slot`, after doing what `choice` orders where there is one. */
  ask(slot: number, choice?: CrewAsk): void {
    const { revision } = this.accounts;
    this.last = this.last
      .then(() => (revision === this.accounts.revision ? this.accounts.crew(slot, choice?.order) : changed))
      .catch((error: unknown) => ({ refused: accountsFailed(error) }))
      .then((said) => {
        const answer = revision === this.accounts.revision ? said : changed;
        this.menus({ kind: 'crew', slot, ...answer, ...(choice && { ask: choice.ask }) });
      });
  }

  /** Does what the page asks of the crew among `choices`, and answers the rest of them. */
  take(choices: readonly Choice[], slot: number, joined = true): readonly Choice[] {
    return choices.filter((choice) => {
      if (choice.kind !== 'crew') return true;
      if (joined) this.ask(slot, choice);
      else this.menus({ kind: 'crew', slot, ask: choice.ask, ...changed });
      return false;
    });
  }
}
