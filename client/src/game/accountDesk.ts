// What the player asks of their account, in Settings or on the account form, carried to the accounts: Discord, a new
// password, signing out and deleting it. Each is answered in words, or by the room joined again as whoever this browser
// now is.
import { type AccountLink, TooManyTries } from '../net/accounts.ts';
import type { AccountAsk } from '../platform/accountMessages.ts';
import type { MenuSaid } from '../platform/messages.ts';
import { WORDS } from '../platform/words.ts';

/** Why the accounts gave no answer, in words for the player. */
export const accountsFailed = (error: unknown): string =>
  error instanceof TooManyTries ? WORDS.tooManyTries : WORDS.accountsDown;

export interface DeskOut {
  menus(said: MenuSaid): void;
  /** Sends the page to Discord. */
  leave(to: string): void;
  /** This browser is a new guest's: `words` say why. */
  left(words: string): void;
}

export class AccountDesk {
  private readonly link: AccountLink;
  private readonly out: DeskOut;

  constructor(link: AccountLink, out: DeskOut) {
    [this.link, this.out] = [link, out];
  }

  ask(ask: AccountAsk): void {
    const refused = (why: string | null) => {
      if (why !== null) this.out.menus({ kind: 'accountRefused', why });
    };
    this.answer(ask).then(refused, (error: unknown) => refused(accountsFailed(error)));
  }

  /** Does what was asked: null once done, else the accounts' refusal. */
  private async answer(ask: AccountAsk): Promise<string | null> {
    const { link, out } = this;
    switch (ask.does) {
      case 'read':
        return this.tell('');
      case 'discord': {
        const way = await link.toDiscord(ask.back, ask.link, ask.password);
        if (typeof way === 'string') return way;
        out.leave(way.to);
        return null;
      }
      case 'password': {
        const why = await link.changePassword(ask.password, ask.current);
        return why ?? this.tell('Password changed. Every other browser is signed out.');
      }
      case 'signOut':
        await link.signOut();
        out.left('Signed out.');
        return null;
      case 'signOutEverywhere':
      case 'delete': {
        const gone = ask.does === 'delete';
        const why = await link.leaveAll(ask.does, gone ? ask.password : '');
        if (why === null) out.left(gone ? 'Your account is deleted.' : 'Signed out on every device.');
        return why;
      }
    }
  }

  /** Tells the page the account as it is now, and what was just `done` to it. */
  private async tell(done: string): Promise<null> {
    this.out.menus({ kind: 'account', account: await this.link.account(), done });
    return null;
  }
}
