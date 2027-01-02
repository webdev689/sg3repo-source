// Settings' Account section, where the game is played online: who the player is signed in as, Discord, a new password,
// signing out here or everywhere, and deleting the account, held as a commander's deletion is. It asks the accounts
// as it is opened, and says their refusals in their own words.
import type { AccountAsk, AccountSaid } from '../platform/accountMessages.ts';
import type { Choice } from '../platform/messages.ts';
import { Hold, letSlide } from './hold.ts';
import { plainText as plain } from './starfarerService.ts';

/** What the section says while an ask is answered. */
const WAITS: Readonly<Record<AccountAsk['does'], string>> = {
  read: 'Loading your account…',
  discord: 'Opening Discord…',
  password: 'Changing your password…',
  signOut: 'Signing out…',
  signOutEverywhere: 'Signing out everywhere…',
  delete: 'Deleting your account…',
};
const PASSWORD_FIRST = 'Enter your current password first.';
const PASSWORD_SHORT = 'Use a new password of 8 characters or more.';

const row = (id: string, label: string, hint: string, control: string) =>
  `<div class="stRow stAct"><span class="stLabel"><strong>${label}</strong><small id="${id}Hint">${hint}</small></span>${control}</div>`;
const press = (id: string, words: string) =>
  `<button type="button" id="${id}" aria-describedby="${id}Hint">${words}</button>`;
const secret = (id: string, label: string, hint: string, holds: 'current' | 'new', after = '') =>
  row(
    id,
    `<label for="${id}">${label}</label>`,
    hint,
    `<span class="stSecret"><input type="password" id="${id}" autocomplete="${holds}-password" maxlength="200" aria-describedby="${id}Hint">${after}</span>`,
  );

/** The section's rows for `account`. */
export function accountRows({ username, discord, hasPassword, asksPassword }: AccountSaid): string {
  const kept = username !== null || discord;
  const who = username === null ? (discord ? 'Signed in with Discord' : 'Guest') : plain(username);
  const link = discord ? '' : 'link Discord, ';
  return (
    row(
      'acOut',
      who,
      kept ? 'Signed in on this device.' : 'Only this browser can reach your commanders. Link Discord to keep them.',
      kept ? press('acOut', 'Sign out') : '',
    ) +
    row(
      'acDiscord',
      'Discord',
      discord
        ? 'Linked. It signs you in on any device, and gives you your faction’s role on the Stargrim server.'
        : 'Signs you in without a password, and gives you your faction’s role on the Stargrim server. Your mission resumes at its last checkpoint.',
      discord ? '<span class="stLinked">Linked</span>' : press('acDiscord', 'Link Discord'),
    ) +
    (username === null
      ? ''
      : '<form id="acForm" autocomplete="on" novalidate>' +
        (asksPassword
          ? secret(
              'acNow',
              'Current password',
              `Needed to ${link}change your password or delete your account.`,
              'current',
            )
          : '') +
        secret(
          'acNew',
          'New password',
          hasPassword
            ? '8 characters or more. Signs out your other devices.'
            : '8 characters or more. Signs you in without Discord, and signs out your other devices.',
          'new',
          `<button type="submit" id="acChange">${hasPassword ? 'Change' : 'Set'} password</button>`,
        ) +
        '</form>') +
    (kept
      ? row(
          'acEverywhere',
          'All devices',
          'Signs you out everywhere, this device too.',
          press('acEverywhere', 'Sign out everywhere'),
        )
      : '') +
    row(
      'acDelete',
      'Delete account',
      'Deletes your account, its commanders and their campaigns for good.',
      '<button type="button" id="acDelete" class="stHold" aria-describedby="acDeleteHint"><i></i><span>Hold to delete</span></button>',
    )
  );
}

export class AccountPart {
  private readonly part: HTMLElement;
  private readonly choose: (choice: Choice) => void;
  private account: AccountSaid | null = null;
  /** An ask is on its way: no other is taken until it is answered. */
  private waits = false;
  private readonly deleting = new Hold();
  private readonly holding = new Set<'pointer' | 'key'>();

  /** Fills `part`, asking the accounts once its section of Settings shows. */
  constructor(part: HTMLElement, choose: (choice: Choice) => void) {
    [this.part, this.choose] = [part, choose];
    const pick = part.ownerDocument.getElementById('stPick-account');
    pick?.addEventListener('click', () => this.open());
    if (pick?.getAttribute('aria-pressed') === 'true') this.open();
  }

