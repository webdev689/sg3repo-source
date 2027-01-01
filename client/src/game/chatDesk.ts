import type { AccountLink } from '../net/accounts.ts';
import type { SocialLink, Ties } from '../net/socialLink.ts';
import type { ChatAnswer, ChatAsk, ChatState } from '../platform/chat.ts';
import type { Choice } from '../platform/messages.ts';
import { accountsFailed } from './accountDesk.ts';
import type { Shell } from './shell.ts';

type Seen = Pick<Shell, 'route' | 'playable'> & {
  readonly run: { readonly dead: boolean } | null;
  readonly wrist: { readonly active: boolean };
  readonly orders: { readonly active: boolean };
  readonly quick: { readonly active: boolean };
};

/** The channel of the place the player is in. None while a menu, a map or a list is over it. */
export function chatPlace(
  shell: Seen,
  covered: boolean,
  court: boolean,
  orbit: boolean,
  mission: boolean,
): ChatState['here'] {
  if (covered || shell.route || shell.run?.dead) return null;
  if (shell.wrist.active || shell.orders.active || shell.quick.active) return null;
  return court ? 'court' : orbit ? 'orbit' : mission && shell.playable() ? 'mission' : null;
}

// The deployed roster supersedes the deck, even when every AI seat was taken by a player.
function hasCompany(ties: Ties | null) {
  const watch = ties?.watch;
  return !!ties?.company?.members.length || !!(watch?.deployed ?? watch?.party)?.length;
}

/** One post per change of place or ties, never one per frame. Blocking here also updates Social. */
export class ChatDesk {
  localAir?: (verb: string) => string;
  private readonly airMutes = new Set<string>();
  hearAir(name: string) {
    const label = '[AI] ' + name;
    return this.revision === this.accounts.revision && !this.airMutes.has(label) && !this.ties?.blocked.includes(label);
  }
  private readonly accounts: Pick<AccountLink, 'chat' | 'revision'>;
  private readonly social: Pick<SocialLink, 'ties' | 'ask'>;
  private readonly menus: (said: ChatState | ChatAnswer) => void;
  private ties: Ties | null = null;
  private stale: Ties | null = null;
  private here: ChatState['here'] = null;
  private location = '';
  private below = 0;
  private revision = -1;

  constructor(accounts: ChatDesk['accounts'], social: ChatDesk['social'], menus: ChatDesk['menus']) {
    [this.accounts, this.social, this.menus] = [accounts, social, menus];
  }

  frame(here: ChatState['here'], location: string, below = 0): void {
    const { revision } = this.accounts;
    const { ties } = this.social;
    const same = this.here === here && this.location === location && this.below === below;
    if (same && this.revision === revision && this.ties === ties) return;
    if (this.revision !== revision) this.airMutes.clear();
    if (this.revision !== -1 && this.revision !== revision) this.stale = this.ties;
    [this.here, this.location, this.below, this.revision, this.ties] = [here, location, below, revision, ties];
    const current = ties === this.stale ? null : ties;
    const blocked = [...(current?.blocked ?? [])];
    for (const row of current?.watch?.contacts ?? []) {
      if (row.bond === 'blocked' || row.muted) blocked.push('[AI] ' + row.name);
    }
    this.menus({
      kind: 'chatState',
      here,
      below,
      location,
      session: revision,
      self: current?.username ?? '',
      company: hasCompany(current),
      ...(current?.watch?.radio === false && { radio: false }),
      ...(here === 'mission' &&
        current?.watch?.radio &&
        current.watch.deployed?.some((pilot) => !blocked.includes('[AI] ' + pilot.name)) && { deployedRadio: true }),
      blocked,
    });
  }

  take(choices: readonly Choice[]): readonly Choice[] {
    if (!choices.length) return choices;
    return choices.filter((choice) => {
      if (choice.kind !== 'chat') return true;
      void this.answer(choice);
      return false;
    });
  }

  private async answer(choice: ChatAsk): Promise<void> {
    if (choice.airMute !== undefined) {
      const { name, muted, session } = choice.airMute;
      if (session === this.accounts.revision && name.startsWith('[AI] ')) {
        if (muted) this.airMutes.add(name);
        else this.airMutes.delete(name);
      }
      return;
    }
    const { ask, block } = choice;
    const { revision } = this.accounts;
    const reject = (answer: string, reset = false): ChatAnswer => ({ kind: 'chatAnswer', ask, answer, reset });
    if (revision !== this.revision || !this.here || this.ties === this.stale || !this.ties?.username)
      return this.menus(reject('Open chat again after signing in.', true));
    if (choice.channel === 'company' ? !hasCompany(this.ties) : choice.channel !== this.here)
      return this.menus(reject('This channel is unavailable here.', true));
    if (choice.localAir !== undefined) {
      const answer =
        this.here === 'mission' && choice.channel === 'company' && this.localAir
          ? this.localAir(choice.localAir)
          : 'Radio requires an active Company mission.';
      return this.menus(reject(answer));
    }
    try {
      const target = block?.startsWith('[AI] ') ? choice.pilot : undefined;
      if (block?.startsWith('[AI] ') && !target) return this.menus(reject('Commander no longer present.'));
      const reply: ChatAnswer = block
        ? {
            kind: 'chatAnswer',
            ask,
            answer:
              (target ? await this.social.ask('watch', 'block:' + target) : await this.social.ask('block', block)) ??
              true,
          }
        : await this.accounts.chat(choice);
      if (revision === this.accounts.revision) this.menus(reply);
    } catch (error) {
      if (revision === this.accounts.revision) this.menus(reject(accountsFailed(error)));
    }
  }
}
