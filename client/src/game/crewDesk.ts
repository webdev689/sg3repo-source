// The player's crew online: read from the accounts as the commander's file calls for it, and what Sol Court's counters
// ask of it done there. One ask at a time, so no answer overtakes a newer.
import type { AccountLink } from '../net/accounts.ts';
import type { CrewAsk } from '../platform/crewSaid.ts';
import type { Choice, MenuSaid } from '../platform/messages.ts';
import { accountsFailed } from './accountDesk.ts';

export class CrewDesk {
  private readonly accounts: Pick<AccountLink, 'crew'>;
  private readonly menus: (said: MenuSaid) => void;
  private last: Promise<void> = Promise.resolve();

  constructor(accounts: Pick<AccountLink, 'crew'>, menus: (said: MenuSaid) => void) {
    [this.accounts, this.menus] = [accounts, menus];
  }

  /** Reads the crew of the commander in `slot`, after doing what `choice` orders where there is one. */
  ask(slot: number, choice?: CrewAsk): void {
    this.last = this.last
      .then(() => this.accounts.crew(slot, choice?.order))
      .catch((error: unknown) => ({ refused: accountsFailed(error) }))
      .then((said) => this.menus({ kind: 'crew', slot, ...said, ...(choice && { ask: choice.ask }) }));
  }

  /** Does what the page asks of the crew among `choices`, and answers the rest of them. */
  take(choices: readonly Choice[], slot: number): readonly Choice[] {
    return choices.filter((choice) => {
      if (choice.kind === 'crew') this.ask(slot, choice);
      return choice.kind !== 'crew';
    });
  }
}
