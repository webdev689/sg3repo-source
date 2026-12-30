// The player's crew online, and their titles with it: read from the accounts as the commander's file calls for it, and
// what Sol Court's counters ask of it done there. One ask at a time, so no answer overtakes a newer.
import { titleNews, type TitleRecord } from '../../../shared/crew/titleTasks.ts';
import type { AccountLink } from '../net/accounts.ts';
import type { CrewAsk } from '../platform/crewSaid.ts';
import { deliveryMail } from '../platform/mail.ts';
import type { Choice, MenuSaid } from '../platform/messages.ts';
import { accountsFailed } from './accountDesk.ts';

type Accounts = Pick<AccountLink, 'crew' | 'revision'>;
/** What keeps which titles are the commander's in each slot. */
interface Commanders {
  titled(slot: number, earned: readonly number[]): void;
}
const changed = { refused: 'Open Crew again for your new commander.' };

export class CrewDesk {
  private readonly accounts: Accounts;
  private readonly menus: (said: MenuSaid) => void;
  private readonly commanders: Commanders;
  /** The last record of each slot's commander, and the account's revision it was read at. */
  private readonly records = new Map<number, { readonly revision: number; readonly record: TitleRecord }>();
  private last: Promise<void> = Promise.resolve();

  constructor(accounts: Accounts, menus: (said: MenuSaid) => void, commanders: Commanders) {
    [this.accounts, this.menus, this.commanders] = [accounts, menus, commanders];
  }

  /** Reads the crew of the commander in `slot`, after doing what `choice` orders where there is one. */
  ask(slot: number, choice?: CrewAsk): void {
    const { revision } = this.accounts;
    this.last = this.last
      .then(() => (revision === this.accounts.revision ? this.accounts.crew(slot, choice?.order) : changed))
      .catch((error: unknown) => ({ refused: accountsFailed(error) }))
      .then((said) => {
        const { deliveries, ...answer }: Awaited<ReturnType<Accounts['crew']>> =
          revision === this.accounts.revision ? said : changed;
        if (deliveries) this.menus(deliveryMail(slot, deliveries));
        this.menus({ kind: 'crew', slot, ...answer, ...(choice && { ask: choice.ask }) });
        if (answer.titles) this.record(slot, revision, answer.titles);
      });
  }

  /** Tells the player each task done and title earned since this commander's record was last read. The first read of it
   *  says nothing, as all it holds was done before. */
  private record(slot: number, revision: number, record: TitleRecord): void {
    const before = this.records.get(slot);
    this.records.set(slot, { revision, record });
    this.commanders.titled(slot, record.earned);
    if (before?.revision !== revision) return;
    for (const text of titleNews(before.record, record)) this.menus({ kind: 'news', text });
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