  private open(): void {
    if (!this.account) this.ask({ does: 'read' });
  }

  /** The account as it is now, and what was just `done` to it. */
  heard(account: AccountSaid, done: string): void {
    [this.account, this.waits] = [account, false];
    this.draw(accountRows(account));
    this.say(done);
  }

  /** The accounts refused what was asked, or did not answer. */
  refused(why: string): void {
    this.waits = false;
    if (!this.account)
      this.draw(row('acRetry', 'Account', 'Your account did not load.', press('acRetry', 'Try again')));
    this.say(why, true);
  }

  /** Each page frame at `now`: a deletion held by a finger, the mouse, a key, or `padHeld`, the pad's own press. */
  frame(now: number, padHeld: boolean): void {
    const button = this.find('acDelete');
    if (!button) return;
    const held = this.holding.size > 0 || (padHeld && button === button.ownerDocument.activeElement);
    const { share, done } = this.deleting.hold(held && !this.waits, now);
    button.style.setProperty('--held', String(share));
    if (done && this.shows()) this.ask({ does: 'delete', password: this.typed('acNow') });
  }

  private find<Element extends HTMLElement = HTMLElement>(id: string): Element | null {
    return this.part.querySelector<Element>(`#${id}`);
  }

  private typed(id: string): string {
    return this.find<HTMLInputElement>(id)?.value ?? '';
  }

  /** Whether the current password is typed, where the account asks it: else it says so. */
  private shows(): boolean {
    if (!this.account?.asksPassword || this.typed('acNow')) return true;
    this.say(PASSWORD_FIRST, true);
    this.find('acNow')?.focus();
    return false;
  }

  private ask(ask: AccountAsk): void {
    if (this.waits) return;
    this.waits = true;
    this.say(WAITS[ask.does]);
    this.choose({ kind: 'account', ask });
  }

  private say(words: string, refused = false): void {
    let line = this.find('acSaid');
    if (!line) {
      this.part.insertAdjacentHTML('beforeend', '<p id="acSaid" role="status"></p>');
      line = this.find('acSaid')!;
    }
    line.toggleAttribute('data-refused', refused);
    line.textContent = words;
  }

  /** Draws `rows`, the focus kept on the control of the same name. */
  private draw(rows: string): void {
    const { activeElement } = this.part.ownerDocument;
    const focused = this.part.contains(activeElement) ? activeElement?.id : undefined;
    this.part.innerHTML = rows + '<p id="acSaid" role="status"></p>';
    this.holding.clear();
    const press = (id: string, does: () => void) => {
      const button = this.find<HTMLButtonElement>(id);
      if (button)
        button.onclick = () => {
          this.choose({ kind: 'click' });
          does();
        };
    };
    press('acRetry', () => this.ask({ does: 'read' }));
    press('acOut', () => this.ask({ does: 'signOut' }));
    press('acEverywhere', () => this.ask({ does: 'signOutEverywhere' }));
    press('acDiscord', () => {
      const back = this.part.ownerDocument.location.href;
      if (this.shows()) this.ask({ does: 'discord', link: true, back, password: this.typed('acNow') });
    });
    const form = this.find<HTMLFormElement>('acForm');
    if (form)
      form.onsubmit = (event) => {
        event.preventDefault();
        if (!this.shows()) return;
        const password = this.typed('acNew');
        if (password.length >= 8) return this.ask({ does: 'password', password, current: this.typed('acNow') });
        this.say(PASSWORD_SHORT, true);
        this.find('acNew')?.focus();
      };
    this.wireHold();
    if (focused) this.find(focused)?.focus();
  }

  private wireHold(): void {
    const button = this.find('acDelete');
    if (!button) return;
    const letGo = () => this.holding.clear();
    button.onpointerdown = (event) => {
      letSlide(event);
      this.holding.add('pointer');
    };
    button.onpointerup = button.onpointerleave = button.onpointercancel = button.onblur = button.onkeyup = letGo;
    button.oncontextmenu = (event) => event.preventDefault();
    button.onkeydown = (event) => {
      // A Mac says nothing of a key let go while Command is down.
      if (event.metaKey) this.holding.delete('key');
      else if (['Enter', ' '].includes(event.key)) this.holding.add('key');
    };
  }
}
